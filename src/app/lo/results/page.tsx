import FootballPage, { pageMetadata } from '../FootballPage';

export const dynamic = 'force-dynamic';
export const metadata = pageMetadata('results');

export default function Page() {
  return <FootballPage view="results" />;
}
