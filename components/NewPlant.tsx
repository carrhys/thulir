'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, useAction } from './client';
import { ColourPicker, Icon } from './ui';

export function NewPlant() {
  const router = useRouter();
  const act = useAction();
  const [colour, setColour] = useState('hibiscus');
  const [circle, setCircle] = useState<'pair' | 'family'>('pair');
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void act.run(async () => {
      const { id } = await api<{ id: string }>('plants', {
        name: f.get('name'), myName: f.get('myName'), theirName: f.get('theirName'),
        rhythm: f.get('rhythm'), circle, colour, demo: f.get('demo') === 'on',
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      router.replace(`/p/${id}`);
    });
  };
  return (
    <main className="floor" style={{ minHeight: '100dvh', paddingTop: 20 }}>
      <div className="stack">
        <Link className="link" href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="back" />Back</Link>
        <h1>Plant a seed</h1>
        <form className="paper" onSubmit={submit} style={{ gap: 20 }}>
          <fieldset>
            <legend>Who is it for?</legend>
            <label className="choice">
              <input type="radio" name="circle" checked={circle === 'pair'} onChange={() => setCircle('pair')} />
              <span>Two people<small>You and one person you miss</small></span>
            </label>
            <label className="choice">
              <input type="radio" name="circle" checked={circle === 'family'} onChange={() => setCircle('family')} />
              <span>A small family<small>Up to eight, sharing one plant</small></span>
            </label>
          </fieldset>
          <label className="field"><span>Your name</span><input type="text" name="myName" required maxLength={30} autoComplete="given-name" /></label>
          <label className="field">
            <span>{circle === 'pair' ? 'Who do you want to grow it with?' : 'Who do you want to invite first?'}</span>
            <input type="text" name="theirName" required maxLength={30} />
            <small className="soft">What you call them, such as Appa</small>
          </label>
          <label className="field"><span>Name your plant</span><input type="text" name="name" required maxLength={40} /></label>
          <ColourPicker value={colour} onChange={setColour} />
          <fieldset>
            <legend>How often do you hope to talk?</legend>
            {[['weekly', 'Every week'], ['fortnightly', 'Every two weeks'], ['monthly', 'Every month']].map(([v, t]) => (
              <label key={v} className="choice"><input type="radio" name="rhythm" value={v} defaultChecked={v === 'weekly'} />{t}</label>
            ))}
          </fieldset>
          <label className="choice toggle">
            <input type="checkbox" name="demo" />
            <span>Make this a demo plant<small>Lets you move its clock by hand to see it sleep, fade and recover. This can't be changed later.</small></span>
          </label>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>Plant the seed</button>
        </form>
      </div>
    </main>
  );
}
