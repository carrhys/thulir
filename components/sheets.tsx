'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { hexOf } from '@/lib/colours';
import type { Kind } from '@/lib/plant';
import type { PlantView } from '@/lib/service';
import { api, contacts, dialable, emailAddress, phoneContacts, telegramName, useAction, webLink, whatsappName, type Ways } from './client';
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

const FIELDS: { key: keyof Ways; label: string; hint?: string; type: string; wrong: string; ok: (s: string) => unknown }[] = [
  { key: 'phone', label: 'Phone number', hint: 'Used for WhatsApp, calls and texts. Start with + for numbers outside India.', type: 'tel', wrong: 'Enter the full number, with the area or country code.', ok: dialable },
  { key: 'whatsapp', label: 'WhatsApp username', hint: 'Only if you do not have the number. WhatsApp has not opened usernames everywhere yet.', type: 'text', wrong: 'Use 3 to 35 letters, numbers, dots or underscores.', ok: whatsappName },
  { key: 'telegram', label: 'Telegram username', type: 'text', wrong: 'Use the name after t.me/, such as appa_home.', ok: telegramName },
  { key: 'email', label: 'Email', type: 'email', wrong: 'Enter a full email address.', ok: emailAddress },
  { key: 'link', label: 'Another link', hint: 'Such as their Instagram page or your Google Meet room.', type: 'url', wrong: 'Enter a web address that starts with https.', ok: webLink },
];
const anyWay = (w: Ways) => FIELDS.some((f) => f.ok(w[f.key]));

