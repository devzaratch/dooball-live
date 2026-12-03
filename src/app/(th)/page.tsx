import type { Metadata } from 'next';
import HomeClient from './HomeClient';

export const metadata: Metadata = {
  alternates: { canonical: '/', languages: { 'th-TH': '/', 'lo-LA': '/lo' } },
};

export default HomeClient;
