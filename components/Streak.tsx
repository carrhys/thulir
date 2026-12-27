'use client';
import type { PlantView } from '@/lib/service';
import { REWARDS, rounds } from '@/lib/streak';
import { Sheet } from './ui';

export const earned = (best: number) => REWARDS.filter((r) => best >= r.at).map((r) => r.id);

function standing(v: PlantView): string {
  const s = v.streak;
  const by = s.daysLeft === 0 ? 'today' : s.daysLeft === 1 ? 'by tomorrow' : `in the next ${s.daysLeft + 1} days`;
  if (s.safe) return 'You have talked in this round, so it’s safe.';
  if (s.held) return 'You tried, and trying counts. The streak is safe, and a talk makes it longer.';
  if (!s.count) return s.best ? `Your best was ${rounds(s.best, v.rhythm)}. Talk ${by} to start a new one.` : `Talk ${by} to start one.`;
  return `Talk ${by} to keep it going.`;
}

export function StreakSheet({ v, onClose }: { v: PlantView; onClose: () => void }) {
  const { count, best } = v.streak;
  const next = REWARDS.find((r) => best < r.at);
  const from = [...REWARDS].reverse().find((r) => best >= r.at)?.at ?? 0;
  return (
    <Sheet title={count ? `${rounds(count, v.rhythm)} in a row` : 'Your streak'} onClose={onClose}>
      <p>{standing(v)}</p>
      {next && (
        <div>
          <p><strong>Next: {next.name.toLowerCase()}</strong>, at {rounds(next.at, v.rhythm)}</p>
          <progress max={next.at - from} value={Math.max(0, count - from)} aria-label={`${count} of ${next.at}`} />
        </div>
      )}
      <ul className="rewards">
        {REWARDS.map((r) => {
          const got = best >= r.at;
          return (
            <li key={r.id} data-got={got}>
              <RewardIcon id={r.id} />
              <span><strong>{r.name}</strong><br /><span className="soft">{got ? r.about : `At ${rounds(r.at, v.rhythm)} in a row`}</span></span>
            </li>
          );
        })}
      </ul>
      <p className="soft">Rewards and flowers stay for good, even when a streak ends. They can’t be bought.</p>
    </Sheet>
  );
}

export function RewardIcon({ id }: { id: (typeof REWARDS)[number]['id'] }) {
  const flame = (x: number, y: number, s = 1) => <path d={`M${x} ${y}c${5 * s} ${-5 * s} ${4 * s} ${-9 * s} 0 ${-15 * s}c${-4 * s} ${6 * s} ${-5 * s} ${10 * s} 0 ${15 * s}z`} fill="#ffb21f" />;
  const bowl = (x: number, y: number, s = 1) => <path d={`M${x - 14 * s} ${y}h${28 * s}q${-3 * s} ${11 * s} ${-14 * s} ${11 * s}t${-14 * s} ${-11 * s}z`} fill="#b8492a" />;
  return (
    <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
      {id === 'lamp' && <>{flame(24, 26, 1.2)}{bowl(24, 27, 1.2)}</>}
      {id === 'lamps' && [10, 24, 38].map((x) => <g key={x}>{flame(x, 28, 0.7)}{bowl(x, 28, 0.5)}</g>)}
      {id === 'butterfly' && <><path d="M24 22C16 6 3 8 6 19c1 5 8 6 12 5C10 26 10 38 16 38c5 0 8-9 8-14 0 5 3 14 8 14 6 0 6-12-2-14 4 1 11 0 12-5C45 8 32 6 24 22Z" fill="#f28c13" /><path d="M24 15v20" stroke="#3d120b" strokeWidth="3" strokeLinecap="round" /></>}
      {id === 'garland' && Array.from({ length: 9 }, (_, i) => { const t = i / 8; return <circle key={i} cx={5 + 38 * t} cy={14 + Math.sin(t * Math.PI) * 20} r="4.6" fill={i % 2 ? '#ff8a00' : '#ffc21f'} />; })}
      {id === 'brass' && <><path d="M10 22h28l-4 18H14z" fill="#f4ead7" stroke="#c9ad8c" /><rect x="7" y="13" width="34" height="9" rx="3" fill="#d29a2e" /><path d="M11 16h16" stroke="#ffe9a8" strokeWidth="2" strokeLinecap="round" /></>}
      {id === 'kolam' && <g fill="none" stroke="#d99a12" strokeWidth="2.6">{[0, 45, 90, 135].map((a) => <ellipse key={a} cx="24" cy="24" rx="19" ry="7" transform={`rotate(${a} 24 24)`} />)}<circle cx="24" cy="24" r="2" fill="#d99a12" /></g>}
    </svg>
  );
}
