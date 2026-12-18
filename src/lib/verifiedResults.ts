import { feedDay, vientianeDay } from '@/app/lo/matchDate';
import { adminDb } from '@/lib/firebaseAdmin';
import type { Match } from '@/types/football';

const leagueName = 'Shopee Cup';
const bsdLeagues = new Set([
    'Premier League', 'La Liga', 'Serie A', 'Bundesliga', 'Ekstraklasa',
    'Carabao Cup', 'J1 League', 'Conference League', 'A-League Men',
]);
const thaiLeagues = new Set(['Thai League 1', 'Thai League 2']);
const thaiTeamAliases: Record<string, string> = {
    'สิงห์เชียงราย': 'สิงห์เชียงรายยูไนเต็ด',
    'นครปฐม': 'นครปฐมยูไนเต็ด',
    'มหาสารคามยูไนเต็ด': 'มหาสารคามซีซี',
};

const leagueAliases: Record<string, string> = {
    'Europa Conference League': 'Conference League',
    'UEFA Conference League': 'Conference League',
    'ออสเตรเลีย | A - ลีก': 'A-League Men',
    'Thai Premier League': 'Thai League 1',
    'Thai League Two': 'Thai League 2',
};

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
    'สวายเรียง เอฟซี': 'PKR Svay Rieng',
    'ไลออน ซิตี้ เซเลอร์ส': 'Lion City Sailors',
    'จาเกียลโลเนีย เบียลีสต็อก': 'Jagiellonia Białystok',
    'โปกอน เซซิน': 'Pogoń Szczecin',
    'วิสล่า พล็อค': 'Wisła Płock',
    'เลช พอซนาน': 'Lech Poznań',
    'คริสตัล พาเลซ': 'Crystal Palace',
    'ซันเดอร์แลนด์': 'Sunderland',
    'ลิเวอร์พูล': 'Liverpool',
    'เอเอฟซี บอร์นมัธ': 'Bournemouth',
    'ฟลีตวู้ด ทาวน์': 'Fleetwood Town',
    'เอฟเวอร์ตัน': 'Everton',
    'พานาธิไนกอส': 'Panathinaikos',
    'ไบรท์ตัน แอนด์ โฮฟ อัลเบี้ยน': 'Brighton & Hove Albion',
    'ฮาร์ทส์': 'Heart of Midlothian',
    'ไฟร์บวร์ก': 'Freiburg',
    'แทร็บซอนสปอร์': 'Trabzonspor',
    'อตาลันต้า': 'Atalanta',
    'มอลล์บี้': 'Mjällby AIF',
    'โมนาโก': 'Monaco',
    'อาแจ็กซ์': 'Ajax',
    'เคตาเฟ่': 'Getafe',
    'ซิดนี่': 'Sydney',
    'เพิร์ธ กลอรี่': 'Perth Glory',
    'บาเยิร์น มิวนิค': 'Bayern München',
    'แวร์เดอร์เบรเมน': 'Werder Bremen',
    'แมนเชสเตอร์ซิตี้': 'Manchester City',
    'ฮัลล์ ซิตี้': 'Hull City',
    'เอสปันญ่อล': 'Espanyol',
};

type Result = {
    kickoffAt: number;
    home: string;
    away: string;
    homeScore: number;
    awayScore: number;
    league: string;
    homePenalties: number;
    awayPenalties: number;
    tournamentId: number;
};

function matchKey(league: string, day: string, home: string, away: string) {
    if (thaiLeagues.has(league)) {
        const thaiTeamKey = (name: string) => {
            const key = name.normalize('NFC').replace(/\s+/g, '').replace(/เอฟซี$/u, '');
            return thaiTeamAliases[key] ?? key;
        };
        return JSON.stringify([league, day, thaiTeamKey(home), thaiTeamKey(away)]);
    }
    const teamKey = (name: string) => (Object.hasOwn(aliases, name) ? aliases[name] : name)
        .normalize('NFC').toLowerCase().trim().replace(/^(?:afc|fc|sc|sv|as|fk)\s+|\s+fc$/g, '');
    return JSON.stringify([league, day, teamKey(home), teamKey(away)]);
}

