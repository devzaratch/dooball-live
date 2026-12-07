export function matchPath(match: { id: string; slug?: string }) {
    return `/watch/${encodeURIComponent(match.slug || match.id)}`;
}
