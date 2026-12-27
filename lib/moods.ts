/**
 * What the plant says when it has been quiet for a while. It teases only the person
 * reading. It never names a relative, or hints that somebody else did not answer.
 */
import { schedule, type Mood, type Rhythm } from './plant';
import { rounds } from './streak';

export type Step = 'hello' | 'sad' | 'angry' | 'dramatic' | 'asleep' | 'faded' | 'goodbye';
export interface Line {
  title: string;
  body: string;
}

const FACE: Record<Step, Mood> = {
  hello: 'hopeful', sad: 'sad', angry: 'angry', dramatic: 'dramatic', asleep: 'sleepy', faded: 'dramatic', goodbye: 'sleepy',
};
export const faceOf = (s: Step) => FACE[s];

const LINES: Record<Step, Line[]> = {
  hello: [
    { title: 'Hey. It’s me, your plant 🌱', body: 'Good day for a call, don’t you think? No pressure. A little pressure.' },
    { title: 'Psst 🌱', body: 'I have sun. I have water. You know what I don’t have? Gossip.' },
  ],
  sad: [
    { title: 'I’m not crying 🥺', body: 'It’s just dew. {days} quiet days of dew.' },
    { title: 'I practised my smile for you 🥺', body: 'Then I put it away again. It’s fine. I’m fine.' },
  ],
  angry: [
    { title: 'Fine 😤', body: 'I’ll just photosynthesise alone.' },
    { title: 'Oh, so your phone does work 😤', body: 'You read this. A call uses the very same phone.' },
  ],
  dramatic: [
    { title: 'Tell my pot I loved it 😭', body: 'I’m fainting. Slowly. With plenty of time for you to call.' },
    { title: 'This is my last leaf 😭', body: 'It isn’t. I have lots. But you felt something. Now go and call.' },
  ],
  asleep: [
    { title: 'I’ve gone to sleep 😴', body: 'I told the pot to wake me only for you. One conversation does it.' },
    { title: 'Zzz 😴', body: 'Dreaming of the days when you called. One conversation wakes me.' },
  ],
  faded: [
    { title: 'I’m being very brave about this 🥀', body: 'Don’t mind me. Your flowers are safe, and one conversation wakes me.' },
  ],
  goodbye: [
    { title: 'These reminders don’t seem to be working', body: 'So I’ll stop now. Your flowers are safe, and I’m here whenever you talk.' },
  ],
};
const GENTLE: Line = { title: 'A good day to say hello 🌱', body: 'Your plant would love some news. No rush.' };

/** The latest point the quiet has reached. A plant with drama off speaks up only on the two gentle days. */
export function stepFor(rhythm: Rhythm, quietDays: number, drama: boolean): Step | null {
  const { nudges, asleep, faded, dry } = schedule(rhythm);
  const period = nudges[0]!;
  if (!drama) return nudges.includes(quietDays) ? 'hello' : null;
  const at = (sevenths: number) => Math.round((period * sevenths) / 7);
  const steps: [number, Step][] = [
    [dry, 'goodbye'], [faded, 'faded'], [asleep, 'asleep'], [at(13), 'dramatic'], [at(11), 'angry'], [at(9), 'sad'], [period, 'hello'],
  ];
  return steps.find(([from]) => quietDays >= from)?.[1] ?? null;
}

const pick = <T>(list: T[], seed: string) => list[[...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length]!;

/** The seed keeps one line in place through a quiet spell and changes it for the next. */
export function lineFor(step: Step, quietDays: number, seed: string, drama = true): Line {
  const l = drama ? pick(LINES[step], seed + step) : GENTLE;
  return { title: l.title, body: l.body.replace('{days}', String(quietDays)) };
}

export function streakLine(count: number, rhythm: Rhythm, drama: boolean): Line {
  return {
    title: `Your streak of ${rounds(count, rhythm)} ends tonight 🔥`,
    body: drama ? 'I would never pressure you. I have only told every plant on this street about it.' : 'One conversation today keeps it going. Your rewards stay either way.',
  };
}
