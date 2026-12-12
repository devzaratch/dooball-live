import type { Match } from '@/types/football';
import { hasWatchChannel } from '@/lib/watchAvailability';
import { feedDay, vientianeDay, vientianeTime } from './matchDate';

export function matchKickoff(match: Match) {
    const time = match.kickoffTime;
    if (/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(time)) return time.padStart(5, '0');

    const iso = time.match(/^\d{4}-\d{2}-\d{2}T(\d{2}:[0-5]\d)(?::[0-5]\d(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/i);
    if (!iso || Number(iso[1].slice(0, 2)) > 23) return '';
    if (!iso[2]) return iso[1];
    const date = new Date(time);
    return Number.isFinite(date.valueOf()) ? vientianeTime(date) : '';
}

export function getTonightMatches(matches: Match[], now: Date) {
    const localTime = vientianeTime(now);
    const earlyMorning = localTime < '06:00';
    const evening = vientianeDay(new Date(now.valueOf() - (earlyMorning ? 86_400_000 : 0)));
    const morning = vientianeDay(new Date(now.valueOf() + (earlyMorning ? 0 : 86_400_000)));
    const nowKey = vientianeDay(now) + 'T' + localTime;
    const start = evening + 'T18:00';
    const end = morning + 'T06:00';
    const rows = matches.flatMap(match => {
        if (match.status === 'FINISHED') return [];
        const day = feedDay(match.date) || feedDay(match.kickoffTime);
        const time = matchKickoff(match);
        const stamp = day + 'T' + time;
        if (!day || !time || stamp < start || stamp >= end) return [];
        if (match.status !== 'LIVE' && stamp < nowKey) return [];
        return [{ match, day, time, stamp, rank: Number(hasWatchChannel(match)) * 2 + Number(match.status === 'LIVE') }];
    }).sort((a, b) => b.rank - a.rank || a.stamp.localeCompare(b.stamp));
    return { evening, morning, rows: rows.slice(0, 5) };
}
