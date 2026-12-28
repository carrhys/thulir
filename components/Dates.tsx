'use client';
import { useState } from 'react';
import type { DateKind } from '@/lib/dates';
import type { PlantView } from '@/lib/service';
import { api, useAction } from './client';
import { useWords } from './language';
import { localeOf, type Key } from '@/lib/words';
import { Sheet, SureButton } from './ui';

type Day = PlantView['dates'][number];
type T = ReturnType<typeof useWords>['t'];
const away = (t: T, n: number) => (n === 0 ? t('today') : n === 1 ? t('tomorrow') : t('in {n} days', { n }));
const turning = (t: T, d: Day) =>
  d.years === null || d.kind === 'other' ? '' : `, ${d.kind === 'birthday' ? t('turning {n}', { n: d.years }) : t(d.years === 1 ? '{n} year' : '{n} years', { n: d.years })}`;
/** The name arrives in English, such as "Appa’s birthday". */
const coming: Record<number, Key> = { 0: '{name} is today', 1: '{name} is tomorrow' };

export function SoonCard({ day, onCall, onSkip }: { day: Day; onCall?: () => void; onSkip: () => void }) {
  const { t, tr, date } = useWords();
  return (
    <div className="paper" data-testid="soon">
      <div className="with-face">
        <img src={`/faces/${day.inDays === 0 ? 'party' : 'cheerful'}.png`} width="64" height="64" alt="" />
        <div>
          <h2>{day.mine && day.inDays === 0 ? t('Happy birthday to you!') : t(coming[day.inDays] ?? '{name} is in {n} days', { name: tr(day.name), n: day.inDays })}</h2>
          <p>{date(day.on)}{turning(t, day)}</p>
        </div>
      </div>
      <div className="row">
        {!day.mine && day.inDays === 0 && onCall && <button className="btn main" onClick={onCall}>{t('Call now')}</button>}
        <button className="btn line small" onClick={onSkip}>{day.mine || day.inDays === 0 ? t('Close') : t('I’ll remember')}</button>
      </div>
    </div>
  );
}

export function DatesSheet({ v, onClose, refresh }: { v: PlantView; onClose: () => void; refresh: () => Promise<void> }) {
  const people = v.people.filter((p) => p.status !== 'left');
  const { t, tr, date, lang } = useWords();
  const [adding, setAdding] = useState(!v.dates.length);
  const [kind, setKind] = useState<DateKind>('birthday');
  const [who, setWho] = useState((people.find((p) => p.id !== v.me.id) ?? people[0]!).id);
  const months = Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(localeOf(lang), { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2024, m, 1)));
  const act = useAction();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const member = kind === 'birthday' && who !== 'else';
    void act.run(async () => {
      await api(`plants/${v.id}/dates`, {
        kind, month: Number(f.get('month')), day: Number(f.get('day')), year: f.get('year') || null,
        ...(member ? { memberId: who } : { who: f.get('who') }),
      });
      await refresh();
      setAdding(false);
    });
  };
  return (
    <Sheet title={t('Special days')} onClose={onClose}>
      {v.dates.length > 0 && (
        <ul className="garland">
          {v.dates.map((d) => (
            <li key={d.id}>
              <span className="grow"><strong>{tr(d.name)}</strong><br /><span className="soft">{date(d.on)}, {away(t, d.inDays)}{turning(t, d)}</span></span>
              <SureButton label={t('Remove')} name={t('Remove {name}', { name: tr(d.name) })} question={t('Remove {name} for everyone in this plant?', { name: tr(d.name) })} yes={t('Remove it')} busy={act.busy}
                onYes={() => act.run(async () => { await api(`plants/${v.id}/dates/${d.id}/delete`, {}); await refresh(); })} />
            </li>
          ))}
        </ul>
      )}
      {!adding ? <button className="btn main" onClick={() => setAdding(true)}>{t('Add a day')}</button> : (
        <form className="sheet" onSubmit={submit}>
          <fieldset>
            <legend>{t('What kind of day?')}</legend>
            {([['birthday', 'A birthday'], ['anniversary', 'An anniversary'], ['other', 'Something else']] as const).map(([k, label]) => (
              <label key={k} className="choice"><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />{t(label)}</label>
            ))}
          </fieldset>
          {kind === 'birthday' && (
            <label className="field"><span>{t('Whose?')}</span>
              <select aria-label={t('Whose?')} value={who} onChange={(e) => setWho(e.target.value)}>
                {people.map((p) => <option key={p.id} value={p.id}>{p.id === v.me.id ? t('Mine') : p.name}</option>)}
                <option value="else">{t('Someone else')}</option>
              </select>
            </label>
          )}
          {(kind !== 'birthday' || who === 'else') && (
            <label className="field">
              <span>{kind === 'other' ? t('What is the day?') : t('Whose?')}</span>
              <input type="text" name="who" required maxLength={40} />
              <small className="soft">{kind === 'other' ? t('Such as Pongal at home') : kind === 'anniversary' ? t('Such as Amma and Appa') : t('Such as Paati')}</small>
            </label>
          )}
          <div className="when">
            <label className="field"><span>{t('Day')}</span>
              <select name="day" aria-label={t('Day')} required defaultValue=""><option value="" disabled>{t('Day')}</option>{Array.from({ length: 31 }, (_, i) => <option key={i}>{i + 1}</option>)}</select>
            </label>
            <label className="field"><span>{t('Month')}</span>
              <select name="month" aria-label={t('Month')} required defaultValue=""><option value="" disabled>{t('Month')}</option>{months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
            </label>
            {kind !== 'other' && <label className="field"><span>{t('Year')}</span><input type="text" name="year" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder={t('Optional')} title={t('Four digits, or leave it empty')} /></label>}
          </div>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>{t('Save this day')}</button>
          <p className="soft">{t('Everyone in this plant can see it. Phones with reminders on hear a week before, the evening before and that morning.')}</p>
        </form>
      )}
    </Sheet>
  );
}
