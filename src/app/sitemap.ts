import type { MetadataRoute } from 'next';
import { fetchFromFirebase } from '@/lib/matchFeed';
import { matchPath } from '@/lib/matchPath';
import { SITE_ORIGIN } from '@/lib/siteOrigin';

export const dynamic = 'force-dynamic';

const publicPaths = ['/', '/table', '/highlights', '/news', '/lo', '/lo/today', '/lo/results', '/lo/tonight'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const matches = await fetchFromFirebase();
    if (matches === null) throw new Error('Match feed unavailable while generating sitemap');

    const paths = new Set([...publicPaths, ...matches.map(matchPath)]);
    return Array.from(paths, path => ({ url: new URL(path, SITE_ORIGIN).href }));
}
