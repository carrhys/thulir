'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { timeThere } from '@/lib/clock';
import { field, hexOf, paint } from '@/lib/colours';
import type { Kind } from '@/lib/plant';
import type { PlantView } from '@/lib/service';
import { api, contacts, dialable, emailAddress, phoneContacts, telegramName, useAction, webLink, whatsappName, type Ways } from './client';
import { localeOf, type Key } from '@/lib/words';
import { ShowCodeSheet } from './LinkDevice';
import { LanguagePicker } from './LanguagePicker';
import { useWords } from './language';
import { dropSheetEntry } from './sheet-history';
import { Player } from './Player';
import type { IconName } from './icons';
import { FlowerIcon, Icon, Recorder, RhythmChoice, Sheet, SureButton } from './ui';

type Person = PlantView['people'][number];

function Who({ people, value, onChange, legend }: { people: Person[]; value: string; onChange: (id: string) => void; legend: string }) {
  const { time } = useWords();
  if (people.length < 2) return null;
  return (
    <fieldset>
      <legend>{legend}</legend>
      {people.map((p) => (
        <label key={p.id} className="choice">
          <input type="radio" name="who" checked={value === p.id} onChange={() => onChange(p.id)} />
          <span className="knot" style={{ background: hexOf(p.colour) }} />
          <span>{p.name}{p.clock !== null && <small>{time(timeThere(p.clock, Date.now()).time)}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

const FIELDS: { key: keyof Ways; label: Key; hint?: Key; type: string; wrong: Key; ok: (s: string) => unknown }[] = [
  { key: 'phone', label: 'Phone number', hint: 'Used for WhatsApp, calls and texts. Start with + for numbers outside India.', type: 'tel', wrong: 'Enter the full number, with the area or country code.', ok: dialable },
  { key: 'whatsapp', label: 'WhatsApp username', hint: 'Only if you do not have the number. WhatsApp has not opened usernames everywhere yet.', type: 'text', wrong: 'Use 3 to 35 letters, numbers, dots or underscores.', ok: whatsappName },
  { key: 'telegram', label: 'Telegram username', type: 'text', wrong: 'Use the name after t.me/, such as appa_home.', ok: telegramName },
  { key: 'email', label: 'Email', type: 'email', wrong: 'Enter a full email address.', ok: emailAddress },
  { key: 'link', label: 'Another link', hint: 'Such as their Instagram page or your Google Meet room.', type: 'url', wrong: 'Enter a web address that starts with https.', ok: webLink },
];
const anyWay = (w: Ways) => FIELDS.some((f) => f.ok(w[f.key]));

function WaysForm({ person, saved, onSave, onCancel }: { person: Person; saved: Ways; onSave: (w: Ways) => void; onCancel?: () => void }) {
  const { t } = useWords();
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
      const tel = [...new Map((got.tel ?? []).map((n) => [dialable(n) ?? n, n])).values()];
      if (!tel.length && !got.email?.length) throw new Error('That contact has no number or email.');
      setNumbers(tel.length > 1 ? tel : []);
      setW((old) => ({ ...old, phone: tel[0] ?? old.phone, email: got.email?.[0] ?? old.email }));
    });
  const wrong = (f: (typeof FIELDS)[number]) => checked && w[f.key].trim() !== '' && !f.ok(w[f.key]);
  const field = (f: (typeof FIELDS)[number]) => (
    <label className="field" key={f.key}>
      <span>{t(f.label)}</span>
      <input type={f.type} value={w[f.key]} onChange={(e) => setW({ ...w, [f.key]: e.target.value })} autoComplete="off" autoCapitalize="none" spellCheck={false}
        aria-invalid={wrong(f)} />
      {wrong(f) ? <small className="error" role="alert">{t(f.wrong)}</small> : f.hint && <small className="soft">{t(f.hint)}</small>}
    </label>
  );
  const [phone, ...rest] = FIELDS;
  return (
    <form className="sheet" noValidate onSubmit={(e) => {
      e.preventDefault();
      setChecked(true);
      act.setError('');
      if (FIELDS.some((f) => w[f.key].trim() && !f.ok(w[f.key]))) return;
      if (!anyWay(w) && !anyWay(saved)) return act.setError(t('Add at least one way to reach {name}.', { name: person.name! }));
      onSave(w);
    }}>
      {picker && <button type="button" className="btn line" disabled={act.busy} onClick={pick}>{t('Choose from phone contacts')}</button>}
      {field(phone!)}
      {numbers.length > 0 && (
        <fieldset>
          <legend>{t('Which number?')}</legend>
          {numbers.map((n) => (
            <label key={n} className="choice"><input type="radio" name="number" checked={w.phone === n} onChange={() => setW({ ...w, phone: n })} />{n}</label>
          ))}
        </fieldset>
      )}
      <details open={rest.some((f) => saved[f.key]) || undefined}>
        <summary>{t('Other ways, such as Telegram or email')}</summary>
        <div className="sheet">{rest.map(field)}</div>
      </details>
      <p className="soft">{t('Kept on this phone only. {name} and Thulir’s server never see it.', { name: person.name! })}</p>
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <div className="row">
        <button className="btn main">{t('Save')}</button>
        {onCancel && <button type="button" className="btn line" onClick={onCancel}>{t('Cancel')}</button>}
      </div>
    </form>
  );
}

/** "7:10 in the evening", when they share it. */
const timeFor = (p: Person) => (p.clock === null ? null : timeThere(p.clock, Date.now()));

export function CallSheet({ people, start, ask, onClose, onCalled, onVoice }: {
  people: Person[];
  start?: string | null;
  /** Something to ask, kept in view while they choose how to call. */
  ask?: string;
  onClose: () => void;
  onCalled: (id: string) => void;
  onVoice: (id: string) => void;
}) {
  const { t, time } = useWords();
  const [who, setWho] = useState((people.find((p) => p.id === start) ?? people[0]!).id);
  const [ways, setWays] = useState(() => contacts.get(who));
  const [asking, setAsking] = useState(ask ?? '');
  const [editing, setEditing] = useState(!anyWay(ways));
  const [copied, setCopied] = useState('');
  const person = people.find((p) => p.id === who)!;
  const choose = (id: string) => {
    const w = contacts.get(id);
    setWho(id);
    setWays(w);
    setEditing(!anyWay(w));
    setCopied('');
    setAsking('');
  };
  // Opening an app is not a conversation, so the plant asks afterwards.
  const go = () => setTimeout(() => onCalled(who), 300);
  const there = timeFor(person);
  const number = dialable(ways.phone);
  const username = whatsappName(ways.whatsapp);
  const telegram = telegramName(ways.telegram);
  const email = emailAddress(ways.email);
  const link = webLink(ways.link);
  return (
    <Sheet title={people.length > 1 && !asking ? t('Call or message') : t('Call or message {name}', { name: person.name! })} onClose={onClose}>
      {!asking && <Who people={people} value={who} onChange={choose} legend={t('Who?')} />}
      {asking && <div><p className="soft">{t('Ask {name}', { name: person.name! })}</p><p className="ask" data-testid="asking">{asking}</p></div>}
      {there && <p className="there"><strong>{t('{time} for {name}', { time: time(there.time), name: person.name! })}</strong> <span>{t(there.good ? 'A good time to call.' : 'They may be asleep. A voice note can wait for the morning.')}</span></p>}
      {editing ? (
        <WaysForm key={who} person={person} saved={ways} onCancel={anyWay(ways) ? () => setEditing(false) : undefined}
          onSave={(w) => { contacts.set(who, w); setWays(w); setEditing(!anyWay(w)); }} />
      ) : (
        <>
          <div className="ways">
            {number && <a className="btn main" href={`https://wa.me/${number}`} target="_blank" rel="noreferrer" onClick={go}><Icon name="whatsapp" />{t('Open WhatsApp')}</a>}
            {number && <a className="btn line" href={`tel:+${number}`} onClick={go}><Icon name="call" />{t('Phone')}</a>}
            {number && <a className="btn line" href={`sms:+${number}`} onClick={go}><Icon name="text" />{t('Text message')}</a>}
            {telegram && <a className="btn line" href={`https://t.me/${telegram}`} target="_blank" rel="noreferrer" onClick={go}><Icon name="telegram" />Telegram</a>}
            {email && <a className="btn line" href={`mailto:${email}`} onClick={go}><Icon name="mail" />{t('Email')}</a>}
            {link && <a className="btn line" href={link.href} target="_blank" rel="noreferrer" onClick={go}><Icon name={/(^|\.)instagram\.com$/.test(link.hostname) ? 'instagram' : 'link'} />{link.hostname.replace(/^www\./, '')}</a>}
            {username && (
              <button className="btn line" onClick={() => void navigator.clipboard.writeText(username).then(
                () => setCopied(t('Copied. Open WhatsApp and paste it into the search.')), () => setCopied(t('Search for {name} in WhatsApp.', { name: username })))}>
                <Icon name="copy" />{t('Copy WhatsApp username')}
              </button>
            )}
          </div>
          {copied && <p className="sample" role="status">{copied}</p>}
          <button className="link" onClick={() => setEditing(true)}>{t('Change how you reach {name}', { name: person.name! })}</button>
        </>
      )}
      {person.status === 'active' && <button className="btn line" onClick={() => onVoice(who)}><Icon name="mic" />{t('Send a voice note in Thulir')}</button>}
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
  const { t } = useWords();
  const [who, setWho] = useState(to ?? (people.find((p) => p.status === 'active') ?? people[0]!).id);
  const [voice, setVoice] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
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
    <Sheet title={people.length > 1 ? t('Send a voice note') : t('Send {name} a voice note', { name: person.name! })} onClose={onClose} unsent={!!voice}>
      <Who people={people} value={who} onChange={setWho} legend={t('Who is it for?')} />
      {person.status !== 'active' ? (
        <>
          <p>{t('{name} has not joined yet. You can put your voice in the seed you send them.', { name: person.name! })}</p>
          <button className="btn main" onClick={onInvite}>{t('Send the seed')}</button>
        </>
      ) : v.sample ? (
        <p className="sample">{t('{name} is part of the sample family, so nobody would hear it. Plant your own seed to send one.', { name: person.name! })}</p>
      ) : (
        <>
          {voice ? (
            <>
              <Player src={voice.url} seconds={voice.seconds} label={t('Your recording')} colour={hexOf(v.people.find((p) => p.id === v.me.id)!.colour)} />
              <div className="row">
                <button className="btn main" disabled={act.busy} onClick={send}>{act.busy ? t('Sending') : t('Send to {name}', { name: person.name! })}</button>
                <button className="btn line" disabled={act.busy} onClick={() => setVoice(null)}>{t('Record it again')}</button>
              </div>
            </>
          ) : <Recorder seconds={60} label={t('Record a voice note')} onDone={(blob, seconds) => setVoice({ blob, seconds, url: URL.createObjectURL(blob) })} />}
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <p className="soft">{t('{name} hears it the next time they open Thulir. Only the two of you can play it. It is deleted after 30 days, or when either of you deletes it. It does not go to Sarvam.', { name: person.name! })}</p>
        </>
      )}
    </Sheet>
  );
}

/** Everything that can be heard, in a plain list, for anyone who would rather not hunt for fruit. */
export function ListenSheet({ v, refresh, onStory, onTell, onClose }: {
  v: PlantView; refresh: () => Promise<void>; onStory: (id: string) => void; onTell: () => void; onClose: () => void;
}) {
  const { t, tr, lang } = useWords();
  const name = (id: string) => v.people.find((p) => p.id === id)?.name ?? t('someone who was here');
  const day = (at: number) => new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'long' }).format(at);
  return (
    <Sheet title={t('Listen')} onClose={onClose}>
      <section>
        <h3>{t('Stories and letters')}</h3>
        {v.stories.length ? v.stories.map((x) => (
          <button key={x.id} className="pick" onClick={() => onStory(x.id)}>
            <Icon name={x.kind === 'letter' ? 'letter' : 'sound'} />
            <span><strong lang={x.language === 'Tamil' ? 'ta' : undefined}>{x.title}</strong><small>{x.kind === 'letter' && x.writer ? `${t('{name}’s letter', { name: v.sample ? tr(x.writer) : x.writer })}, ` : ''}{x.mine ? t('Yours') : name(x.by)}, {t('in {language}', { language: tr(x.language) })}, {day(x.at)}</small></span>
            {x.isNew && <span className="badge">{t('New')}</span>}
          </button>
        )) : <p>{t('No stories yet. Tell one in 30 seconds, and it hangs on your branch as a fruit.')} <button className="link inline" onClick={onTell}>{t('Tell a story')}</button></p>}
      </section>
      <section>
        <h3>{t('Voice notes')}</h3>
        {v.voices.length ? v.voices.map((x) => <VoiceNote key={x.id} v={v} note={x} refresh={refresh} />) : <p>{t('None at the moment. They are kept for 30 days.')}</p>}
      </section>
    </Sheet>
  );
}

export type Talk = 'voice' | 'tell' | 'letter' | 'give' | 'note';
export function TalkSheet({ people, waiting, onPick, onClose }: { people: Person[]; waiting: boolean; onPick: (t: Talk) => void; onClose: () => void }) {
  const { t } = useWords();
  const one = people.length === 1 ? people[0]!.name : null;
  const rows: [Talk, IconName, string, string][] = [
    ['voice', 'mic', t('Send a voice note'), one ? t('Up to a minute, for {name} only', { name: one }) : t('Up to a minute, for one person only')],
    ['tell', 'story', t('Tell a story'), t('30 seconds in your language. They can hear it in English too')],
    ['letter', 'letter', t('Share an old letter'), t('A letter or recipe in someone’s handwriting, read aloud')],
    ['give', 'gift', t('Thank you, sorry or a small gift'), one ? t('Left beside the plant for {name}', { name: one }) : t('Left beside the plant for one person')],
    ['note', 'note', t(waiting ? 'Finish your note to yourself' : 'Leave yourself a note'), t('Get one good question for next time')],
  ];
  return (
    <Sheet title={t('What would you like to say?')} onClose={onClose}>
      <div>
        {rows.map(([kind, icon, title, about]) => (
          <button key={kind} className="pick" onClick={() => onPick(kind)}><Icon name={icon} size={28} /><span><strong>{title}</strong><small>{about}</small></span></button>
        ))}
      </div>
    </Sheet>
  );
}

export function VoiceNote({ v, note, refresh, onPlay }: { v: PlantView; note: PlantView['voices'][number]; refresh: () => Promise<void>; onPlay?: () => void }) {
  const { lang, t } = useWords();
  const act = useAction();
  const mine = note.from === v.me.id;
  const name = v.people.find((p) => p.id === (mine ? note.to : note.from))?.name ?? t('someone who was here');
  const when = new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(note.at);
  return (
    <div className="voice">
      <p>{t(mine ? 'To {name}' : 'From {name}', { name })} <span className="soft">{when}</span></p>
      <Player preload="none" src={`/api/voices/${note.id}`} label={t(mine ? 'Voice note to {name}' : 'Voice note from {name}', { name })} colour={hexOf(v.people.find((p) => p.id === note.from)?.colour ?? '')}
        onPlay={() => { onPlay?.(); if (note.isNew) void api(`voices/${note.id}/heard`, {}).catch(() => {}); }} />
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <SureButton label={t('Delete for both of you')} question={t('This removes it for you and {name}. It can’t be brought back.', { name })} yes={t('Delete it')} busy={act.busy}
        onYes={() => act.run(async () => { await api(`voices/${note.id}/delete`, {}); await refresh(); })} />
    </div>
  );
}

const KINDS = [
  { kind: 'conversation', title: 'We talked', gives: 'Three leaves and a bud' },
  { kind: 'meeting', title: 'We met', gives: 'Three leaves and a special flower' },
  { kind: 'voice', title: 'I sent a voice note elsewhere', gives: 'One leaf' },
  { kind: 'attempt', title: 'I tried, no answer', gives: 'Water, which keeps the plant fresh for seven days' },
] as const satisfies { kind: Kind; title: string; gives: string }[];

export function LogSheet(props: { people: Person[]; busy: boolean; error: string; onClose: () => void; onLog: (k: Kind, id: string) => void }) {
  const { t } = useWords();
  const [who, setWho] = useState(props.people[0]!.id);
  const [kind, setKind] = useState<Kind>('conversation');
  return (
    <Sheet title={t('We were in touch')} onClose={props.onClose}>
      <form className="sheet" onSubmit={(e) => { e.preventDefault(); props.onLog(kind, who); }}>
        <Who people={props.people} value={who} onChange={setWho} legend={t('With whom?')} />
        <fieldset>
          <legend>{t('What happened today?')}</legend>
          {KINDS.map((k) => (
            <label key={k.kind} className="choice">
              <input type="radio" name="kind" checked={kind === k.kind} onChange={() => setKind(k.kind)} />
              <span>{t(k.title)}<small>{t(k.gives)}</small></span>
            </label>
          ))}
        </fieldset>
        {props.error && <p className="error" role="alert">{props.error}</p>}
        <button className="btn main" disabled={props.busy}>{t('Tell the plant')}</button>
      </form>
    </Sheet>
  );
}

export function FlowersSheet({ v, onClose }: { v: PlantView; onClose: () => void }) {
  const { t, lang } = useWords();
  const name = (id: string) => v.people.find((p) => p.id === id)?.name ?? t('someone who was here');
  const colour = (id: string) => hexOf(v.people.find((p) => p.id === id)?.colour ?? '');
  const date = (d: string) => new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  return (
    <Sheet title={t('All your flowers')} onClose={onClose}>
      {v.flowers.length ? (
        <>
          {!v.plant.flowersShown && <p>{t('They are closed on the plant for now. None of them is ever lost.')}</p>}
          <ul className="garland">
            {[...v.flowers].reverse().map((f) => (
              <li key={f.id}>
                <FlowerIcon colours={f.colours.map(colour)} special={f.special} open={f.open} more={f.more} />
                <span>{t(f.special ? '{a} and {b} met' : '{a} and {b} talked', { a: name(f.by), b: name(f.with) })}<br /><span className="soft">{date(f.day)}{f.open ? '' : `, ${t('still a bud')}`}</span></span>
              </li>
            ))}
          </ul>
        </>
      ) : <p>{t('No flowers yet. Talk to someone here and tell the plant.')}</p>}
    </Sheet>
  );
}

export function PeopleSheet({ v, start = null, onClose, refresh }: {
  v: PlantView;
  /** Go straight to inviting this person. */
  start?: string | null;
  onClose: () => void; refresh: () => Promise<void> }) {
  const { t, tr } = useWords();
  const router = useRouter();
  const act = useAction();
  const [inviting, setInviting] = useState<Person | null>(() => v.people.find((p) => p.id === start) ?? null);
  const [leaving, setLeaving] = useState(false);
  const [linking, setLinking] = useState(false);
  const pref = (body: object) => void act.run(async () => { await api(`plants/${v.id}/prefs`, body); await refresh(); });
  const here = v.people.filter((p) => p.status !== 'left');
  const room = here.length < (v.circle === 'pair' ? 2 : 8) && !v.sample;

  if (inviting) return <InviteSheet v={v} person={inviting} onClose={onClose} />;
  if (linking) return <ShowCodeSheet onClose={() => setLinking(false)} />;
  if (leaving)
    return (
      <Sheet title={t('Leave {name}?', { name: v.sample ? tr(v.name) : v.name })} onClose={() => setLeaving(false)}>
        <p>{t('The flowers you grew stay, without your name. Your notes, voice notes and stories are deleted. Nobody is told why, and you would need a new seed to come back.')}</p>
        {here.length === 1 || !here.some((p) => p.id !== v.me.id && p.status === 'active') ? <p><strong>{t('Nobody else has joined, so the plant will be deleted.')}</strong></p> : null}
        {act.error && <p className="error" role="alert">{act.error}</p>}
        <div className="row">
          <button className="btn danger" disabled={act.busy} onClick={() => act.run(async () => { await api(`plants/${v.id}/leave`, {}); await dropSheetEntry(); router.replace('/'); })}>{t('Leave the plant')}</button>
          <button className="btn line" onClick={() => setLeaving(false)}>{t('Stay')}</button>
        </div>
      </Sheet>
    );
  return (
    <Sheet title={t('People and settings')} onClose={onClose}>
      <ul className="people">
        {here.map((p) => (
          <li key={p.id} style={paint(hexOf(p.colour)) as React.CSSProperties}>
            <FlowerIcon colours={[field(hexOf(p.colour)).on]} />
            <strong>{p.id === v.me.id && p.name !== 'You' ? t('{name} (you)', { name: p.name! }) : p.name === 'You' ? tr('You') : p.name}</strong>
            {p.status === 'invited' && <><span>{t('Has not joined yet')}</span><button className="btn small" onClick={() => setInviting(p)}>{t('Send the seed')}</button></>}
          </li>
        ))}
      </ul>
      {room && (
        <form className="sheet" onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          void act.run(async () => { await api(`plants/${v.id}/people`, { name: new FormData(form).get('name') }); form.reset(); await refresh(); });
        }}>
          <label className="field"><span>{t('Add someone')}</span><input type="text" name="name" required maxLength={30} /></label>
          <button className="btn line" disabled={act.busy}>{t('Add to the plant')}</button>
        </form>
      )}
      <RhythmChoice value={v.rhythm} disabled={act.busy} note={t('It changes the plant for everyone here. Rewards and flowers stay.')}
        onChange={(rhythm) => act.run(async () => { await api(`plants/${v.id}/rhythm`, { rhythm }); await refresh(); })} />
      <label className="choice toggle">
        <input type="checkbox" checked={v.me.paused} disabled={act.busy}
          onChange={(e) => { const paused = e.target.checked; void act.run(async () => { await api(`plants/${v.id}/pause`, { paused }); await refresh(); }); }} />
        <span>{t('Pause my branch')}<small>{t('Stops the plant’s prompts for you. Others are not told.')}</small></span>
      </label>
      <label className="choice toggle">
        <input type="checkbox" checked={v.me.drama} disabled={act.busy} onChange={(e) => pref({ drama: e.target.checked })} />
        <span>{t('Dramatic plant')}<small>{t('When it has been quiet it sulks, cries and faints, only at you. Off, it says a gentle hello.')}</small></span>
      </label>
      <div className="field">
        <span>{t('Which language should Thulir be in?')}</span>
        <LanguagePicker />
      </div>
      <fieldset>
        <legend>{t('What does the plant speak?')}</legend>
        <div className="row two">
          {([['ta', 'தமிழ் (Tamil)'], ['en', 'English']] as const).map(([k, name]) => (
            <label key={k} className="choice"><input type="radio" name="tongue" checked={v.me.tongue === k} disabled={act.busy} onChange={() => pref({ tongue: k })} /><span lang={k}>{name}</span></label>
          ))}
        </div>
      </fieldset>
      <label className="choice toggle">
        <input type="checkbox" checked={v.me.shareTime} disabled={act.busy}
          onChange={(e) => { const share = e.target.checked; void act.run(async () => { await api(`plants/${v.id}/clock`, { share, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }); await refresh(); }); }} />
        <span>{t('Show others my local time')}<small>{t('So they know when to call. It comes from this phone’s clock. They never see where you are.')}</small></span>
      </label>
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <button className="link" onClick={() => setLinking(true)}>{t('Open on another device')}</button>
      <button className="link" onClick={() => setLeaving(true)}>{t('Leave this plant')}</button>
    </Sheet>
  );
}

