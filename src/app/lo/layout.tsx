import Link from 'next/link';
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import '../globals.css';

const laoFont = localFont({ src: '../fonts/NotoSansLao.ttf', weight: '100 900', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://dooball-laos.vercel.app'),
};

export default function LaoLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="lo" className="dark">
      <body className={laoFont.className + ' min-h-screen bg-slate-950 text-slate-100'}>
        <header className="border-b border-white/10 bg-slate-900">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-3">
            <Link href="/lo" className="py-2 text-xl font-black"><span className="text-amber-400">DoBall</span>Laos</Link>
            <Link href="/" hrefLang="th" lang="th" className="p-3 text-sm text-slate-300">ภาษาไทย</Link>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
