'use client';
import { useState } from 'react';
import type { DateKind } from '@/lib/dates';
import type { PlantView } from '@/lib/service';
import { api, useAction } from './client';
import { Sheet, SureButton } from './ui';

type Day = PlantView['dates'][number];
const MONTHS = Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2024, m, 1)));
const written = (on: string) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${on}T00:00:00Z`));
const away = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
const turning = (d: Day) => (d.years === null ? '' : d.kind === 'birthday' ? `, turning ${d.years}` : d.kind === 'anniversary' ? `, ${d.years} ${d.years === 1 ? 'year' : 'years'}` : '');

export function SoonCard({ day, onCall, onSkip }: { day: Day; onCall?: () => void; onSkip: () => void }) {
  return (
    <div className="paper" data-testid="soon">
      <div className="with-face">
        <img src={`/faces/${day.inDays === 0 ? 'party' : 'cheerful'}.png`} width="64" height="64" alt="" />
        <div>
          <h2>{day.mine && day.inDays === 0 ? 'Happy birthday to you!' : `${day.name} is ${away(day.inDays)}`}</h2>
          <p>{written(day.on)}{turning(day)}</p>
        </div>
      </div>
      <div className="row">
        {!day.mine && day.inDays === 0 && onCall && <button className="btn main" onClick={onCall}>Call now</button>}
        <button className="btn line small" onClick={onSkip}>{day.mine || day.inDays === 0 ? 'Close' : 'I’ll remember'}</button>
      </div>
    </div>
  );
}

export function DatesSheet({ v, onClose, refresh }: { v: PlantView; onClose: () => void; refresh: () => Promise<void> }) {
  const people = v.people.filter((p) => p.status !== 'left');
  const [adding, setAdding] = useState(!v.dates.length);
  const [kind, setKind] = useState<DateKind>('birthday');
  const [who, setWho] = useState((people.find((p) => p.id !== v.me.id) ?? people[0]!).id);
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
    <Sheet title="Special days" onClose={onClose}>
      {v.dates.length > 0 && (
        <ul className="garland">
          {v.dates.map((d) => (
            <li key={d.id}>
              <span className="grow"><strong>{d.name}</strong><br /><span className="soft">{written(d.on)}, {away(d.inDays)}{turning(d)}</span></span>
              <SureButton label="Remove" name={`Remove ${d.name}`} question={`Remove ${d.name} for everyone in this plant?`} yes="Remove it" busy={act.busy}
                onYes={() => act.run(async () => { await api(`plants/${v.id}/dates/${d.id}/delete`, {}); await refresh(); })} />
            </li>
          ))}
        </ul>
      )}
      {!adding ? <button className="btn main" onClick={() => setAdding(true)}>Add a day</button> : (
        <form className="sheet" onSubmit={submit}>
          <fieldset>
            <legend>What kind of day?</legend>
            {([['birthday', 'A birthday'], ['anniversary', 'An anniversary'], ['other', 'Something else']] as const).map(([k, t]) => (
              <label key={k} className="choice"><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />{t}</label>
            ))}
          </fieldset>
          {kind === 'birthday' && (
            <label className="field"><span>Whose?</span>
              <select aria-label="Whose?" value={who} onChange={(e) => setWho(e.target.value)}>
                {people.map((p) => <option key={p.id} value={p.id}>{p.id === v.me.id ? 'Mine' : p.name}</option>)}
                <option value="else">Someone else</option>
              </select>
            </label>
          )}
          {(kind !== 'birthday' || who === 'else') && (
            <label className="field">
              <span>{kind === 'other' ? 'What is the day?' : 'Whose?'}</span>
              <input type="text" name="who" required maxLength={40} />
              <small className="soft">{kind === 'other' ? 'Such as Pongal at home' : kind === 'anniversary' ? 'Such as Amma and Appa' : 'Such as Paati'}</small>
            </label>
          )}
          <div className="when">
            <label className="field"><span>Day</span>
              <select name="day" aria-label="Day" required defaultValue=""><option value="" disabled>Day</option>{Array.from({ length: 31 }, (_, i) => <option key={i}>{i + 1}</option>)}</select>
            </label>
            <label className="field"><span>Month</span>
              <select name="month" aria-label="Month" required defaultValue=""><option value="" disabled>Month</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
            </label>
            {kind !== 'other' && <label className="field"><span>Year</span><input type="text" name="year" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="Optional" title="Four digits, or leave it empty" /></label>}
          </div>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>Save this day</button>
          <p className="soft">Everyone in this plant can see it. Phones with reminders on hear a week before, the evening before and that morning.</p>
        </form>
      )}
    </Sheet>
  );
}
