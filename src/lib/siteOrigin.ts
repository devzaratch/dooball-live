const DEFAULT_SITE_ORIGIN = 'https://dooball-laos.vercel.app';
const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '');

// The legacy deployment setting omitted the hyphen in the public hostname.
export const SITE_ORIGIN =
    !configuredSiteUrl || configuredSiteUrl === 'https://dooballlaos.vercel.app'
        ? DEFAULT_SITE_ORIGIN
        : configuredSiteUrl;
