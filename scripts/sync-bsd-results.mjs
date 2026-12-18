import { isDeepStrictEqual } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';

const leagues = new Map([
    [1, 'Premier League'],
    [3, 'La Liga'],
    [4, 'Serie A'],
    [5, 'Bundesliga'],
    [25, 'Ekstraklasa'],
    [40, 'Carabao Cup'],
    [49, 'J1 League'],
    [83, 'Conference League'],
    [104, 'A-League Men'],
]);
const root = 'https://sports.bzzoiro.com/api/v2/';
const resultPath = 'verified_bsd_results';
const lookback = 72 * 60 * 60 * 1000;
const maxRequests = 24;
const pageSize = 200;

function isScore(value) {
    return Number.isSafeInteger(value) && value >= 0 && value <= 99;
}

export function finishedResult(event, leagueId, oldest, now) {
    const kickoffAt = Date.parse(event.event_date);
    if (event.status !== 'finished' || kickoffAt < oldest || kickoffAt > now || !Number.isFinite(kickoffAt) ||
        !Number.isSafeInteger(event.id) || event.id < 1 || event.league_id !== leagueId ||
        !leagues.has(leagueId) || !event.home_team?.trim() || !event.away_team?.trim() ||
        !isScore(event.home_score) || !isScore(event.away_score)) return null;

    const extra = event.extra_time_score;
    const penalties = event.penalty_shootout;
    if (extra && (!isScore(extra.home) || !isScore(extra.away))) return null;
    if (penalties && (!isScore(penalties.home) || !isScore(penalties.away) || penalties.home === penalties.away)) return null;
    if (event.period === 'PEN' && !penalties) return null;

    return {
        league: leagues.get(leagueId),
        kickoffAt,
        home: event.home_team,
        away: event.away_team,
        homeScore: event.home_score + (extra?.home ?? 0),
        awayScore: event.away_score + (extra?.away ?? 0),
        ...(penalties && { homePenalties: penalties.home, awayPenalties: penalties.away }),
    };
}

async function sync(database) {
    const token = process.env.BZZOIRO_API_KEY;
    if (!token) throw new Error('BZZOIRO_API_KEY is required');
    const now = Date.now();
    const oldest = now - lookback;
    const dateFrom = new Date(oldest).toISOString().slice(0, 10);
    const dateTo = new Date(now).toISOString().slice(0, 10);
    const ref = database?.ref(resultPath);
    const saved = (await ref?.once('value'))?.val() ?? {};
    const pending = [];
    const updates = {};
    const counts = {};
    const failures = [];
    let calls = 0;
    let quotaRemaining;

    async function request(path) {
        async function fetchOnce() {
            calls += 1;
            return fetch(new URL(path, root), {
                headers: { Authorization: 'Token ' + token },
                redirect: 'error',
                signal: AbortSignal.timeout(8000),
            });
        }
        if (calls >= maxRequests) throw new Error('Request budget reached');
        const first = await fetchOnce().catch(error => {
            if (calls >= maxRequests) throw error;
            return null;
        });
        let response = first;
        if ((!first || first.status >= 500) && calls < maxRequests) {
            await first?.body?.cancel();
            await delay(1000);
            response = await fetchOnce();
        }
        if (!response) throw new Error('BSD request failed');
        quotaRemaining = response.headers.get('RateLimit') ?? quotaRemaining;
        if (!response.ok) throw new Error('BSD returned HTTP ' + response.status);
        return response.json();
    }

    for (const [leagueId, name] of leagues) {
        try {
            let offset = 0;
            counts[name] = 0;
            while (true) {
                const query = new URLSearchParams({
                    league_id: String(leagueId), status: 'finished', date_from: dateFrom, date_to: dateTo,
                    limit: String(pageSize), offset: String(offset),
                });
                const page = await request('events/?' + query);
                if (!Array.isArray(page.results)) throw new Error('Unexpected results page');
                for (const event of page.results) {
                    const result = finishedResult(event, leagueId, oldest, now);
                    if (!result) continue;
                    counts[name] += 1;
                    if (!isDeepStrictEqual(result, saved[event.id])) pending.push({ id: event.id, leagueId, result });
                }
                if (!page.next) break;
                if (!page.results.length) throw new Error('Pagination did not advance');
                offset += page.results.length;
            }
        } catch (error) {
            failures.push(name + ': ' + error.message);
            if (error.message === 'BSD returned HTTP 429') break;
        }
    }

    pending.sort((left, right) => left.result.kickoffAt - right.result.kickoffAt || left.id - right.id);
    for (const { id, leagueId, result } of pending) {
        if (calls >= maxRequests || failures.some(failure => failure.endsWith('HTTP 429'))) break;
        try {
            const event = await request('events/' + id + '/');
            const detail = finishedResult(event, leagueId, oldest, now);
            if (event.id === id && isDeepStrictEqual(detail, result)) updates[id] = result;
            else failures.push('List and detail disagree for match ' + id);
        } catch (error) {
            failures.push('Match ' + id + ': ' + error.message);
        }
    }

    for (const [id, result] of Object.entries(saved)) {
        if (result.kickoffAt < oldest) updates[id] = null;
    }
    if (ref && Object.keys(updates).length) await ref.update(updates);
    const confirmed = Object.fromEntries(Object.entries(updates).filter(([, result]) => result !== null));
    const report = JSON.stringify({ counts, calls, quotaRemaining, confirmed, pending: pending.length - Object.keys(confirmed).length, written: Boolean(ref), failures });
    // Keep redirected Windows Task Scheduler logs readable across console code pages.
    console.log(report.replace(/[^\x00-\x7f]/g, char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0')));
    if (failures.length) process.exitCode = 1;
}

async function main() {
    if (!process.argv.includes('--write')) return sync();
    const { FIREBASE_SERVICE_ACCOUNT_KEY: key, NEXT_PUBLIC_FIREBASE_DATABASE_URL: databaseURL } = process.env;
    if (!key || !databaseURL) throw new Error('Firebase credentials and database URL are required in write mode');
    const account = JSON.parse(key.startsWith('{') ? key : Buffer.from(key, 'base64').toString('utf8'));
    const app = initializeApp({ credential: cert(account), databaseURL });
    try {
        await sync(getDatabase(app));
    } finally {
        await deleteApp(app);
    }
}

if (import.meta.main) main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
