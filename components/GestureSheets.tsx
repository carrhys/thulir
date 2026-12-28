'use client';
import { useEffect, useState } from 'react';
import { hexOf } from '@/lib/colours';
import type { Gesture } from '@/lib/gestures';
import type { PlantView } from '@/lib/service';
import type { Key } from '@/lib/words';
import { api, useAction } from './client';
import { useWords } from './language';
import { Icon, Sheet } from './ui';

type Person = PlantView['people'][number];

export const GIFTS: Record<Gesture, { name: Key; left: Key }> = {
  thanks: { name: 'Thank you', left: '{name} lit a lamp to say thank you' },
  sorry: { name: 'Sorry', left: '{name} left a closed bud to say sorry' },
  coffee: { name: 'Filter coffee', left: '{name} left you a filter coffee' },
  jasmine: { name: 'Jasmine', left: '{name} left you a string of jasmine' },
  mango: { name: 'A mango', left: '{name} left you a mango' },
  laddu: { name: 'Laddus', left: '{name} left you laddus' },
};
const KINDS = Object.keys(GIFTS) as Gesture[];

export function GiftIcon({ kind, size = 56 }: { kind: Gesture; size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      {kind === 'thanks' && <><path d="M24 27c7-7 5-13 0-21-6 8-7 14 0 21z" fill="#ffb21f" /><path d="M7 28h34q-4 13-17 13T7 28z" fill="#b8492a" /></>}
      {kind === 'sorry' && <><path d="M24 44V26" stroke="#3f7a30" strokeWidth="3" strokeLinecap="round" /><path d="M24 5c7 6 9 13 6 21H18c-3-8-1-15 6-21z" fill="#e87ba3" /><path d="M15 21c2 7 5 9 9 9s7-2 9-9c-3 3-6 3-9 0-3 3-6 3-9 0z" fill="#4f8a3a" /><circle cx="31" cy="15" r="3.4" fill="#a9dcf7" stroke="#4d95bd" /></>}
      {kind === 'coffee' && <><path d="M8 34h32q-2 9-16 9T8 34z" fill="#c98f2c" /><path d="M15 15h18l-2 22H17z" fill="#e6b04a" /><path d="M13 13h22v4H13z" fill="#c98f2c" /><path d="M20 9c-3-3 3-4 0-7M28 9c-3-3 3-4 0-7" fill="none" stroke="#a58a78" strokeWidth="2" strokeLinecap="round" /></>}
      {kind === 'jasmine' && <><ellipse cx="24" cy="30" rx="21" ry="12" fill="#4f9a3c" />{Array.from({ length: 14 }, (_, i) => <ellipse key={i} cx={24 + Math.cos(i * 0.449) * 12} cy={26 + Math.sin(i * 0.449) * 7} rx="3.6" ry="4.4" fill="#fffaf0" stroke="#d8c9ae" strokeWidth=".8" />)}</>}
      {kind === 'mango' && <><path d="M26 9C13 9 5 20 8 31c3 9 15 11 23 5 7-5 12-13 9-20-2-5-8-7-14-7z" fill="#f8b62c" /><path d="M26 9c8 0 13 3 14 9 0 5-4 9-8 9-5 0-9-7-6-18z" fill="#e2612c" opacity=".7" /><path d="M27 10c1-4 4-6 8-6" fill="none" stroke="#6d5a34" strokeWidth="3" strokeLinecap="round" /></>}
      {kind === 'laddu' && <><ellipse cx="24" cy="38" rx="21" ry="7" fill="#4f9a3c" /><circle cx="15" cy="30" r="9.5" fill="#f2a024" /><circle cx="33" cy="30" r="9.5" fill="#f2a024" /><circle cx="24" cy="17" r="9.5" fill="#f7b23e" /></>}
    </svg>
  );
}

