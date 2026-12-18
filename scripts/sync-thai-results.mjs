import { isDeepStrictEqual } from 'node:util';
import { cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';

const api = 'https://competition.tl.prod.c0d1um.io/thaileague/api/';
const matchesPath = 'match-day-match-public/';
const leagues = new Map([[1, 'Thai League 1'], [2, 'Thai League 2']]);
const retention = 7 * 86400000;
const bangkokDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit',
});

function validScore(value) {
    return Number.isSafeInteger(value) && value >= 0 && value <= 99;
}

export function confirmedThaiResult(match, tournament, oldest, now) {
    if (match?.match_status !== 2 || match.is_ca_approve !== true || match.is_cancel !== false ||
        match.tournament_id !== tournament.id || !Number.isSafeInteger(match.id) || match.id <= 0 ||
        !Number.isSafeInteger(match.home_team) || !Number.isSafeInteger(match.away_team) ||
        match.home_team === match.away_team || typeof match.home_team_name !== 'string' || !match.home_team_name.trim() ||
        typeof match.away_team_name !== 'string' || !match.away_team_name.trim() ||
        !validScore(match.home_goal_count) || !validScore(match.away_goal_count)) return null;

    const date = match.start_date;
    const time = match.start_time;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}(?::\d{2})?$/.test(time)) return null;
    const kickoffAt = Date.parse(date + 'T' + time + '+07:00');
    if (!Number.isFinite(kickoffAt) || kickoffAt < oldest || kickoffAt >= now) return null;

    const homePenalties = match.home_penalty_goal_count;
    const awayPenalties = match.away_penalty_goal_count;
    const hasPenalties = Number(homePenalties) > 0 || Number(awayPenalties) > 0;
    if (hasPenalties && (!validScore(homePenalties) || !validScore(awayPenalties) || homePenalties === awayPenalties)) return null;

    return {
        league: leagues.get(tournament.tier),
        tournamentId: tournament.id,
        kickoffAt,
        home: match.home_team_name.trim(),
        away: match.away_team_name.trim(),
        homeScore: match.home_goal_count,
        awayScore: match.away_goal_count,
        ...(hasPenalties && { homePenalties, awayPenalties }),
    };
}

async function request(path) {
    const response = await fetch(new URL(path, api), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
    });
    if (!response.ok) throw new Error('Thai League returned HTTP ' + response.status);
    return response.json();
}

async function sync(database) {
    const now = Date.now();
    const cutoff = now - retention;
    const ref = database?.ref('verified_thai_results');
    const [tournaments, snapshot] = await Promise.all([
        request('tournament-public/?latest_activated_season=True&show_in_public_website=True'),
        ref?.once('value'),
    ]);
    const saved = snapshot?.val() ?? {};
    const updates = {};
    const counts = {};
    const failures = [];
    for (const [tier, name] of leagues) {
        try {
            const candidates = tournaments.results.filter(item => item.tier === tier && item.category === 1 &&
                item.show_in_public_website === true && ['League', 'League and cup'].includes(item.tournament_type_name_en));
            if (candidates.length !== 1 || !Number.isSafeInteger(candidates[0].id)) throw new Error('Active tournament ambiguous');
            const [tournament] = candidates;
            const params = new URLSearchParams({
                tournament: String(tournament.id), match_status: 'results', only_valid_match: 'True',
                none_pagination: 'True', start_date__gte: bangkokDay.format(cutoff), end_date__lte: bangkokDay.format(now),
            });
            const rows = await request(matchesPath + '?' + params);
            if (!Array.isArray(rows)) throw new Error('Unexpected match list');
            counts[name] = 0;
            for (const match of rows) {
                const result = confirmedThaiResult(match, tournament, cutoff, now);
                if (!result) continue;
                counts[name] += 1;
                if (isDeepStrictEqual(saved[match.id], result)) continue;
                try {
                    const detail = await request(matchesPath + match.id + '/');
                    if (detail.id !== match.id || detail.home_team !== match.home_team || detail.away_team !== match.away_team ||
                        !isDeepStrictEqual(confirmedThaiResult(detail, tournament, cutoff, now), result)) {
                        throw new Error('Approved list and detail disagree');
                    }
                    updates[match.id] = result;
                } catch (error) {
                    failures.push(name + ' match ' + match.id + ': ' + error.message);
                }
            }
        } catch (error) {
            failures.push(name + ': ' + error.message);
        }
    }
    for (const [id, result] of Object.entries(saved)) {
        if (result.kickoffAt < cutoff) updates[id] = null;
    }
    if (ref && Object.keys(updates).length) await ref.update(updates);
    const confirmed = Object.entries(updates).filter(([, result]) => result !== null);
    console.log(JSON.stringify({ counts, written: Boolean(ref), confirmed: confirmed.map(([id, row]) => [id, row.homeScore, row.awayScore]), failures }));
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
