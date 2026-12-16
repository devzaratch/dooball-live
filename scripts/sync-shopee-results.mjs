import { setTimeout as delay } from 'node:timers/promises';
import { load } from 'cheerio';
import { cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';

const scheduleUrl = 'https://aseanutdfc.com/asean-club-championship/matches';
const detailUrl = /^https:\/\/aseanutdfc\.com\/asean-club-championship\/match\/([a-z0-9]+)\/details$/;
const refreshMs = 5 * 60 * 1000;
const recentMs = 7 * 24 * 60 * 60 * 1000;

function scorePair(values) {
    return values.length === 2 && values.every(value => /^\d{1,2}$/.test(value))
        ? values.map(Number)
        : null;
}

async function readPage(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Official match site returned HTTP ${response.status}`);
    return load(await response.text());
}

export function finishedCards($, now) {
    return $('.match-card-box').toArray().flatMap(element => {
        const card = $(element);
        if (!card.find('p').toArray().some(node => $(node).text().trim().toLowerCase() === 'full time')) return [];
        const day = Date.parse(`${card.closest('.mn-dt-part').find('h3').first().text().trim()} UTC`);
        if (!Number.isFinite(day) || day < now - recentMs || day > now) return [];
        const url = card.find('a.vs-dt-a').attr('href');
        const id = detailUrl.exec(url ?? '')?.[1];
        const teams = card.find('.team-flag-name-nd-score h4').toArray().map(node => $(node).text().trim());
        const scores = scorePair(card.find('h3').toArray().map(node => $(node).text().trim()));
        return id && teams.length === 2 && teams.every(Boolean) && scores ? [{ id, url, teams, scores }] : [];
    });
}

export function confirmedResult($, card, now) {
    const event = JSON.parse($('script[type="application/ld+json"]').first().text() || '{}')['@graph']
        ?.find(item => item['@type'] === 'SportsEvent');
    if (event?.url !== card.url || event.homeTeam?.name !== card.teams[0] || event.awayTeam?.name !== card.teams[1]) return null;
    const kickoffAt = Date.parse(event.startDate);
    if (!Number.isFinite(kickoffAt) || kickoffAt > now || kickoffAt < now - recentMs) return null;
    const properties = event.additionalProperty;
    if (!Array.isArray(properties)) return null;
    const property = name => properties.find(item => item.name === name)?.value;
    if (property('matchStatus')?.toLowerCase() !== 'full time') return null;
    const detailScores = scorePair([property('homeScore'), property('awayScore')].map(value => String(value ?? '')));
    if (!detailScores || detailScores.some((score, index) => score !== card.scores[index])) return null;
    return { kickoffAt, home: card.teams[0], away: card.teams[1], homeScore: detailScores[0], awayScore: detailScores[1] };
}

async function sync(database) {
    const now = Date.now();
    const cards = finishedCards(await readPage(scheduleUrl), now);
    const confirmed = {};
    for (const card of cards) {
        try {
            const result = confirmedResult(await readPage(card.url), card, now);
            if (result) confirmed[card.id] = result;
            else console.warn(`Waiting for matching full-time data for ${card.id}`);
        } catch (error) {
            console.warn(`Could not verify ${card.id}: ${error.message}`);
        }
    }
    if (database && Object.keys(confirmed).length) {
        await database.ref('verified_shopee_results').update(confirmed);
    }
    console.log(JSON.stringify({ written: Boolean(database), confirmed }));
}

async function main() {
    const write = process.argv.includes('--write');
    const watch = process.argv.includes('--watch');
    if (watch && !write) throw new Error('--watch requires --write');
    let app;
    try {
        if (write) {
            const { FIREBASE_SERVICE_ACCOUNT_KEY: key, NEXT_PUBLIC_FIREBASE_DATABASE_URL: databaseURL } = process.env;
            if (!key || !databaseURL) throw new Error('Firebase credentials and database URL are required in write mode');
            const serviceAccount = JSON.parse(key.startsWith('{') ? key : Buffer.from(key, 'base64').toString('utf8'));
            app = initializeApp({ credential: cert(serviceAccount), databaseURL });
        }
        do {
            try {
                await sync(app && getDatabase(app));
            } catch (error) {
                if (!watch) throw error;
                console.error(error.message);
            }
            if (watch) await delay(refreshMs);
        } while (watch);
    } finally {
        if (app) await deleteApp(app);
    }
}

if (import.meta.main) main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
