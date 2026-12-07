import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import MatchSeoContent from '@/components/seo/MatchSeoContent';
import SportsEventSchema from '@/components/seo/SportsEventSchema';
import { fetchFromFirebase } from '@/lib/matchFeed';
import { matchPath } from '@/lib/matchPath';
import { SITE_ORIGIN } from '@/lib/siteOrigin';
import WatchClient from './WatchClient';

const getMatch = cache(async (slug: string) => {
    const matches = await fetchFromFirebase();
    if (matches === null) throw new Error('Match feed unavailable');

    const matchesSlug = (item: (typeof matches)[number], value: string) =>
        item.id === value || item.slug?.toLowerCase() === value.toLowerCase();
    const match = matches.find(item =>
        matchesSlug(item, slug) || matchPath(item).slice('/watch/'.length) === slug
    );
    if (!match) notFound();
    return match;
});

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const match = await getMatch((await params).slug);
    const home = match.homeTeam.name;
    const away = match.awayTeam.name;
    const league = match.league.name;
    const finished = match.status === 'FINISHED';
    const title = (finished ? 'ผลบอล ' : 'ดูบอลสด ') + home + ' พบ ' + away;
    const description = finished
        ? `ผลการแข่งขัน ${league} ${home} ${match.homeTeam.score ?? '–'} – ${match.awayTeam.score ?? '–'} ${away}`
        : `ติดตามการแข่งขัน ${league} ระหว่าง ${home} พบ ${away}`;
    const imageQuery = new URLSearchParams({ home, away, league, time: match.kickoffTime });
    const image = '/api/og?' + imageQuery;
    const canonical = new URL(matchPath(match), SITE_ORIGIN).href;

    return {
        title,
        description,
        alternates: { canonical },
        openGraph: {
            title, description, url: canonical, siteName: 'Dooball Live',
            images: [{ url: image, width: 1200, height: 630, alt: home + ' พบ ' + away }],
            locale: 'th_TH',
        },
        twitter: { card: 'summary_large_image', title, description, images: [image] },
    };
}

export default async function Page({ params }: PageProps) {
    const match = await getMatch((await params).slug);
    const slug = match.slug || match.id;

    return (
        <>
            <WatchClient slug={slug} />
            <SportsEventSchema match={match} slug={slug} />
            <div className="max-w-[1600px] mx-auto px-3 md:px-6 pb-10">
                <MatchSeoContent match={match} slug={slug} />
            </div>
        </>
    );
}
