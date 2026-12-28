'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, meant, skipped, useAction, useLive } from './client';
import { GROWN, STEPS } from './intro-steps';
import { AskWho, TryPlant } from './Intro';
import { useWords } from './language';
import { LanguagePicker } from './LanguagePicker';
import { EnterCodeSheet, ShowCodeSheet } from './LinkDevice';
import { PlantStage } from './PlantStage';
import type { Splash } from './plant3d/scene';

/** What the plant does on the way into each step. */
const MOVES: (Splash | null)[] = [null, 'bud', 'flower', null, 'leaf'];

export function Home() {
  const { data: plants, error, refresh } = useLive<{ id: string; name: string; sample: boolean }[]>('plants', 15_000);
  const router = useRouter();
  const act = useAction();
  const { t } = useWords();
  /** Whether the introduction is showing. Until someone decides, it shows to people who have no plant and have not seen it. */
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [who, setWho] = useState('');
  /** -1 is the question of who to call. */
  const [step, setStep] = useState(-1);
  const [splash, setSplash] = useState<{ kind: Splash; n: number } | null>(null);
  const intro = wanted ?? (!!plants && !plants.length && !skipped.has('intro'));

  /** Opening the same plants on two devices: showing a code here, or typing one. */
  const [linking, setLinking] = useState<'show' | 'enter' | null>(null);

  // The plant stands clear of the words above it, which are longer in some languages.
  const head = useRef<HTMLDivElement>(null);
  const [heading, setHeading] = useState(150);
  useEffect(() => {
    const el = head.current!;
    const o = new ResizeObserver(() => setHeading(el.offsetTop + el.offsetHeight));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const go = (to: number) => {
    const move = to > step ? MOVES[to] : null;
    if (move) setSplash((s) => ({ kind: move, n: (s?.n ?? 0) + 1 }));
    setStep(to);
    scrollTo({ top: 0 });
  };
  const leave = () => { skipped.add('intro'); setWanted(false); setStep(-1); };
  const sample = () =>
    act.run(async () => {
      const { id } = await api<{ id: string }>('sample-family', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      router.push(`/p/${id}`);
    });

  const trying = intro && step >= 0;
  const picture = trying ? STEPS[step]! : GROWN;
  return (
    <main className="house split at-home" data-stage={picture.stage}>
      <section className="wall">
        <LanguagePicker />
        <div className="wall-head welcome" ref={head}>
          <div>
            <h1 className="mark"><Name /></h1>
            {!trying && <p>{t(intro ? 'One plant for two people. It grows each time you talk.' : 'Make time for your people. Watch your shared plant bloom.')}</p>}
          </div>
        </div>
        <PlantStage heading={heading} splash={splash} {...picture}
          title={t(trying ? 'A plant to try, in a pot with a face' : 'A potted plant with two branches, each tied with its owner’s thread, and flowers in both colours')} />
      </section>
      <section className="floor">
        <div className="stack">
          {error && !plants && <p className="error" role="alert">{error.message}</p>}
          {trying ? (
            <TryPlant name={who} step={step} go={go} onPlant={() => { meant.set(who); skipped.add('intro'); }} />
          ) : intro ? (
            <AskWho onPick={(name) => { setWho(name); go(0); }}>
              <div className="ends">
                <button className="link" onClick={sample} disabled={act.busy}>{t('See a sample family')}</button>
                <button className="link" onClick={leave}>{t('Skip')}</button>
              </div>
              <button className="link" onClick={() => setLinking('enter')}>{t('Bring my plants here')}</button>
            </AskWho>
          ) : (
            <>
              {!!plants?.length && (
                <>
                  <h2>{t('Your plants')}</h2>
                  <ul className="plants">
                    {plants.map((p) => (
                      <li key={p.id}>
                        <Link href={`/p/${p.id}`}>
                          {p.name}
                          {p.sample && <span className="sample">{t('Sample')}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {plants && !plants.length && (
                <p>{t('Plant a seed with someone you miss. Each time you talk, on any app, tell the plant and it grows.')}</p>
              )}
              <Link className="btn main" href="/new" onClick={() => meant.set('')}>{t('Plant a seed')}</Link>
              <button className="btn line" onClick={sample} disabled={act.busy}>{t('See a sample family')}</button>
              <button className="link" onClick={() => { setStep(-1); setWanted(true); scrollTo({ top: 0 }); }}>{t('Show me how it works')}</button>
              <div className="ends">
                {!!plants?.length && <button className="link" onClick={() => setLinking('show')}>{t('Open on another device')}</button>}
                <button className="link" onClick={() => setLinking('enter')}>{t('Bring my plants here')}</button>
              </div>
              <p className="quiet">{t('Thulir never listens to your calls.')}</p>
            </>
          )}
          {act.error && <p className="error" role="alert">{act.error}</p>}
        </div>
      </section>
      {linking === 'show' && <ShowCodeSheet onClose={() => setLinking(null)} />}
      {linking === 'enter' && <EnterCodeSheet onClose={() => setLinking(null)} onDone={async () => { skipped.add('intro'); setWanted(false); await refresh(); }} />}
    </main>
  );
}

/** The app's name: in Tamil, and then as the reader would write it. */
function Name() {
  const { lang, t } = useWords();
  return <><span lang="ta">துளிர்</span>{lang !== 'ta' && ` ${t('Thulir')}`}</>;
}
