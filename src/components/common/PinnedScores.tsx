'use client';

import Link from 'next/link';
import { Pin as PinIcon, X } from 'lucide-react';
import { maxPinnedMatches, usePinnedMatches } from '@/hooks/usePinnedMatches';
import { matchPin, type Pin, type ScoreMatch } from '@/lib/pinnedMatch';

const copy = {
    th: {
        pin: 'ปักหมุดนัดนี้', unpin: 'นำหมุดออก', title: 'สกอร์ที่ปักหมุด',
        empty: 'กดปักหมุดบนคู่ที่อยากติดตาม ดูพร้อมกันได้สูงสุด 4 คู่',
        full: 'ปักหมุดครบ 4 คู่แล้ว นำหมุดออกหนึ่งคู่เพื่อเพิ่มคู่ใหม่',
        missing: 'ไม่อยู่ในฟีดล่าสุด', current: 'กำลังดู',
        LIVE: 'กำลังแข่ง', FINISHED: 'จบแล้ว', UPCOMING: 'รอเริ่ม',
    },
    lo: {
        pin: 'ປັກໝຸດຄູ່ນີ້', unpin: 'ເອົາໝຸດອອກ', title: 'ຄະແນນທີ່ປັກໝຸດ',
        empty: 'ປັກໝຸດຄູ່ທີ່ຢາກຕິດຕາມ ເບິ່ງພ້ອມກັນໄດ້ສູງສຸດ 4 ຄູ່',
        full: 'ປັກໝຸດຄົບ 4 ຄູ່ແລ້ວ ເອົາໝຸດອອກໜຶ່ງຄູ່ກ່ອນເພີ່ມຄູ່ໃໝ່',
        missing: 'ບໍ່ພົບໃນຂໍ້ມູນລ່າສຸດ', current: 'ກຳລັງເບິ່ງ',
        LIVE: 'ກຳລັງແຂ່ງ', FINISHED: 'ຈົບແລ້ວ', UPCOMING: 'ລໍຖ້າເລີ່ມ',
    },
};

type Locale = keyof typeof copy;

export function MatchPinButton({ pin, locale = 'th' }: { pin: Pin; locale?: Locale }) {
    const { pins, toggle } = usePinnedMatches();
    const pinned = pins.some(item => item.key === pin.key);
    const full = !pinned && pins.length >= maxPinnedMatches;
    const labels = copy[locale];
    const label = pinned ? labels.unpin : labels.pin;

    return (
        <button
            type="button"
            aria-label={label + ' · ' + pin.home + ' – ' + pin.away}
            aria-pressed={pinned}
            aria-disabled={full}
            title={full ? labels.full : label}
            onClick={event => {
                event.stopPropagation();
                if (!full) toggle(pin);
            }}
            className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl border focus-visible:outline-2 focus-visible:outline-amber-400 ${pinned ? 'border-amber-400/50 bg-amber-400/15 text-amber-300' : 'border-slate-700 bg-slate-950 text-slate-300'} ${full ? 'cursor-not-allowed opacity-55' : 'hover:border-amber-400'}`}
        >
            <PinIcon aria-hidden="true" size={17} className={pinned ? 'fill-current' : ''} />
        </button>
    );
}

export default function PinnedScores({ matches, currentKey, locale = 'th' }: {
    matches: ScoreMatch[];
    currentKey?: string;
    locale?: Locale;
}) {
    const { pins, toggle } = usePinnedMatches();
    const labels = copy[locale];
    const liveMatches = pins.length ? new Map(matches.map(match => [matchPin(match).key, match])) : null;

    return (
        <section aria-label={labels.title} className="rounded-2xl border border-slate-700 bg-slate-900 p-3 sm:p-4">
            <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-bold text-slate-100"><PinIcon aria-hidden="true" size={16} className="text-amber-300" />{labels.title}</h2>
                <span className="text-sm tabular-nums text-slate-300" aria-live="polite">{pins.length}/{maxPinnedMatches}</span>
            </div>
            {pins.length === 0 ? <p className="mt-2 text-sm text-slate-300">{labels.empty}</p> : (
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {pins.map(pin => {
                        const match = liveMatches?.get(pin.key);
                        const name = pin.home + ' – ' + pin.away;
                        const score = match && match.status !== 'UPCOMING'
                            ? (match.homeTeam.score ?? '–') + ' : ' + (match.awayTeam.score ?? '–')
                            : null;
                        return <li key={pin.key} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 pl-3">
                            <div className="min-w-0 flex-1 py-2">
                                {match && pin.key !== currentKey
                                    ? <Link prefetch={false} href={pin.path} className="block break-words text-sm font-semibold text-slate-100 hover:text-amber-300">{name}</Link>
                                    : <span className="block break-words text-sm font-semibold text-slate-100">{name}</span>}
                                <p className="text-xs text-slate-300">
                                    {match ? labels[match.status] : labels.missing}
                                    {pin.key === currentKey && ' · ' + labels.current}
                                </p>
                            </div>
                            {score && <strong className="shrink-0 tabular-nums text-amber-300">{score}</strong>}
                            <button type="button" onClick={() => toggle(pin)} aria-label={labels.unpin + ' · ' + name}
                                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400">
                                <X size={16} aria-hidden="true" />
                            </button>
                        </li>;
                    })}
                </ul>
            )}
            {pins.length === maxPinnedMatches && <p className="mt-2 text-xs text-slate-300">{labels.full}</p>}
        </section>
    );
}
