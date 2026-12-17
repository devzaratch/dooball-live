import { adminDb } from '@/lib/firebaseAdmin';
import type { Match } from '@/types/football';
import { getMatchRoomKey } from '@/lib/utils';
import { hasListedStream } from '@/lib/watchAvailability';
import { mergeVerifiedResults, readVerifiedResults } from '@/lib/verifiedResults';

function formatRawMatches(rawData: Record<string, unknown> | unknown[]): Match[] {
    if (!rawData) return [];

    const rawArray = Array.isArray(rawData)
        ? rawData
        : Object.keys(rawData as Record<string, unknown>).map((key) => ({ id: key, ...(rawData as Record<string, Record<string, unknown>>)[key] }));

    return rawArray
        .filter((item) => item !== null)
        .map((item, index) => {
            const raw = item as Record<string, unknown>;
            const rawStreamLinks = raw.streamLinks && Array.isArray(raw.streamLinks) 
                ? (raw.streamLinks as Array<Record<string, unknown>>)
                    .filter((s) => s && s.url && s.url !== '#' && String(s.url).trim() !== '') 
                    .map((s, idx) => ({
                        id: String(s.id || `stream-${index}-${idx}`),
                        label: String(s.label || `ลิงก์สำรอง ${idx + 1}`),
                        url: String(s.url),
                        quality: s.quality ? String(s.quality) : undefined,
                    }))
                : [];

            const streamLinks = [...rawStreamLinks];

            // ตรวจสอบลิงก์หลัก: หาก embed_url เป็น '#' หรือว่าง ให้สลับไปใช้ item.link จากฐานข้อมูลทันที
            const validEmbedUrl = raw.embed_url && String(raw.embed_url).trim() !== '#' ? String(raw.embed_url).trim() : '';
            const validLink = raw.link && String(raw.link).trim() !== '#' ? String(raw.link).trim() : '';
            const mainStreamUrl = validEmbedUrl || validLink;

            if (mainStreamUrl && !streamLinks.some((s) => s.url === mainStreamUrl)) {
                streamLinks.unshift({
                    id: `stream-main-${index}`,
                    label: 'ลิงก์ถ่ายทอดสดหลัก (HD)',
                    url: mainStreamUrl,
                    quality: '1080p',
                });
            }

            const matchDate = raw.date_string || raw.date || raw.date_str || raw.match_date || raw.day || '';
            const rawStatus = String(raw.status || '').trim();
            const statusLower = rawStatus.toLowerCase();

            const isLiveMatch = raw.is_live === true || statusLower === 'live' || /^สด(?:\s|$)/u.test(rawStatus);
            const isFinishedMatch =
                rawStatus === 'FINISHED' ||
                rawStatus === 'จบการแข่งขัน' ||
                statusLower === 'ft' ||
                statusLower === 'finished' ||
                statusLower === 'ended' ||
                statusLower === 'full-time' ||
                statusLower === 'aet' ||
                statusLower === 'pen' ||
                (!isLiveMatch &&
                    raw.is_live === false &&
                    (raw.time === '00:00' || rawStatus === 'จบการแข่งขัน') &&
                    raw.home_score !== undefined &&
                    raw.home_score !== '-' &&
                    raw.home_score !== '?');

            const finalStatus = isFinishedMatch ? 'FINISHED' : (isLiveMatch ? 'LIVE' : 'UPCOMING');
            const kickoffTime = isFinishedMatch
                ? 'จบการแข่งขัน'
                : (raw.time && raw.time !== '00:00' && raw.time !== 'จบการแข่งขัน'
                    ? raw.time
                    : (raw.kickoffTime || '00:00'));

            const homeTeam = raw.homeTeam as Record<string, unknown> | undefined;
            const awayTeam = raw.awayTeam as Record<string, unknown> | undefined;
            const league = raw.league as Record<string, unknown> | string | undefined;

            return {
                id: String(raw.id ?? index),
                slug:
                    String(raw.slug || `${(String(raw.home || 'home')).toLowerCase().replace(/\s+/g, '-')}-vs-${(String(raw.away || 'away')).toLowerCase().replace(/\s+/g, '-')}`),
                date: String(matchDate),
                h2h: Array.isArray(raw.h2h)
                    ? raw.h2h.filter((entry): entry is string => typeof entry === 'string')
                    : undefined,
                dateOrder: (raw.date_order as number) ?? index,
                homeTeam: {
                    name: String(raw.home || homeTeam?.name || 'ทีมเหย้า'),
                    score: (raw.home_score !== undefined && raw.home_score !== null && raw.home_score !== '?') 
                        ? (typeof raw.home_score === 'number' || typeof raw.home_score === 'string' ? raw.home_score : String(raw.home_score)) 
                        : (typeof homeTeam?.score === 'number' || typeof homeTeam?.score === 'string' ? homeTeam.score : '-'),
                    logo: String(raw.home_logo || homeTeam?.logo || ''),
                },
                awayTeam: {
                    name: String(raw.away || awayTeam?.name || 'ทีมเยือน'),
                    score: (raw.away_score !== undefined && raw.away_score !== null && raw.away_score !== '?') 
                        ? (typeof raw.away_score === 'number' || typeof raw.away_score === 'string' ? raw.away_score : String(raw.away_score)) 
                        : (typeof awayTeam?.score === 'number' || typeof awayTeam?.score === 'string' ? awayTeam.score : '-'),
                    logo: String(raw.away_logo || awayTeam?.logo || ''),
                },
                league: {
                    name: typeof league === 'string' ? league : (String(league?.name || 'ทั่วไป')),
                    logo: String(raw.league_logo || (typeof league !== 'string' && league?.logo) || ''),
                },
                kickoffTime: String(kickoffTime),
                status: finalStatus,
                currentMinute: String(raw.currentMinute || raw.status || '0'),
                link: String(validLink || raw.link || ''),
                streamLinks: streamLinks,
            };
        });
}