function validScore(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

async function readResults(source: 'shopee' | 'bsd' | 'thai'): Promise<Map<string, Match>> {
    const results = new Map<string, Match>();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
        const snapshot = await Promise.race([
            adminDb.ref('verified_' + source + '_results').once('value'),
            new Promise<null>(resolve => {
                timeout = setTimeout(() => resolve(null), 2500);
            }),
        ]);
        const now = Date.now();
        snapshot?.forEach(child => {
            const id = child.key;
            const data = child.val() as Partial<Result> | null;
            const league = source === 'shopee' ? leagueName : data?.league;
            const maxAgeDays = source === 'bsd' ? 3 : 7;
            const validId = source === 'shopee' ? /^[a-z0-9]+$/ : /^[1-9]\d*$/;
            if (!id || !validId.test(id) || !league || (source === 'bsd' && !bsdLeagues.has(league)) ||
                (source === 'thai' && (!thaiLeagues.has(league) || !validScore(data?.tournamentId) || data.tournamentId === 0)) ||
                typeof data?.kickoffAt !== 'number' || !Number.isFinite(data.kickoffAt) ||
                data.kickoffAt < now - maxAgeDays * 86400000 || data.kickoffAt > now ||
                typeof data.home !== 'string' || !data.home.trim() || typeof data.away !== 'string' || !data.away.trim() ||
                !validScore(data.homeScore) || !validScore(data.awayScore)) return;
            const kickoff = new Date(data.kickoffAt);
            const date = vientianeDay(kickoff);
            results.set(matchKey(league, date, data.home, data.away), {
                id: source + '-' + id,
                date,
                kickoffTime: kickoff.toISOString(),
                status: 'FINISHED',
                league: { name: league },
                homeTeam: { name: data.home, logo: '', score: data.homeScore },
                awayTeam: { name: data.away, logo: '', score: data.awayScore },
                penaltyScore: validScore(data.homePenalties) && validScore(data.awayPenalties)
                    ? { home: data.homePenalties, away: data.awayPenalties } : undefined,
                resultSourceUrl: source === 'shopee'
                    ? 'https://aseanutdfc.com/asean-club-championship/match/' + id + '/details'
                    : source === 'bsd'
                        ? 'https://sports.bzzoiro.com/matches/' + id + '/'
                        : 'https://thaileague.co.th/results/' + data.tournamentId + '/match/' + id,
            });
        });
    } catch (error) {
        console.warn('Verified results unavailable:', source, error instanceof Error ? error.message : String(error));
    } finally {
        clearTimeout(timeout);
    }
    return results;
}

export async function readVerifiedResults(includeArchive: boolean) {
    if (!includeArchive) return readResults('shopee');
    const [shopee, bsd, thai] = await Promise.all([readResults('shopee'), readResults('bsd'), readResults('thai')]);
    return new Map([...shopee, ...bsd, ...thai]);
}

export function mergeVerifiedResults(matches: Match[], verified: ReadonlyMap<string, Match>, includeArchive: boolean) {
    const remaining = new Map(verified);
    const updated = matches.flatMap(match => {
        const league = Object.hasOwn(leagueAliases, match.league.name) ? leagueAliases[match.league.name] : match.league.name;
        const key = matchKey(league, feedDay(match.date) || feedDay(match.kickoffTime), match.homeTeam.name, match.awayTeam.name);
        const official = verified.get(key);
        if (!official) return [match];
        if (includeArchive && !remaining.has(key)) return [];
        remaining.delete(key);
        return [{
            ...match,
            status: 'FINISHED',
            kickoffTime: official.kickoffTime,
            currentMinute: 'FT',
            homeTeam: { ...match.homeTeam, score: official.homeTeam.score },
            awayTeam: { ...match.awayTeam, score: official.awayTeam.score },
            penaltyScore: official.penaltyScore,
            resultSourceUrl: includeArchive ? official.resultSourceUrl : undefined,
        } satisfies Match];
    });
    return includeArchive ? [...updated, ...remaining.values()] : updated;
}
