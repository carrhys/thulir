'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, meant, useAction } from './client';
import { useWords } from './language';
import { ColourPicker, Icon } from './ui';

export function NewPlant() {
  const router = useRouter();
  const act = useAction();
  const { t } = useWords();
  const [colour, setColour] = useState('hibiscus');
  const [circle, setCircle] = useState<'pair' | 'family'>('pair');
  const [me, setMe] = useState('');
  const [them, setThem] = useState('');
  /** Named after both people until someone types something else. */
  const [title, setTitle] = useState<string | null>(null);
  // Only this phone knows who they had in mind, so it is filled in after the page wakes.
  useEffect(() => setThem(meant.get()), []);
  const suggested = me.trim() && them.trim() ? t('{me} and {them}', { me: me.trim(), them: them.trim() }).slice(0, 40).trim() : '';
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void act.run(async () => {
      const { id } = await api<{ id: string }>('plants', {
        name: title?.trim() || suggested, myName: me, theirName: them,
        rhythm: f.get('rhythm'), circle, colour, demo: f.get('demo') === 'on',
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      meant.set('');
      router.replace(`/p/${id}`);
    });
  };
  return (
    <main className="floor" style={{ minHeight: '100dvh', paddingTop: 20 }}>
      <div className="stack">
        <Link className="link back" href="/"><Icon name="back" />{t('Back')}</Link>
        <h1>{t('Plant a seed')}</h1>
        <form className="paper" onSubmit={submit} style={{ gap: 20 }}>
          <fieldset>
            <legend>{t('Who is it for?')}</legend>
            <label className="choice">
              <input type="radio" name="circle" checked={circle === 'pair'} onChange={() => setCircle('pair')} />
              <span>{t('Two people')}<small>{t('You and one person you miss')}</small></span>
            </label>
            <label className="choice">
              <input type="radio" name="circle" checked={circle === 'family'} onChange={() => setCircle('family')} />
              <span>{t('A small family')}<small>{t('Up to eight, sharing one plant')}</small></span>
            </label>
          </fieldset>
          <label className="field">
            <span>{t(circle === 'pair' ? 'Who do you want to grow it with?' : 'Who do you want to invite first?')}</span>
            <input type="text" name="theirName" required maxLength={30} value={them} onChange={(e) => setThem(e.target.value)} />
            <small className="soft">{t('What you call them, such as Appa')}</small>
          </label>
          <label className="field">
            <span>{t('Your name')}</span>
            <input type="text" name="myName" required maxLength={30} autoComplete="given-name" value={me} onChange={(e) => setMe(e.target.value)} />
          </label>
          <ColourPicker value={colour} onChange={setColour} />
          <details>
            <summary>{t('More choices')}<small className="soft">{t('Plant name, how often you talk')}</small></summary>
            <div className="sheet">
              <label className="field">
                <span>{t('Name your plant')}</span>
                <input type="text" name="name" maxLength={40} value={title ?? suggested} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <fieldset>
                <legend>{t('How often do you hope to talk?')}</legend>
                {([['weekly', 'Every week'], ['fortnightly', 'Every two weeks'], ['monthly', 'Every month']] as const).map(([v, words]) => (
                  <label key={v} className="choice"><input type="radio" name="rhythm" value={v} defaultChecked={v === 'weekly'} />{t(words)}</label>
                ))}
              </fieldset>
              <label className="choice toggle">
                <input type="checkbox" name="demo" />
                <span>{t('Make this a demo plant')}<small>{t('Lets you move its clock by hand to see it sleep, fade and recover. This can’t be changed later.')}</small></span>
              </label>
            </div>
          </details>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>{t('Plant the seed')}</button>
        </form>
      </div>
    </main>
  );
}