function InviteSheet({ v, person, onClose }: { v: PlantView; person: Person; onClose: () => void }) {
  const { t } = useWords();
  const act = useAction();
  const [voice, setVoice] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const words = t('I planted a seed for us. Open it and we can grow it together: {link}', { link });
  const make = () =>
    act.run(async () => {
      const f = new FormData();
      if (voice) f.set('audio', voice.blob, 'voice');
      const { path } = await api<{ path: string }>(`plants/${v.id}/people/${person.id}/invite`, f);
      setLink(location.origin + path);
    });
  return (
    <Sheet title={t('Send {name} the seed', { name: person.name! })} onClose={onClose} unsent={!!voice && !link}>
      {!link ? (
        <>
          <p>{t('You can add your voice, so {name} knows it is from you.', { name: person.name! })}</p>
          {voice ? (
            <>
              <Player src={voice.url} seconds={voice.seconds} label={t('Your recording')} colour={hexOf(v.people.find((p) => p.id === v.me.id)!.colour)} />
              <button className="link" onClick={() => setVoice(null)}>{t('Record it again')}</button>
            </>
          ) : <Recorder label={t('Record a message')} onDone={(blob, seconds) => setVoice({ blob, seconds, url: URL.createObjectURL(blob) })} />}
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy} onClick={make}>{t(voice ? 'Make the link' : 'Make the link without a message')}</button>
        </>
      ) : (
        <>
          <p>{t('This link works once, for seven days. Making another cancels this one.')}</p>
          <label className="field"><span>{t('Link for {name}', { name: person.name! })}</span><input type="text" readOnly value={link} onFocus={(e) => e.target.select()} data-testid="link" /></label>
          <div className="row">
            <a className="btn main" href={`https://wa.me/${dialable(contacts.get(person.id).phone) ?? ''}?text=${encodeURIComponent(words)}`} target="_blank" rel="noreferrer"><Icon name="whatsapp" />{t('Send on WhatsApp')}</a>
            <button className="btn line" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => act.setError(t('Copying is blocked here. Select the link and copy it.')))}><Icon name="copy" />{t(copied ? 'Copied' : 'Copy link')}</button>
            {typeof navigator.share === 'function' && (
              <button className="btn line" onClick={() => void navigator.share({ text: words }).catch(() => {})}>{t('Send another way')}</button>
            )}
          </div>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <p className="soft">{t('When {name} accepts, you will be asked if it is really them.', { name: person.name! })}</p>
        </>
      )}
    </Sheet>
  );
}
