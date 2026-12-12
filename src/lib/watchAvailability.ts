import type { Match } from '@/types/football';

type Watchable = Pick<Match, 'status' | 'link' | 'streamLinks' | 'backupChannelListed'>;

export function hasListedStream(value?: string) {
    const raw = value?.trim() ?? '';
    const url = /<iframe\b/i.test(raw) ? raw.match(/\bsrc=["']([^"']+)["']/i)?.[1]?.trim() ?? '' : raw;
    if (url.includes('/api/stream/resolve')) return false;
    if (/^\/api\/proxy\/stream(?:\?|$)/.test(url)) return true;
    try {
        const { protocol } = new URL(url);
        return protocol === 'https:' || protocol === 'http:';
    } catch {
        return false;
    }
}

export function watchAvailability(match: Watchable) {
    if (match.status === 'FINISHED') return 'score';
    const listed = match.backupChannelListed || hasListedStream(match.link)
        || match.streamLinks?.some(channel => hasListedStream(channel.url));
    if (match.status === 'LIVE') return listed ? 'live' : 'score';
    return listed ? 'scheduled' : 'pending';
}

export function hasWatchChannel(match: Watchable) {
    const status = watchAvailability(match);
    return status === 'live' || status === 'scheduled';
}

export const watchLabels = {
    th: { live: 'มีช่องให้เลือก', scheduled: 'มีช่องแล้ว · รอเริ่ม', pending: 'รอประกาศช่อง', score: 'ติดตามสกอร์' },
    lo: { live: 'ມີຊ່ອງໃຫ້ເລືອກ', scheduled: 'ມີຊ່ອງແລ້ວ · ລໍຖ້າເລີ່ມ', pending: 'ລໍຖ້າປະກາດຊ່ອງ', score: 'ຕິດຕາມຄະແນນ' },
} as const;