export function GiveSheet({ v, people, to, onClose, onSent, refresh }: {
  v: PlantView; people: Person[]; to?: string | null; onClose: () => void; onSent: (message: string, voiceTo: string | null) => void; refresh: () => Promise<void>;
}) {
  const act = useAction();
  const here = people.filter((p) => p.status === 'active');
  const { t } = useWords();
  const [who, setWho] = useState(here.find((p) => p.id === to)?.id ?? here[0]?.id ?? '');
  const [kind, setKind] = useState<Gesture>('thanks');
  const [words, setWords] = useState('');
  const person = here.find((p) => p.id === who);
  if (!person)
    return <Sheet title={t('Leave something')} onClose={onClose}><p>{t('Nobody else has joined yet. Send the seed first, and then you can leave them something.')}</p></Sheet>;
  const send = (thenVoice: boolean) =>
    act.run(async () => {
      await api(`plants/${v.id}/gestures`, { kind, toId: who, words });
      await refresh();
      onSent(t('{name} will find it beside the plant.', { name: person.name! }), thenVoice ? who : null);
    });
  return (
    <Sheet title={here.length > 1 ? t('Leave something') : t('Leave {name} something', { name: person.name! })} onClose={onClose} unsent={!!words.trim()}>
      {here.length > 1 && (
        <fieldset>
          <legend>{t('Who is it for?')}</legend>
          {here.map((p) => (
            <label key={p.id} className="choice"><input type="radio" name="who" checked={who === p.id} onChange={() => setWho(p.id)} /><span className="knot" style={{ background: hexOf(p.colour) }} />{p.name}</label>
          ))}
        </fieldset>
      )}
      <fieldset>
        <legend>{t('What would you like to leave?')}</legend>
        <div className="gifts">
          {KINDS.map((k) => (
            <label key={k} className="gift"><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><GiftIcon kind={k} />{t(GIFTS[k].name)}</label>
          ))}
        </div>
      </fieldset>
      <label className="field"><span>{t('A few words, if you like')}</span><input type="text" maxLength={140} value={words} onChange={(e) => setWords(e.target.value)} /></label>
      <p className="soft">{t('Only {name} sees it. You are not told when it is opened, and it earns no leaves.', { name: person.name! })}</p>
      {v.sample && <p className="sample">{t('{name} is part of the sample family, so nobody would see it. Plant your own seed to send one.', { name: person.name! })}</p>}
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <div className="row">
        <button className="btn main" disabled={act.busy || v.sample} onClick={() => send(false)}>{t('Leave it for {name}', { name: person.name! })}</button>
        <button className="btn line" disabled={act.busy || v.sample} onClick={() => send(true)}><Icon name="mic" />{t('Add my voice too')}</button>
      </div>
    </Sheet>
  );
}

export function GiftCard({ v, gift, onCall, refresh }: { v: PlantView; gift: PlantView['gestures'][number]; onCall: (id: string) => void; refresh: () => Promise<void> }) {
  const act = useAction();
  const from = v.people.find((p) => p.id === gift.from);
  const { t, tr } = useWords();
  const name = from?.name ?? t('Someone who was here');
  // Being on screen is being seen: from now it stays for a day.
  useEffect(() => { if (!gift.seen) void api(`plants/${v.id}/gestures/${gift.id}/seen`, {}).catch(() => {}); }, [gift.id]);
  return (
    <div className="paper" data-testid="gift">
      <div className="with-face">
        <GiftIcon kind={gift.kind} />
        <div>
          <h2>{t(GIFTS[gift.kind].left, { name })}</h2>
          {gift.words && <p>“{v.sample ? tr(gift.words) : gift.words}”</p>}
          <p className="soft">{t('Only you can see this.')}</p>
        </div>
      </div>
      <div className="row">
        {from?.status === 'active' && <button className="btn line small" onClick={() => onCall(gift.from)}>{t('Call {name}', { name })}</button>}
        <button className="btn line small" disabled={act.busy} onClick={() => act.run(async () => { await api(`plants/${v.id}/gestures/${gift.id}/away`, {}); await refresh(); })}>{t('Put it away')}</button>
      </div>
      {act.error && <p className="error" role="alert">{act.error}</p>}
    </div>
  );
}
