'use client';
import type { Key } from '@/lib/words';
import { HearPage } from './HearPage';
import { useWords } from './language';
import { Sheet } from './ui';

const STEPS: [title: Key, words: Key][] = [
  ['Call the way you always do', 'By phone, WhatsApp or any other app. The green Call button opens it for you.'],
  ['Tell the plant', 'Press “We were in touch”. New leaves and a bud appear.'],
  ['The other person says yes', 'Then the bud opens, in both your colours.'],
  ['In between, send your voice', 'Press Talk to record a message or a short story. Press Listen to hear theirs.'],
];

/** What Thulir is and how to use it, in the order things happen. */
export function Guide() {
  const { t } = useWords();
  return (
    <>
      <p>{t('Thulir is a plant you share with someone you love. It grows when the two of you stay in touch.')}</p>
      <ol className="guide">
        {STEPS.map(([title, words]) => <li key={title}><strong>{t(title)}</strong>{t(words)}</li>)}
      </ol>
      <p>{t('If life gets busy, the plant only falls asleep. One conversation wakes it.')}</p>
    </>
  );
}

export function GuideSheet({ onClose }: { onClose: () => void }) {
  const { t } = useWords();
  return (
    <Sheet title={t('How to use Thulir')} onClose={onClose}>
      <HearPage page="guide" />
      <Guide />
      <p className="soft">{t('Thulir never listens to your calls.')}</p>
    </Sheet>
  );
}
