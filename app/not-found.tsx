'use client';
import Link from 'next/link';
import { useWords } from '@/components/language';

export default function NotFound() {
  const { t } = useWords();
  return (
    <main className="house"><div className="floor" style={{ paddingTop: 40 }}><div className="stack">
      <h1>{t('This page is not here')}</h1>
      <Link className="btn main" href="/">{t('Go to Thulir')}</Link>
    </div></div></main>
  );
}
