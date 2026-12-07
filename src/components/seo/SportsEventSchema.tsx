import { SITE_ORIGIN } from '@/lib/siteOrigin';
import { matchPath } from '@/lib/matchPath';
import { Match } from '@/types/football';

// 🏆 SportsEvent JSON-LD Schema — เป็น Server Component (render ติดใน HTML จริง)
// วัตถุประสงค์: ให้ Google ประกาศคู่แข่งขันในผลการค้นหา + เข้าใจบริบทหน้า watch มากขึ้น
// NOTE: ต้อง render จาก Server Component เท่านั้น (JSON-LD จาก component แบบ ssr:false จะไม่ปรากฏใน HTML ที่ Google เก็บ)

interface SportsEventSchemaProps {
    match: Match;
    slug: string;
}

const SITE_URL = SITE_ORIGIN;

export default function SportsEventSchema({ match, slug }: SportsEventSchemaProps) {
    const homeName = match.homeTeam?.name || 'ทีมเหย้า';
    const awayName = match.awayTeam?.name || 'ทีมเยือน';
    const leagueName = match.league?.name || 'ฟุตบอลสด';
    const eventUrl = new URL(matchPath({ id: slug, slug: match.slug }), SITE_URL).href;
    const startDate = /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(match.kickoffTime)
        && Number.isFinite(Date.parse(match.kickoffTime)) ? match.kickoffTime : undefined;

    const schema = {
        '@context': 'https://schema.org',
        '@type': 'SportsEvent',
        name: `${homeName} พบ ${awayName} — ${leagueName}`,
        sport: 'Football',
        description: `ถ่ายทอดสดฟุตบอล ${leagueName} ระหว่าง ${homeName} พบ ${awayName} ฟรี คมชัดระดับ HD`,
        url: eventUrl,
        startDate,
        competitor: [
            {
                '@type': 'SportsTeam',
                name: homeName,
                ...(match.homeTeam?.logo ? { logo: match.homeTeam.logo } : {}),
            },
            {
                '@type': 'SportsTeam',
                name: awayName,
                ...(match.awayTeam?.logo ? { logo: match.awayTeam.logo } : {}),
            },
        ],
        broadcastEvent: {
            '@type': 'BroadcastEvent',
            name: `ถ่ายทอดสด ${homeName} vs ${awayName}`,
            isLiveOnly: match.status === 'LIVE',
            broadcastOfEvent: eventUrl,
            potentialAction: {
                '@type': 'WatchAction',
                target: eventUrl,
            },
        },
        provider: {
            '@type': 'Organization',
            name: 'Dooball Live',
            url: SITE_URL,
        },
    };

    return (
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }}
        />
    );
}
