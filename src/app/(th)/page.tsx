import type { Metadata } from 'next';
import Link from 'next/link';
import HomeClient from './HomeClient';

export const metadata: Metadata = {
  alternates: { canonical: '/', languages: { 'th-TH': '/', 'lo-LA': '/lo' } },
};

const laoLinks = [
  { href: '/lo', label: 'ເບິ່ງບານສົດ' },
  { href: '/lo/today', label: 'ຕາຕະລາງບານມື້ນີ້' },
  { href: '/lo/tonight', label: 'ຄືນນີ້ເບິ່ງບານຄູ່ໃດດີ?' },
  { href: '/lo/results', label: 'ຜົນບານ' },
];

export default function HomePage() {
  return (
    <>
      <nav aria-label="ບານເຕະພາສາລາວ" lang="lo" className="mb-4 flex flex-wrap gap-2">
        {laoLinks.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            hrefLang="lo"
            className="inline-flex min-h-11 items-center rounded-full border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-100 hover:border-amber-400 hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            {label}
          </Link>
        ))}
      </nav>
      <HomeClient />
    </>
  );
}
