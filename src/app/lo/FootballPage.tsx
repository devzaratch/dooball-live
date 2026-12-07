import { matchPath } from '@/lib/matchPath';
import type { Metadata } from 'next';
import Link from 'next/link';
import { fetchFromFirebase } from '@/lib/matchFeed';
import type { Match } from '@/types/football';
import { feedDay, laoDate, vientianeDay } from './matchDate';
import RefreshMatches from './refresh';

const pages = {
  live: { path: '/lo', title: 'ເບິ່ງບານສົດ', description: 'ຕິດຕາມຄູ່ທີ່ກຳລັງແຂ່ງຂັນ ແລະ ເບິ່ງເວລາເຕະຂອງຄູ່ຕໍ່ໄປ.' },
  today: { path: '/lo/today', title: 'ຕາຕະລາງບານມື້ນີ້', description: 'ເບິ່ງບານມື້ນີ້ ແລະ ກວດເວລາແຂ່ງຂັນຂອງແຕ່ລະຄູ່ຕາມເວລາວຽງຈັນ.' },
  results: { path: '/lo/results', title: 'ຜົນບານ', description: 'ຕິດຕາມຜົນບານສົດ ແລະ ຜົນການແຂ່ງຂັນທີ່ຈົບແລ້ວ ແຍກຕາມວັນແຂ່ງຂັນ.' },
};

type View = keyof typeof pages;

export function pageMetadata(view: View): Metadata {
  const { title, description, path } = pages[view];
  const pageTitle = title + ' | Dooball Live';
  return {
    title: pageTitle, description,
    alternates: {
      canonical: path,
      languages: view === 'live' ? { 'lo-LA': path, 'th-TH': '/' } : undefined,
    },
    openGraph: { title: pageTitle, description, url: path, locale: 'lo_LA', type: 'website' },
    twitter: { card: 'summary', title: pageTitle, description },
  };
}

const statusLabel = { LIVE: 'ກຳລັງແຂ່ງ', FINISHED: 'ຈົບແລ້ວ', UPCOMING: 'ລໍຖ້າແຂ່ງ' };

function kickoff(match: Match) {
  const time = match.kickoffTime;
  if (/^\d{1,2}:\d{2}$/.test(time)) return time.padStart(5, '0');
  if (/^\d{4}-\d{2}-\d{2}T/.test(time) && !Number.isNaN(Date.parse(time))) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Vientiane', hour: '2-digit', minute: '2-digit' }).format(new Date(time));
  }
  return '';
}

function MatchSection({ title, matches, empty }: { title: string; matches: Match[]; empty: string }) {
  return <section className="mt-8">
    <h2 className="mb-3 border-l-4 border-amber-400 pl-3 text-xl font-bold">{title}</h2>
    {matches.length === 0 ? <p className="rounded-xl bg-slate-900 p-5 text-slate-300">{empty}</p> :
      <ul className="divide-y divide-slate-700 overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
        {matches.map(m => <li key={m.id}>
          <Link prefetch={false} href={matchPath(m)} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 p-4 hover:bg-slate-800 focus-visible:outline-amber-400">
            <span className="text-sm text-slate-300">{m.league.name === 'ทั่วไป' ? 'ບານເຕະ' : m.league.name}</span>
            <span className={m.status === 'LIVE' ? 'text-sm text-emerald-300' : 'text-sm text-slate-300'}>{statusLabel[m.status]}</span>
            <strong className="min-w-0 break-words">{m.homeTeam.name} <span className="font-normal text-slate-400">ພົບ</span> {m.awayTeam.name}</strong>
            <strong className="text-right tabular-nums text-amber-300">{m.status === 'UPCOMING' ? kickoff(m) : (m.homeTeam.score ?? '–') + ' – ' + (m.awayTeam.score ?? '–')}</strong>
          </Link>
        </li>)}
      </ul>}
  </section>;
}

export default async function FootballPage({ view }: { view: View }) {
  const matches = await fetchFromFirebase();
  const now = new Date();
  const today = vientianeDay(now);
  const localTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Vientiane', hour: '2-digit', minute: '2-digit' }).format(now);
  const ordered = (matches ?? []).map(match => ({ match, day: feedDay(match.date), time: kickoff(match) }))
    .sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));
  const live = ordered.filter(row => row.match.status === 'LIVE').map(row => row.match);
  const next = ordered.find(row => (row.day > today || (row.day === today && row.time >= localTime)) && row.match.status === 'UPCOMING');
  const finished = new Map<string, Match[]>();
  for (const { match, day } of ordered) {
    if (match.status !== 'FINISHED') continue;
    const group = finished.get(day) ?? [];
    group.push(match);
    finished.set(day, group);
  }
  return <main className="mx-auto max-w-4xl px-5 pb-20 pt-8">
    <nav aria-label="ເມນູບານເຕະ" className="mb-8 flex flex-wrap gap-2">
      {Object.entries(pages).map(([key, item]) => <Link key={key} href={item.path} aria-current={view === key ? 'page' : undefined}
        className={'rounded-full border px-4 py-3 text-sm font-bold ' + (view === key ? 'border-amber-400 bg-amber-400 text-slate-950' : 'border-slate-700 text-slate-200 hover:border-amber-400')}>{item.title}</Link>)}
    </nav>
    <h1 className="text-3xl font-black sm:text-4xl">{pages[view].title}</h1>
    <p className="mt-2 text-slate-300">{pages[view].description}</p>
    {matches === null ? <p role="status" className="mt-8 text-amber-300">ໂຫຼດຂໍ້ມູນບານບໍ່ສຳເລັດ. ກະລຸນາລອງໃໝ່.</p> : <>
      {view === 'today' && <MatchSection title={laoDate(today)} matches={ordered.filter(row => row.day === today).map(row => row.match)} empty="ຍັງບໍ່ມີລາຍການແຂ່ງຂັນສຳລັບມື້ນີ້." />}
      {view !== 'today' && <MatchSection title="ກຳລັງແຂ່ງຂັນ" matches={live} empty="ຕອນນີ້ຍັງບໍ່ມີຄູ່ທີ່ກຳລັງແຂ່ງຂັນ." />}
      {view === 'live' && next && <MatchSection title={'ຄູ່ຕໍ່ໄປ · ' + laoDate(next.day)} matches={ordered.filter(row => row.day === next.day && row.time === next.time && row.match.status === 'UPCOMING').map(row => row.match)} empty="" />}
      {view === 'results' && (finished.size ? [...finished.keys()].sort().reverse().map(day =>
        <MatchSection key={day} title={day ? laoDate(day) : 'ບໍ່ລະບຸວັນທີ'} matches={finished.get(day) ?? []} empty="" />
      ) : <MatchSection title="ຜົນການແຂ່ງຂັນ" matches={[]} empty="ຍັງບໍ່ມີຜົນຂອງຄູ່ທີ່ຈົບແລ້ວ." />)}
    </>}
    <RefreshMatches />
  </main>;
}