function WaysForm({ person, saved, onSave, onCancel }: { person: Person; saved: Ways; onSave: (w: Ways) => void; onCancel?: () => void }) {
  const [w, setW] = useState(saved);
  const [numbers, setNumbers] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const act = useAction();
  const picker = phoneContacts();
  const pick = () =>
    act.run(async () => {
      let got;
      try {
        [got] = await picker!.select(['tel', 'email'], { multiple: false });
      } catch {
        throw new Error('Your contacts could not be opened. Type the number instead.');
      }
      if (!got) return; // Closed without choosing.
      const tel = [...new Map((got.tel ?? []).map((t) => [dialable(t) ?? t, t])).values()];
      if (!tel.length && !got.email?.length) throw new Error('That contact has no number or email.');
      setNumbers(tel.length > 1 ? tel : []);
      setW((old) => ({ ...old, phone: tel[0] ?? old.phone, email: got.email?.[0] ?? old.email }));
    });
  const wrong = (f: (typeof FIELDS)[number]) => checked && w[f.key].trim() !== '' && !f.ok(w[f.key]);
  const field = (f: (typeof FIELDS)[number]) => (
    <label className="field" key={f.key}>
      <span>{f.label}</span>
      <input type={f.type} value={w[f.key]} onChange={(e) => setW({ ...w, [f.key]: e.target.value })} autoComplete="off" autoCapitalize="none" spellCheck={false}
        aria-invalid={wrong(f)} />
      {wrong(f) ? <small className="error" role="alert">{f.wrong}</small> : f.hint && <small className="soft">{f.hint}</small>}
    </label>
  );
  const [phone, ...rest] = FIELDS;
  return (
    <form className="sheet" noValidate onSubmit={(e) => {
      e.preventDefault();
      setChecked(true);
      act.setError('');
      if (FIELDS.some((f) => w[f.key].trim() && !f.ok(w[f.key]))) return;
      if (!anyWay(w) && !anyWay(saved)) return act.setError(`Add at least one way to reach ${person.name}.`);
      onSave(w);
    }}>
      {picker && <button type="button" className="btn line" disabled={act.busy} onClick={pick}>Choose from phone contacts</button>}
      {field(phone!)}
      {numbers.length > 0 && (
        <fieldset>
          <legend>Which number?</legend>
          {numbers.map((n) => (
            <label key={n} className="choice"><input type="radio" name="number" checked={w.phone === n} onChange={() => setW({ ...w, phone: n })} />{n}</label>
          ))}
        </fieldset>
      )}
      <details open={rest.some((f) => saved[f.key]) || undefined}>
        <summary>Other ways, such as Telegram or email</summary>
        <div className="sheet">{rest.map(field)}</div>
      </details>
      <p className="soft">Kept on this phone only. {person.name} and Thulir's server never see it.</p>
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <div className="row">
        <button className="btn main">Save</button>
        {onCancel && <button type="button" className="btn line" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

export function CallSheet({ people, onClose, onCalled, onVoice }: {
  people: Person[];
  onClose: () => void;
  onCalled: (id: string) => void;
  onVoice: (id: string) => void;
}) {
  const [who, setWho] = useState(people[0]!.id);
  const [ways, setWays] = useState(() => contacts.get(people[0]!.id));
  const [editing, setEditing] = useState(!anyWay(ways));
  const [copied, setCopied] = useState('');
  const person = people.find((p) => p.id === who)!;
  const choose = (id: string) => {
    const w = contacts.get(id);
    setWho(id);
    setWays(w);
    setEditing(!anyWay(w));
    setCopied('');
  };
  // Opening an app is not a conversation, so the plant asks afterwards.
  const go = () => setTimeout(() => onCalled(who), 300);
  const number = dialable(ways.phone);
  const username = whatsappName(ways.whatsapp);
  const telegram = telegramName(ways.telegram);
  const email = emailAddress(ways.email);
  const link = webLink(ways.link);
  return (
    <Sheet title={people.length > 1 ? 'Call or message' : `Call or message ${person.name}`} onClose={onClose}>
      <Who people={people} value={who} onChange={choose} legend="Who?" />
      {editing ? (
        <WaysForm key={who} person={person} saved={ways} onCancel={anyWay(ways) ? () => setEditing(false) : undefined}
          onSave={(w) => { contacts.set(who, w); setWays(w); setEditing(!anyWay(w)); }} />
      ) : (
        <>
          <div className="ways">
            {number && <a className="btn main" href={`https://wa.me/${number}`} target="_blank" rel="noreferrer" onClick={go}>Open WhatsApp</a>}
            {number && <a className="btn line" href={`tel:+${number}`} onClick={go}>Phone</a>}
            {number && <a className="btn line" href={`sms:+${number}`} onClick={go}>Text message</a>}
            {telegram && <a className="btn line" href={`https://t.me/${telegram}`} target="_blank" rel="noreferrer" onClick={go}>Telegram</a>}
            {email && <a className="btn line" href={`mailto:${email}`} onClick={go}>Email</a>}
            {link && <a className="btn line" href={link.href} target="_blank" rel="noreferrer" onClick={go}>{link.hostname.replace(/^www\./, '')}</a>}
            {username && (
              <button className="btn line" onClick={() => void navigator.clipboard.writeText(username).then(
                () => setCopied('Copied. Open WhatsApp and paste it into the search.'), () => setCopied(`Search for ${username} in WhatsApp.`))}>
                Copy WhatsApp username
              </button>
            )}
          </div>
          {copied && <p className="sample" role="status">{copied}</p>}
          <button className="link" onClick={() => setEditing(true)}>Change how you reach {person.name}</button>
        </>
      )}
      {person.status === 'active' && <button className="btn line" onClick={() => onVoice(who)}>Send a voice note in Thulir</button>}
    </Sheet>
  );
}

export function VoiceSheet({ v, people, to, onClose, onSent, onInvite, refresh }: {
  v: PlantView;
  people: Person[];
  to: string | null;
  onClose: () => void;
  onSent: (r: { result: string }, name: string) => void;
  onInvite: () => void;
  refresh: () => Promise<void>;
}) {
  const [who, setWho] = useState(to ?? (people.find((p) => p.status === 'active') ?? people[0]!).id);
  const [voice, setVoice] = useState<{ blob: Blob; url: string } | null>(null);
  const act = useAction();
  const person = people.find((p) => p.id === who) ?? people[0]!;
  const send = () =>
    act.run(async () => {
      const f = new FormData();
      f.set('audio', voice!.blob, 'voice');
      const r = await api<{ result: string }>(`plants/${v.id}/people/${person.id}/voice`, f);
      await refresh();
      onSent(r, person.name!);
    });
  return (
    <Sheet title={people.length > 1 ? 'Send a voice note' : `Send ${person.name} a voice note`} onClose={onClose}>
      <Who people={people} value={who} onChange={setWho} legend="Who is it for?" />
      {person.status !== 'active' ? (
        <>
          <p>{person.name} has not joined yet. You can put your voice in the seed you send them.</p>
          <button className="btn main" onClick={onInvite}>Send the seed</button>
        </>
      ) : v.sample ? (
        <p className="sample">{person.name} is part of the sample family, so nobody would hear it. Plant your own seed to send one.</p>
      ) : (
        <>
          {voice ? (
            <>
              <audio controls src={voice.url} style={{ width: '100%' }} />
              <div className="row">
                <button className="btn main" disabled={act.busy} onClick={send}>{act.busy ? 'Sending' : `Send to ${person.name}`}</button>
                <button className="btn line" disabled={act.busy} onClick={() => setVoice(null)}>Record it again</button>
              </div>
            </>
          ) : <Recorder seconds={60} label="Record a voice note" onDone={(blob) => setVoice({ blob, url: URL.createObjectURL(blob) })} />}
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <p className="soft">{person.name} hears it the next time they open Thulir. Only the two of you can play it. It is deleted after 30 days, or when either of you deletes it. It does not go to Sarvam.</p>
        </>
      )}
      {v.voices.length > 0 && (
        <div>
          <h3>Voice notes</h3>
          {v.voices.map((x) => <VoiceNote key={x.id} v={v} note={x} refresh={refresh} />)}
        </div>
      )}
    </Sheet>
  );
}

export function VoiceNote({ v, note, refresh, onPlay }: { v: PlantView; note: PlantView['voices'][number]; refresh: () => Promise<void>; onPlay?: () => void }) {
  const act = useAction();
  const mine = note.from === v.me.id;
  const name = v.people.find((p) => p.id === (mine ? note.to : note.from))?.name ?? 'someone who was here';
  const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(note.at);
  return (
    <div className="voice">
      <p>{mine ? `To ${name}` : `From ${name}`} <span className="soft">{when}</span></p>
      <audio controls preload="none" src={`/api/voices/${note.id}`} aria-label={`Voice note ${mine ? 'to' : 'from'} ${name}`}
        onPlay={() => { onPlay?.(); if (note.isNew) void api(`voices/${note.id}/heard`, {}).catch(() => {}); }} />
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <button className="link" disabled={act.busy} onClick={() => act.run(async () => { await api(`voices/${note.id}/delete`, {}); await refresh(); })}>Delete for both of you</button>
    </div>
  );
}

const KINDS: { kind: Kind; title: string; gives: string }[] = [
  { kind: 'conversation', title: 'We talked', gives: 'Three leaves and a bud' },
  { kind: 'meeting', title: 'We met', gives: 'Three leaves and a special flower' },
  { kind: 'voice', title: 'I sent a voice note elsewhere', gives: 'One leaf' },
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
        <p>The flowers you grew stay, without your name. Your notes and voice notes are deleted. Nobody is told why, and you would need a new seed to come back.</p>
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
            <a className="btn main" href={`https://wa.me/${dialable(contacts.get(person.id).phone) ?? ''}?text=${encodeURIComponent(words)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
            <button className="btn line" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => act.setError('Copying is blocked here. Select the link and copy it.'))}>{copied ? 'Copied' : 'Copy link'}</button>
            {typeof navigator.share === 'function' && (
              <button className="btn line" onClick={() => void navigator.share({ text: words }).catch(() => {})}>Send another way</button>
            )}
          </div>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <p className="soft">When {person.name} accepts, you will be asked if it is really them.</p>
        </>
      )}
    </Sheet>
  );
}
