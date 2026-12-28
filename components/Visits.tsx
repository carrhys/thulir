'use client';
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';
import { hideSecrets } from '@/lib/analytics';

const beforeSend = (event: BeforeSendEvent) => ({ ...event, url: hideSecrets(event.url) });

export function Visits() {
  return <Analytics beforeSend={beforeSend} />;
}