async function fetchMatchListings(): Promise<Match[] | null> {
    const databaseURL =
        process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
        'https://football-888-b9a7e-default-rtdb.asia-southeast1.firebasedatabase.app';

    // 1. Direct REST fetch (ultra-fast, bypasses websocket peak connection limits)
    try {
        const restRes = await fetch(`${databaseURL}/matches.json`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
            headers: { 'Accept': 'application/json' },
        });

        if (restRes.ok) {
            const restData = await restRes.json();
            if (restData === null) return [];
            if (restData && typeof restData === 'object') {
                return formatRawMatches(restData);
            }
        }
    } catch (restErr) {
        console.warn('Firebase REST fetch notice:', (restErr as Error)?.message || restErr);
    }

    // 2. Fallback: Firebase Admin SDK using .once('value')
    try {
        if (adminDb) {
            const snapshot = await Promise.race([
                adminDb.ref('matches').once('value'),
                new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Match feed timeout')), 5000).unref()),
            ]);
            if (snapshot.exists()) {
                const data = snapshot.val() as Record<string, unknown>;
                return formatRawMatches(data);
            }
            return [];
        }
    } catch (err) {
        console.warn('Firebase Admin fetch notice:', (err as Error)?.message || err);
    }

    return null;
}

export async function fetchFromFirebase(includeArchive = false): Promise<Match[] | null> {
    const [matches, verified] = await Promise.all([fetchMatchListings(), readVerifiedResults(includeArchive)]);
    if (matches === null && (!includeArchive || !verified.size)) return null;
    return mergeVerifiedResults(matches ?? [], verified, includeArchive);
}

export async function fetchMatchesWithAvailability(includeArchive = false): Promise<Match[] | null> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const backupKeys = Promise.race([
        adminDb.ref('backup_streams').once('value').then(snapshot => {
            const keys = new Set<string>();
            snapshot.forEach(child => {
                const url: unknown = child.child('url').val();
                if (child.key && typeof url === 'string' && hasListedStream(url)) keys.add(child.key);
            });
            return keys;
        }),
        new Promise<null>(resolve => {
            timeout = setTimeout(() => resolve(null), 1500);
        }),
    ]).catch(() => null).finally(() => clearTimeout(timeout));

    const [matches, keys] = await Promise.all([fetchFromFirebase(includeArchive), backupKeys]);
    if (!matches || !keys?.size) return matches;
    return matches.map(match => keys.has(getMatchRoomKey(match))
        ? { ...match, backupChannelListed: true }
        : match);
}
