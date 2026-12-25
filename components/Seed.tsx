'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { InviteView } from '@/lib/service';
import { api, useAction, useLive } from './client';
import { PlantArt } from './PlantArt';
import { ColourPicker, Kolam } from './ui';

export function Seed({ token }: { token: string }) {
  const { data: v, error, refresh } = useLive<InviteView>(`invites/${token}`);
  const router = useRouter();
  const act = useAction();
  const [colour, setColour] = useState('');
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    if (v?.state === 'joined') router.replace(`/p/${v.plantId}`);
  }, [v, router]);

  const words = !v
    ? { h: 'Opening your seed', p: '' }
    : v.state === 'open'
      ? { h: `${v.from} sent you a seed`, p: 'Accept it and you will grow one plant together, by staying in touch.' }
      : v.state === 'waiting'
        ? { h: 'Your seed is planted', p: `${v.from} will check it is really you. This page opens your plant as soon as they do.` }
        : v.state === 'joined'
          ? { h: 'Opening your plant', p: '' }
          : v.state === 'own'
            ? { h: 'This seed is for someone else', p: 'You are already part of this plant. Send the link to the person you want to invite.' }
            : v.state === 'used'
              ? { h: 'This seed is already planted', p: 'Each link works once. If it was meant for you, ask for a new one.' }
              : v.state === 'expired'
                ? { h: 'This seed has dried out', p: 'Links last seven days. Ask for a new one.' }
                : { h: 'This link no longer works', p: 'Ask the person who sent it for a new one.' };

  return (
    <main className="house split">
      <section className="wall">
        <div className="wall-head"><div><h1>{words.h}</h1><p role="status">{words.p}</p></div></div>
        <div className="stage">
          <PlantArt title="A pot with a small new sprout" droop={0} dryness={0} bloom={0} branches={[]} blooms={[]} mood={v?.state === 'waiting' ? 'hopeful' : 'cheerful'} />
        </div>
        <div className="skirting" />
      </section>
      <section className="floor">
        <Kolam />
        <div className="stack">
          {error && !v && <p className="error" role="alert">{error.message}</p>}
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
                  <span>A message from {v.from}</span>
                  <audio controls src={`/api/invites/${token}/voice`} style={{ width: '100%' }} />
                </div>
              )}
              <label className="field">
                <span>What should the plant call you?</span>
                <input type="text" required maxLength={30} value={name ?? v.to} onChange={(e) => setName(e.target.value)} />
              </label>
              <ColourPicker value={colour || v.colour} onChange={setColour} taken={v.takenColours} />
              {act.error && <p className="error" role="alert">{act.error}</p>}
              <button className="btn main" disabled={act.busy}>Accept the seed</button>
              <p className="soft">Nothing to install. Your calls stay on the app you already use, and Thulir never listens to them.</p>
            </form>
          )}
          {v?.state === 'own' && <Link className="btn main" href={`/p/${v.plantId}`}>Open your plant</Link>}
          {v && ['used', 'expired', 'gone'].includes(v.state) && <Link className="btn main" href="/">Go to Thulir</Link>}
        </div>
      </section>
    </main>
  );
}
