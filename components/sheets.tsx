'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { hexOf } from '@/lib/colours';
import type { Kind } from '@/lib/plant';
import type { PlantView } from '@/lib/service';
import { api, dialable, phoneBook, useAction } from './client';
import { FlowerIcon, Recorder, Sheet } from './ui';

type Person = PlantView['people'][number];

function Who({ people, value, onChange, legend }: { people: Person[]; value: string; onChange: (id: string) => void; legend: string }) {
  if (people.length < 2) return null;
  return (
    <fieldset>
      <legend>{legend}</legend>
      {people.map((p) => (
        <label key={p.id} className="choice">
          <input type="radio" name="who" checked={value === p.id} onChange={() => onChange(p.id)} />
          <span className="knot" style={{ background: hexOf(p.colour) }} />
          {p.name}
        </label>
      ))}
    </fieldset>
  );
}

export function CallSheet({ people, onClose, onCalled }: { people: Person[]; onClose: () => void; onCalled: (id: string) => void }) {
  const [who, setWho] = useState(people[0]!.id);
  const [phone, setPhone] = useState(() => phoneBook.get(people[0]!.id));
  const person = people.find((p) => p.id === who)!;
  const number = dialable(phone);
  const go = () => {
    phoneBook.set(who, phone);
    // Opening the dialler is not a conversation, so the plant asks afterwards.
    setTimeout(() => onCalled(who), 300);
  };
  return (
    <Sheet title={people.length > 1 ? 'Call someone' : `Call ${person.name}`} onClose={onClose}>
      <Who people={people} value={who} onChange={(id) => { setWho(id); setPhone(phoneBook.get(id)); }} legend="Who?" />
      <label className="field">
        <span>{person.name}'s number</span>
        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" />
        <small className="soft">Kept on this phone only. Start with + for numbers outside India.</small>
      </label>
      {number ? (
        <div className="row">
          <a className="btn main" href={`https://wa.me/${number}`} target="_blank" rel="noreferrer" onClick={go}>Open WhatsApp</a>
          <a className="btn line" href={`tel:+${number}`} onClick={go}>Phone</a>
        </div>
      ) : (
        <p className="soft">Enter a number to open WhatsApp or your phone. You can also call them any way you like, then tap “We were in touch”.</p>
      )}
    </Sheet>
  );
}

const KINDS: { kind: Kind; title: string; gives: string }[] = [
  { kind: 'conversation', title: 'We talked', gives: 'Three leaves and a bud' },
  { kind: 'meeting', title: 'We met', gives: 'Three leaves and a special flower' },
  { kind: 'voice', title: 'I sent a voice note', gives: 'One leaf' },
  { kind: 'attempt', title: 'I tried, no answer', gives: 'Water, which keeps the plant fresh for seven days' },
];

export function LogSheet(props: { people: Person[]; busy: boolean; error: string; onClose: () => void; onLog: (k: Kind, id: string) => void }) {
  const [who, setWho] = useState(props.people[0]!.id);
  const [kind, setKind] = useState<Kind>('conversation');
  return (
    <Sheet title="We were in touch" onClose={props.onClose}>
      <form className="sheet" onSubmit={(e) => { e.preventDefault(); props.onLog(kind, who); }}>
        <Who people={props.people} value={who} onChange={setWho} legend="With whom?" />
        <fieldset>
          <legend>What happened today?</legend>
          {KINDS.map((k) => (
            <label key={k.kind} className="choice">
              <input type="radio" name="kind" checked={kind === k.kind} onChange={() => setKind(k.kind)} />
              <span>{k.title}<small>{k.gives}</small></span>
            </label>
          ))}
        </fieldset>
        {props.error && <p className="error" role="alert">{props.error}</p>}
        <button className="btn main" disabled={props.busy}>Tell the plant</button>
      </form>
    </Sheet>
  );
}

export function FlowersSheet({ v, onClose }: { v: PlantView; onClose: () => void }) {
  const name = (id: string) => v.people.find((p) => p.id === id)?.name ?? 'someone who was here';
  const colour = (id: string) => hexOf(v.people.find((p) => p.id === id)?.colour ?? '');
  const date = (d: string) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  return (
    <Sheet title="All your flowers" onClose={onClose}>
      {v.flowers.length ? (
        <>
          {!v.plant.flowersShown && <p>They are closed on the plant for now. None of them is ever lost.</p>}
          <ul className="garland">
            {[...v.flowers].reverse().map((f) => (
              <li key={f.id}>
                <FlowerIcon colours={f.colours.map(colour)} special={f.special} open={f.open} />
                <span>{name(f.by)} and {name(f.with)} {f.special ? 'met' : 'talked'}<br /><span className="soft">{date(f.day)}{f.open ? '' : ', still a bud'}</span></span>
              </li>
            ))}
          </ul>
        </>
      ) : <p>No flowers yet. Talk to someone here and tell the plant.</p>}
    </Sheet>
  );
}

