'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { InviteView } from '@/lib/service';
import { api, useAction, useLive } from './client';
import { Guide } from './Guide';
import { HearPage } from './HearPage';
import { LanguagePicker } from './LanguagePicker';
import { useWords } from './language';
import { PlantStage } from './PlantStage';
import { Player } from './Player';
import { ColourPicker } from './ui';

export function Seed({ token }: { token: string }) {
  const { data: v, error, refresh } = useLive<InviteView>(`invites/${token}`);
  const router = useRouter();
  const act = useAction();
  const { t } = useWords();
  const [colour, setColour] = useState('');
  // The sprout stands clear of the words above it, which are longer in some languages.
  const head = useRef<HTMLDivElement>(null);
  const [heading, setHeading] = useState(190);
  useEffect(() => {
    const el = head.current!;
    const o = new ResizeObserver(() => setHeading(el.offsetTop + el.offsetHeight));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    if (v?.state === 'joined') router.replace(`/p/${v.plantId}`);
  }, [v, router]);

  useEffect(() => { document.title = t('A seed for you'); }, [t]);
  const [h, p] = !v ? [t('Opening your seed')]
    : v.state === 'open' ? [t('{name} sent you a seed', { name: v.from }), t('Accept it and you will grow one plant together, by staying in touch.')]
    : v.state === 'waiting' ? [t('Your seed is planted'), t('{name} will check it is really you. This page opens your plant as soon as they do.', { name: v.from })]
    : v.state === 'joined' ? [t('Opening your plant')]
    : v.state === 'own' ? [t('This seed is for someone else'), t('You are already part of this plant. Send the link to the person you want to invite.')]
    : v.state === 'used' ? [t('This seed is already planted'), t('Each link works once. If it was meant for you, ask for a new one.')]
    : v.state === 'expired' ? [t('This seed has dried out'), t('Links last seven days. Ask for a new one.')]
    : [t('This link no longer works'), t('Ask the person who sent it for a new one.')];

  return (
    <main className="house split">
      <section className="wall">
        <LanguagePicker />
        <div className="wall-head invited" ref={head}><div><h1>{h}</h1><p role="status">{p}</p></div></div>
        <PlantStage heading={heading} title={t('A pot with a small new sprout')} stage="fresh" flowersShown branches={[]} blooms={[]} mood={v?.state === 'waiting' ? 'hopeful' : 'cheerful'} />
      </section>
      <section className="floor">
        <div className="stack">
          {error && !v && <p className="error" role="alert">{error.message}</p>}
          {v?.state === 'open' && <HearPage page="invitation" />}
          {(v?.state === 'open' || v?.state === 'waiting') && <details className="how" open={v.state === 'waiting'}><summary>{t('How to use Thulir')}</summary><Guide /></details>}
          {v?.state === 'open' && (
            <form
              className="paper"
              onSubmit={(e) => {
                e.preventDefault();
                void act.run(async () => {
                  await api(`invites/${token}/accept`, { name: name ?? v.to, colour: colour || v.colour });
                  await refresh();
                });
              }}
            >
              {v.hasVoice && (
                <div className="field">
                  <span>{t('A message from {name}', { name: v.from })}</span>
                  <Player src={`/api/invites/${token}/voice`} label={t('A message from {name}', { name: v.from })} />
                </div>
              )}
              <label className="field">
                <span>{t('What should the plant call you?')}</span>
                <input type="text" required maxLength={30} value={name ?? v.to} onChange={(e) => setName(e.target.value)} />
              </label>
              <ColourPicker value={colour || v.colour} onChange={setColour} taken={v.takenColours} />
              {act.error && <p className="error" role="alert">{act.error}</p>}
              <button className="btn main" disabled={act.busy}>{t('Accept the seed')}</button>
              <p className="soft">{t('Nothing to install. Your calls stay on the app you already use, and Thulir never listens to them.')}</p>
            </form>
          )}
          {v?.state === 'own' && <Link className="btn main" href={`/p/${v.plantId}`}>{t('Open your plant')}</Link>}
          {v && ['used', 'expired', 'gone'].includes(v.state) && <Link className="btn main" href="/">{t('Go to Thulir')}</Link>}
        </div>
      </section>
    </main>
  );
}
