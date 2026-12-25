import type { Metadata } from 'next';
import { Seed } from '@/components/Seed';

// The same preview for every link, so nothing leaks when it is forwarded.
export const metadata: Metadata = {
  title: 'A seed for you',
  description: 'Someone who misses you wants to grow a plant with you.',
};
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Seed token={(await params).token} />;
}
