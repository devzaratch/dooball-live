import { feedDay, vientianeDay } from '@/app/lo/matchDate';
import { adminDb } from '@/lib/firebaseAdmin';
import type { Match } from '@/types/football';

const leagueName = 'Shopee Cup';
const aliases: Record<string, string> = {
    'บอร์เนียว เอฟซี': 'Borneo',
    'บอร์เนียว ซามารินดา': 'Borneo',
    'Borneo Samarinda': 'Borneo',
    'ราชบุรี เอฟซี': 'Ratchaburi',
    'Ratchaburi FC': 'Ratchaburi',
    'ฉาน ยูไนเต็ด': 'Shan United',
    'Shan United FC': 'Shan United',
    'การท่าเรือ เอฟซี': 'Port',
    'Port FC': 'Port',
    'เปอร์ซิบ บันดุง': 'Persib',
    'Persib Bandung': 'Persib',
    'ยะโฮร์ ดารุล ทักซิม': "Johor Darul Ta'zim",
    'บุรีรัมย์ ยูไนเต็ด': 'Buriram United',
};

type Result = {
    kickoffAt: number;
    home: string;
    away: string;
    homeScore: number;
    awayScore: number;
};

function matchKey(day: string, home: string, away: string) {
    const teamKey = (name: string) => (Object.hasOwn(aliases, name) ? aliases[name] : name).trim().toLowerCase();
    return JSON.stringify([day, teamKey(home), teamKey(away)]);
}

export async function readShopeeResults(): Promise<Map<string, Match>> {
    const results = new Map<string, Match>();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
        const snapshot = await Promise.race([
            adminDb.ref('verified_shopee_results').once('value'),
            new Promise<null>(resolve => {
                timeout = setTimeout(() => resolve(null), 1500);
            }),
        ]);
        const now = Date.now();
        snapshot?.forEach(child => {
            const id = child.key;
            const data = child.val() as Partial<Result> | null;
            if (!id || !/^[a-z0-9]+$/.test(id) || typeof data?.kickoffAt !== 'number' ||
                data.kickoffAt < now - 7 * 86400000 || data.kickoffAt > now ||
                typeof data.home !== 'string' || !data.home.trim() || typeof data.away !== 'string' || !data.away.trim() ||
                typeof data.homeScore !== 'number' || !Number.isSafeInteger(data.homeScore) || data.homeScore < 0 ||
                typeof data.awayScore !== 'number' || !Number.isSafeInteger(data.awayScore) || data.awayScore < 0) return;
            const kickoff = new Date(data.kickoffAt);
            const date = vientianeDay(kickoff);
            results.set(matchKey(date, data.home, data.away), {
                id: 'shopee-' + id,
                date,
                kickoffTime: kickoff.toISOString(),
                status: 'FINISHED',
                league: { name: leagueName },
                homeTeam: { name: data.home, logo: '', score: data.homeScore },
                awayTeam: { name: data.away, logo: '', score: data.awayScore },
                officialResultUrl: 'https://aseanutdfc.com/asean-club-championship/match/' + id + '/details',
            });
        });
    } catch (error) {
        console.warn('Verified Shopee results unavailable:', error instanceof Error ? error.message : String(error));
    } finally {
        clearTimeout(timeout);
    }
    return results;
}

export function mergeShopeeResults(matches: Match[], verified: ReadonlyMap<string, Match>, includeArchive: boolean) {
    const remaining = new Map(verified);
    const updated: Match[] = matches.map(match => {
        if (match.league.name !== leagueName) return match;
        const key = matchKey(feedDay(match.date) || feedDay(match.kickoffTime), match.homeTeam.name, match.awayTeam.name);
        const official = verified.get(key);
        if (!official) return match;
        remaining.delete(key);
        return {
            ...match,
            status: 'FINISHED',
            kickoffTime: official.kickoffTime,
            currentMinute: 'FT',
            homeTeam: { ...match.homeTeam, score: official.homeTeam.score },
            awayTeam: { ...match.awayTeam, score: official.awayTeam.score },
        };
    });
    return includeArchive ? [...updated, ...remaining.values()] : updated;
}
