'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PEOPLE } from '@/lib/words/onboarding';
import { STEPS } from './intro-steps';
import { useWords } from './language';
import { Icon } from './ui';

/** The first question. The answer makes everything after it about a real person. */
export function AskWho({ onPick, children }: { onPick: (name: string) => void; children: ReactNode }) {
  const { lang, t } = useWords();
  const [other, setOther] = useState<string | null>(null);
  return (
    <>
      <h2>{t('Who have you been meaning to call?')}</h2>
      <div className="who">
        {PEOPLE[lang].map((name) => <button key={name} type="button" onClick={() => onPick(name)}>{name}</button>)}
      </div>
      {other === null ? (
        <button className="btn line" onClick={() => setOther('')}>{t('Someone else')}</button>
      ) : (
        <form className="other" onSubmit={(e) => { e.preventDefault(); if (other.trim()) onPick(other.trim()); }}>
          <input type="text" aria-label={t('Someone else')} placeholder={t('Someone else')} maxLength={30} required autoFocus value={other} onChange={(e) => setOther(e.target.value)} />
          <button className="btn main">{t('Next')}</button>
        </form>
      )}
      {children}
    </>
  );
}

/** Growing a pretend plant with that person, one tap at a time. */
export function TryPlant({ name, step, go, onPlant }: { name: string; step: number; go: (step: number) => void; onPlant: () => void }) {
  const { t } = useWords();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), [step]);
  const [title, words, action] = ([
    [t('This is how you and {name} would start', { name }), t('Call {name} on whatever app you already use. Afterwards, tell the plant. Try it now.', { name }), t('We talked')],
    [t('Three new leaves and a bud'), t('Thulir asks {name} too. A yes from both of you opens the flower.', { name }), t('{name} says yes', { name })],
    [t('One flower, in both your colours'), t('Some weeks get busy, and that is all right. See what the plant does.'), t('Let three quiet weeks pass')],
    [t('It falls asleep. It never dies.'), t('No flower is ever lost. One conversation wakes it, and the next one opens the flowers again.'), t('Wake it up')],
    [t('Now plant the real one'), t('You send {name} a link. There is nothing to install, and Thulir never listens to your calls.', { name }), null],
  ] as const)[step]!;
  return (
    <>
      <div className="vine" role="img" aria-label={t('Step {n} of {all}', { n: step + 1, all: STEPS.length })}>
        {STEPS.map((_, i) => <svg key={i} data-on={i <= step} viewBox="0 0 34 22" aria-hidden="true"><path d="M2 14C9 -2 23 -1 32 6C25 20 11 22 2 14Z" /></svg>)}
      </div>
      <div className="try" key={step}>
        <h2 ref={heading} tabIndex={-1}>{title}</h2>
        <p>{words}</p>
      </div>
      {action
        ? <button className="btn main" onClick={() => go(step + 1)}>{action}</button>
        : <Link className="btn main" href="/new" onClick={onPlant}>{t('Plant a seed with {name}', { name })}</Link>}
      <button className="link back" onClick={() => go(step - 1)}><Icon name="back" />{t('Back')}</button>
    </>
  );
}
