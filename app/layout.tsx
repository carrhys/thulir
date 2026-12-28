import type { Metadata, Viewport } from 'next';
import { Splash } from '@/components/Splash';
import { Visits } from '@/components/Visits';
import './globals.css';

export const metadata: Metadata = {
  title: 'THULIR',
  description: 'A shared plant that grows when you stay in touch.',
  robots: { index: false },
  referrer: 'no-referrer',
};
export const viewport: Viewport = { themeColor: '#8fd6c4', width: 'device-width', initialScale: 1 };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Visits />
        {/* Last, so that everything the page waits for is known before the splash checks. */}
        <Splash />
        <noscript><style>{'.splash { display: none }'}</style></noscript>
      </body>
    </html>
  );
}
