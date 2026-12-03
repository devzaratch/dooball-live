import FootballPage, { pageMetadata } from '../FootballPage';

export const dynamic = 'force-dynamic';
export const metadata = pageMetadata('today');

export default function Page() {
  return <FootballPage view="today" />;
}
