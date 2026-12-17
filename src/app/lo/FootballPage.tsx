import { matchPath } from '@/lib/matchPath';
import type { Metadata } from 'next';
import Link from 'next/link';
import { fetchMatchesWithAvailability } from '@/lib/matchFeed';
import { matchPin, scoreMatch } from '@/lib/pinnedMatch';
import { watchAvailability, watchLabels } from '@/lib/watchAvailability';
import PinnedScores, { MatchPinButton } from '@/components/common/PinnedScores';
import type { Match } from '@/types/football';
import { feedDay, laoDate, vientianeDay, vientianeTime } from './matchDate';
import { getTonightMatches, matchKickoff } from './tonightMatches';
import RefreshMatches from './refresh';

const pages = {
  live: { path: '/lo', title: 'ເບິ່ງບານສົດ', description: 'ຕິດຕາມຄູ່ທີ່ກຳລັງແຂ່ງຂັນ ແລະ ເບິ່ງເວລາເຕະຂອງຄູ່ຕໍ່ໄປ.' },
  today: { path: '/lo/today', title: 'ຕາຕະລາງບານມື້ນີ້', description: 'ເບິ່ງບານມື້ນີ້ ແລະ ກວດເວລາແຂ່ງຂັນຂອງແຕ່ລະຄູ່ຕາມເວລາວຽງຈັນ.' },
  tonight: { path: '/lo/tonight', title: 'ຄືນນີ້ເບິ່ງບານຄູ່ໃດດີ?', description: 'ແນະນຳຄູ່ບານເຕະຄືນນີ້ຈາກໂປຣແກຣມຈິງ ພ້ອມເວລາເຕະ ແລະ ສະຖານະຊ່ອງຮັບຊົມ.' },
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

function MatchSection({ title, matches, empty }: { title: string; matches: Match[]; empty: string }) {
  return <section className="mt-8">
    <h2 className="mb-3 border-l-4 border-amber-400 pl-3 text-xl font-bold">{title}</h2>
    {matches.length === 0 ? <p className="rounded-xl bg-slate-900 p-5 text-slate-300">{empty}</p> :
      <ul className="divide-y divide-slate-700 overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
        {matches.map(m => <li key={m.id} className="flex items-center gap-2 pr-3">
          <Link prefetch={false} href={m.resultSourceUrl ?? matchPath(m)} className="grid min-w-0 flex-1 grid-cols-[1fr_auto] gap-x-3 gap-y-1 p-4 hover:bg-slate-800 focus-visible:outline-amber-400">
            <span className="text-sm text-slate-300">{m.league.name === 'ทั่วไป' ? 'ບານເຕະ' : m.league.name}</span>
            <span className={m.status === 'LIVE' ? 'text-sm text-emerald-300' : 'text-sm text-slate-300'}>{statusLabel[m.status]}</span>
            <strong className="min-w-0 break-words">{m.homeTeam.name} <span className="font-normal text-slate-400">ພົບ</span> {m.awayTeam.name}</strong>
            <strong className="text-right tabular-nums text-amber-300">{m.status === 'UPCOMING' ? matchKickoff(m) : (m.homeTeam.score ?? '–') + ' – ' + (m.awayTeam.score ?? '–')}</strong>
            {m.penaltyScore && <span className="col-start-2 text-right text-xs tabular-nums text-slate-300">ຈຸດໂທດ {m.penaltyScore.home} – {m.penaltyScore.away}</span>}
            <span className="col-span-2 text-xs font-medium text-slate-300">{m.resultSourceUrl ? 'ແຫຼ່ງຂໍ້ມູນຜົນບານ' : watchLabels.lo[watchAvailability(m)]}</span>
          </Link>
          {!m.resultSourceUrl && <MatchPinButton pin={matchPin(m)} locale="lo" />}
        </li>)}
      </ul>}
  </section>;
}

export default async function FootballPage({ view }: { view: View }) {
  const matches = await fetchMatchesWithAvailability(view === 'results');
  const now = new Date();
  const today = vientianeDay(now);
  const localTime = vientianeTime(now);
  const tonight = view === 'tonight' && matches ? getTonightMatches(matches, now) : null;
  const ordered = (matches ?? []).map(match => ({ match, day: feedDay(match.date), time: matchKickoff(match) }))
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
    <div className="mt-6"><PinnedScores matches={matches?.map(scoreMatch) ?? []} locale="lo" /></div>
    {matches === null ? <p role="status" className="mt-8 text-amber-300">ໂຫຼດຂໍ້ມູນບານບໍ່ສຳເລັດ. ກະລຸນາລອງໃໝ່.</p> : <>
      {view === 'today' && <MatchSection title={laoDate(today)} matches={ordered.filter(row => row.day === today).map(row => row.match)} empty="ຍັງບໍ່ມີລາຍການແຂ່ງຂັນສຳລັບມື້ນີ້." />}
      {tonight && <section className="mt-8">
        <h2 className="border-l-4 border-amber-400 pl-3 text-xl font-bold">{laoDate(tonight.evening)} <span aria-hidden="true">–</span> {laoDate(tonight.morning)}</h2>
        <p className="mb-4 mt-2 text-sm text-slate-300">18:00–06:00 · ເວລາວຽງຈັນ · ເລືອກຄູ່ທີ່ມີຊ່ອງຮັບຊົມ ແລະ ຄູ່ທີ່ກຳລັງແຂ່ງກ່ອນ</p>
        {tonight.rows.length === 0 ? <p className="rounded-xl bg-slate-900 p-5 text-slate-300">
          ຍັງບໍ່ມີຄູ່ແນະນຳສຳລັບຄືນນີ້. <Link href="/lo/today" className="font-bold text-amber-300 hover:underline">ເບິ່ງຕາຕະລາງມື້ນີ້</Link>
        </p> : <ul className="grid gap-3">
          {tonight.rows.map(({ match, day, time }) => <li key={matchPin(match).key} className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 pr-3">
            <Link prefetch={false} href={matchPath(match)} className="min-w-0 flex-1 rounded-2xl p-4 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-amber-400">
              <span className="block text-sm text-amber-300">{laoDate(day)} · {time} · {match.league.name === 'ทั่วไป' ? 'ບານເຕະ' : match.league.name}</span>
              <strong className="my-1 block break-words">{match.homeTeam.name} ພົບ {match.awayTeam.name}</strong>
              <span className="block text-sm text-slate-300">{statusLabel[match.status]} · {watchLabels.lo[watchAvailability(match)]}</span>
            </Link>
            <MatchPinButton pin={matchPin(match)} locale="lo" />
          </li>)}
        </ul>}
      </section>}
      {(view === 'live' || view === 'results') && <MatchSection title="ກຳລັງແຂ່ງຂັນ" matches={live} empty="ຕອນນີ້ຍັງບໍ່ມີຄູ່ທີ່ກຳລັງແຂ່ງຂັນ." />}
      {view === 'live' && next && <MatchSection title={'ຄູ່ຕໍ່ໄປ · ' + laoDate(next.day)} matches={ordered.filter(row => row.day === next.day && row.time === next.time && row.match.status === 'UPCOMING').map(row => row.match)} empty="" />}
      {view === 'results' && (finished.size ? [...finished.keys()].sort().reverse().map(day =>
        <MatchSection key={day} title={day ? laoDate(day) : 'ບໍ່ລະບຸວັນທີ'} matches={finished.get(day) ?? []} empty="" />
      ) : <MatchSection title="ຜົນການແຂ່ງຂັນ" matches={[]} empty="ຍັງບໍ່ມີຜົນຂອງຄູ່ທີ່ຈົບແລ້ວ." />)}
    </>}
    <RefreshMatches />
  </main>;
}