export function PeopleSheet({ v, onClose, refresh }: { v: PlantView; onClose: () => void; refresh: () => Promise<void> }) {
  const router = useRouter();
  const act = useAction();
  const [inviting, setInviting] = useState<Person | null>(null);
  const [leaving, setLeaving] = useState(false);
  const here = v.people.filter((p) => p.status !== 'left');
  const room = here.length < (v.circle === 'pair' ? 2 : 8) && !v.sample;

  if (inviting) return <InviteSheet v={v} person={inviting} onClose={onClose} />;
  if (leaving)
    return (
      <Sheet title={`Leave ${v.name}?`} onClose={() => setLeaving(false)}>
        <p>The flowers you grew stay, without your name. Your notes are deleted. Nobody is told why, and you would need a new seed to come back.</p>
        {here.length === 1 || !here.some((p) => p.id !== v.me.id && p.status === 'active') ? <p><strong>Nobody else has joined, so the plant will be deleted.</strong></p> : null}
        {act.error && <p className="error" role="alert">{act.error}</p>}
        <div className="row">
          <button className="btn danger" disabled={act.busy} onClick={() => act.run(async () => { await api(`plants/${v.id}/leave`, {}); router.replace('/'); })}>Leave the plant</button>
          <button className="btn line" onClick={() => setLeaving(false)}>Stay</button>
        </div>
      </Sheet>
    );
  return (
    <Sheet title="People and settings" onClose={onClose}>
      <div>
        {here.map((p) => (
          <div className="person" key={p.id}>
            <span className="knot" style={{ background: hexOf(p.colour) }} />
            <div>{p.id === v.me.id && p.name !== 'You' ? `${p.name} (you)` : p.name}{p.status === 'invited' && <><br /><span className="soft">Has not joined yet</span></>}</div>
            {p.status === 'invited' && <button className="btn main small" onClick={() => setInviting(p)}>Send the seed</button>}
          </div>
        ))}
      </div>
      {room && (
        <form className="sheet" onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          void act.run(async () => { await api(`plants/${v.id}/people`, { name: new FormData(form).get('name') }); form.reset(); await refresh(); });
        }}>
          <label className="field"><span>Add someone</span><input type="text" name="name" required maxLength={30} /></label>
          <button className="btn line" disabled={act.busy}>Add to the plant</button>
        </form>
      )}
      <label className="choice">
        <input type="checkbox" checked={v.me.paused} disabled={act.busy}
          onChange={(e) => { const paused = e.target.checked; void act.run(async () => { await api(`plants/${v.id}/pause`, { paused }); await refresh(); }); }} />
        <span>Pause my branch<small>Stops the plant's prompts for you. Others are not told.</small></span>
      </label>
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <button className="link" onClick={() => setLeaving(true)}>Leave this plant</button>
    </Sheet>
  );
}

function InviteSheet({ v, person, onClose }: { v: PlantView; person: Person; onClose: () => void }) {
  const act = useAction();
  const [voice, setVoice] = useState<{ blob: Blob; url: string } | null>(null);
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const words = `I planted a seed for us. Open it and we can grow it together: ${link}`;
  const make = () =>
    act.run(async () => {
      const f = new FormData();
      if (voice) f.set('audio', voice.blob, 'voice');
      const { path } = await api<{ path: string }>(`plants/${v.id}/people/${person.id}/invite`, f);
      setLink(location.origin + path);
    });
  return (
    <Sheet title={`Send ${person.name} the seed`} onClose={onClose}>
      {!link ? (
        <>
          <p>You can add your voice, so {person.name} knows it is from you.</p>
          {voice ? (
            <>
              <audio controls src={voice.url} style={{ width: '100%' }} />
              <button className="link" onClick={() => setVoice(null)}>Record it again</button>
            </>
          ) : <Recorder label="Record a message" onDone={(blob) => setVoice({ blob, url: URL.createObjectURL(blob) })} />}
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy} onClick={make}>{voice ? 'Make the link' : 'Make the link without a message'}</button>
        </>
      ) : (
        <>
          <p>This link works once, for seven days. Making another cancels this one.</p>
          <label className="field"><span>Link for {person.name}</span><input type="text" readOnly value={link} onFocus={(e) => e.target.select()} data-testid="link" /></label>
          <div className="row">
            <a className="btn main" href={`https://wa.me/?text=${encodeURIComponent(words)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
            <button className="btn line" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => act.setError('Copying is blocked here. Select the link and copy it.'))}>{copied ? 'Copied' : 'Copy link'}</button>
          </div>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <p className="soft">When {person.name} accepts, you will be asked if it is really them.</p>
        </>
      )}
    </Sheet>
  );
}
