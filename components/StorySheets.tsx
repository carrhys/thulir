'use client';
import { useEffect, useRef, useState } from 'react';
import { hexOf, paint } from '@/lib/colours';
import type { PlantView } from '@/lib/service';
import type { OpenStory, StoryVersion } from '@/lib/stories';
import { api, useAction } from './client';
import { useWords } from './language';
import { Player } from './Player';
import { Icon, Recorder, Sheet } from './ui';

type Person = PlantView['people'][number];
const SECONDS = 30;

/** Names as a list a person would say: "Appa, Meena and Kavi". */
export const listNames = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Ticks the people a story or letter is for. */
export function Hearers({ people, value, onChange }: { people: Person[]; value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useWords();
  return (
    <fieldset>
      <legend className="vh">{t('Choose people')}</legend>
      {people.map((p) => (
        <label key={p.id} className="choice">
          <input type="checkbox" checked={value.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((x) => x !== p.id))} />
          <span className="knot" style={{ background: hexOf(p.colour) }} />
          <span>{p.name}{p.status === 'invited' && <small>{t('Can open it after joining')}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function TellSheet({ v, people, onClose, onDone, refresh }: {
  v: PlantView; people: Person[]; onClose: () => void; onDone: (message: string) => void; refresh: () => Promise<void>;
}) {
  const act = useAction();
  const { t } = useWords();
  // With one other person there is nothing to choose. In a family, nobody is ticked for them.
  const [hearers, setHearers] = useState<string[]>(people.length === 1 ? [people[0]!.id] : []);
  const [chosen, setChosen] = useState(false);
  const [voice, setVoice] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const [draft, setDraft] = useState<{ text: string; language: string; sample: boolean } | null>(null);
  const names = listNames(people.filter((p) => hearers.includes(p.id)).map((p) => p.name!));

  const save = (words: string) =>
    act.run(async () => {
      const f = new FormData();
      f.set('audio', voice!.blob, 'story');
      f.set('hearers', JSON.stringify(hearers));
      f.set('seconds', String(voice!.seconds));
      if (words.trim()) f.set('words', words);
      if (draft?.language) f.set('language', draft.language);
      await api(`plants/${v.id}/stories`, f);
      await refresh();
      onDone(t('Your story is on your branch. Only {name} can hear it.', { name: names }));
    });
  const writeOut = () =>
    act.run(async () => {
      const f = new FormData();
      f.set('audio', voice!.blob, 'story');
      const out = await api<{ transcript: string; language: string; sample: boolean }>(`plants/${v.id}/transcribe`, f);
      // Example words would look like a recording gone wrong.
      setDraft({ text: out.sample ? '' : out.transcript, language: out.sample ? '' : out.language, sample: out.sample });
    });

  if (!chosen && people.length > 1)
    return (
      <Sheet title={t('Who can hear your story?')} onClose={onClose}>
        <Hearers people={people} value={hearers} onChange={setHearers} />
        <p className="soft">{t('Nobody else in {plant} will know there is a story.', { plant: v.name })}</p>
        <button className="btn main" disabled={!hearers.length} onClick={() => setChosen(true)}>{hearers.length ? t('Tell {name}', { name: names }) : t('Choose someone')}</button>
      </Sheet>
    );
  if (draft)
    return (
      <Sheet title={t('Is this what you said?')} onClose={onClose} unsent>
        <form className="sheet" onSubmit={(e) => { e.preventDefault(); void save(draft.text); }}>
          {draft.sample && <p className="sample">{t('This test version cannot write out your voice, so type what you said.')}</p>}
          <label className="field"><span>{t('Your story')}</span>
            <textarea required maxLength={1500} rows={7} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} /></label>
          <p className="soft">{t('Check the names, and words like Thatha or Akka. The translation is made from this.')}</p>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>{act.busy ? t('Hanging it on your branch') : t('Share with {name}', { name: names })}</button>
          <button type="button" className="link" onClick={() => { setDraft(null); setVoice(null); }}>{t('Record it again')}</button>
        </form>
      </Sheet>
    );
  return (
    <Sheet title={t('Tell {name} a story', { name: names })} onClose={onClose} unsent={!!voice}>
      {voice ? (
        <>
          <Player src={voice.url} seconds={voice.seconds} label={t('Your story')} colour={hexOf(v.people.find((p) => p.id === v.me.id)!.colour)} />
          {act.error && (
            <>
              <p className="error" role="alert">{act.error}</p>
              <p>{t('Your recording is safe. Try again, or type the words yourself.')}</p>
            </>
          )}
          <button className="btn main" disabled={act.busy} onClick={writeOut}>{t(act.busy ? 'Writing it out' : act.error ? 'Try again' : 'Use this one')}</button>
          {act.error && <button className="btn line" onClick={() => { act.setError(''); setDraft({ text: '', language: '', sample: false }); }}>{t('Type the words')}</button>}
          {act.error && <button className="btn line" disabled={act.busy} onClick={() => save('')}>{t('Share without the words')}</button>}
          <button className="link" disabled={act.busy} onClick={() => { act.setError(''); setVoice(null); }}>{t('Record it again')}</button>
        </>
      ) : (
        <>
          <p>{t('Something small is best: a smell, a street, a day that went wrong. Use your own language. They will hear your voice, and can hear it in English too.')}</p>
          <Recorder seconds={SECONDS} label={t('Start recording')} onDone={(blob, seconds) => setVoice({ blob, seconds, url: URL.createObjectURL(blob) })} />
        </>
      )}
      <p className="soft">
        {t('Sarvam turns your story into text and translates it. It may keep the recording and use it to improve its AI. Share only what you’re happy with. Thulir keeps your story until you remove it.')}
      </p>
    </Sheet>
  );
}

export function StorySheet({ v, story, onClose, onAsk, onReply, refresh }: {
  v: PlantView;
  story: PlantView['stories'][number];
  onClose: () => void;
  /** Leads to a call, with the question kept in view. */
  onAsk: (person: string, question: string) => void;
  onReply: (person: string) => void;
  refresh: () => Promise<void>;
}) {
  const act = useAction();
  const [full, setFull] = useState<OpenStory | null>(null);
  const [other, setOther] = useState<StoryVersion | null>(null);
  const [own, setOwn] = useState<StoryVersion | null>(null);
  const [making, setMaking] = useState('');
  const [fixing, setFixing] = useState<string | null>(null);
  const [words, setWords] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const original = useRef<HTMLAudioElement>(null);
  const narration = useRef<HTMLAudioElement>(null);
  const at = `plants/${v.id}/stories/${story.id}`;
  const letter = story.kind === 'letter';
  const teller = v.people.find((p) => p.id === story.by);
  const name = teller?.name ?? 'someone who was here';
  const load = async () => {
    const s = await api<OpenStory>(at);
    setFull(s);
    setOther(s.other);
    setOwn(s.own);
    if (letter && story.isNew) void api(`${at}/heard`, {}).then(refresh, () => {});
  };
  useEffect(() => { void act.run(load); }, [at]);

  const readOwn = () => act.run(async () => setOwn(await api<StoryVersion>(`${at}/read`, { own: true })));
  const listen = () =>
    act.run(async () => {
      let now = other;
      try {
        if (!now) {
          setMaking(`Putting it into ${full!.otherLanguage}`);
          now = await api<StoryVersion>(`${at}/translate`, {});
          setOther(now);
        }
        if (!now.audio) {
          setMaking('Reading it aloud');
          now = await api<StoryVersion>(`${at}/read`, {});
          setOther(now);
        }
      } finally {
        setMaking('');
      }
    });
  const tellers = v.people.filter((p) => story.hearers.includes(p.id)).map((p) => p.name ?? 'someone who left');

  if (words !== null)
    return (
      <Sheet title="Correct your words" onClose={() => setWords(null)} unsent={words !== (full?.words ?? '')}>
        <form className="sheet" onSubmit={(e) => {
          e.preventDefault();
          void act.run(async () => { await api(`${at}/words`, { words }); setWords(null); await Promise.all([load(), refresh()]); });
        }}>
          <label className="field"><span>{letter ? 'What the letter says' : 'What you said'}</span><textarea required rows={letter ? 12 : 7} maxLength={letter ? 3000 : 1500} value={words} onChange={(e) => setWords(e.target.value)} /></label>
          <p className="soft">The translation is made again from this. Your {letter ? 'photo' : 'recording'} stays as it is.</p>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>Save the words</button>
        </form>
      </Sheet>
    );
  return (
    <Sheet title={story.title} onClose={onClose} unsent={fixing !== null && fixing !== other?.words}>
      {!full ? (act.error ? <p className="error" role="alert">{act.error}</p> : <p role="status">Opening the {letter ? 'letter' : 'story'}</p>) : (
        <>
          <section className="telling own" style={paint(hexOf(teller?.colour ?? '')) as React.CSSProperties}>
            {letter ? (
              <>
                <h3>{story.writer ? `${story.writer}’s handwriting` : 'The letter'}, in {full.toldIn}</h3>
                <a className="page" href={full.photo!} target="_blank" rel="noreferrer"><img src={full.photo!} alt={story.writer ? `A page written by ${story.writer}. The words are below.` : 'The handwritten page. The words are below.'} /></a>
                {v.sample && <p className="sample">A made-up letter, drawn for this sample. In your own plant this is the real page.</p>}
              </>
            ) : (<>
            <h3>{story.mine ? 'Your voice' : `${name}’s own voice`}, in {full.toldIn}</h3>
            <Player audioRef={original} src={full.audio!} seconds={story.seconds} label={story.mine ? 'Your story' : `${name}’s story`}
              onPlay={() => { narration.current?.pause(); if (story.isNew) void api(`${at}/heard`, {}).then(refresh, () => {}); }} />
            {v.sample && <p className="sample">A made-up story in a computer voice. In your own plant this is the person themselves.</p>}
            </>)}
            {full.words
              ? <details><summary>Read it in {full.toldIn}</summary><p className="read">{full.words}</p></details>
              : <p className="soft">It has not been written out yet, so there is no translation.</p>}
            {story.mine && (
              <div className="row">
                <button className="btn line small" disabled={act.busy} onClick={() => full.words ? setWords(full.words) : act.run(async () => setWords((await api<{ words: string }>(`${at}/write`, {})).words))}>
                  {full.words ? 'Correct the words' : 'Try writing it out again'}
                </button>
                {!full.words && <button className="btn line small" onClick={() => setWords('')}>Type the words</button>}
              </div>
            )}
          </section>

          {letter && full.canRead && (
            <section className="telling narrated" data-testid="own-reading">
              <h3>Read aloud in {full.toldIn} <span className="badge">AI voice</span></h3>
              {own?.audio
                ? <Player src={own.audio} label={`The letter in ${full.toldIn}, read by an AI voice`} key={own.words} />
                : <button className="btn line" disabled={act.busy} onClick={readOwn}><Icon name="sound" />{act.busy && !making ? 'Getting it ready' : `Hear it in ${full.toldIn}`}</button>}
            </section>
          )}

          {full.words && (
            <section className="telling narrated" data-testid="narration">
              <h3>{letter ? `In ${full.otherLanguage}` : `${full.otherLanguage} narration`} <span className="badge">AI voice</span></h3>
              {other?.audio ? (
                <Player audioRef={narration} src={other.audio} label={`${full.otherLanguage} narration by an AI voice`} onPlay={() => original.current?.pause()} key={other.words} />
              ) : (
                <button className="btn main" disabled={act.busy} onClick={listen}><Icon name="sound" />{making || `Hear it in ${full.otherLanguage}`}</button>
              )}
              {other && fixing === null && (
                <>
                  <p className="read">{other.words}</p>
                  <p className="soft">{other.byHand ? 'Corrected by the family.' : letter && v.sample ? 'Written for this sample.' : 'Translated by Sarvam 105B.'} <button className="link inline" onClick={() => setFixing(other.words)}>Something wrong?</button></p>
                </>
              )}
              {fixing !== null && (
                <form className="sheet" onSubmit={(e) => {
                  e.preventDefault();
                  void act.run(async () => { setOther(await api<StoryVersion>(`${at}/correct`, { words: fixing })); setFixing(null); });
                }}>
                  <label className="field"><span>Correct the translation</span><textarea required rows={7} maxLength={letter ? 3000 : 1500} value={fixing} onChange={(e) => setFixing(e.target.value)} /></label>
                  <p className="soft">Everyone who can {letter ? 'open this letter' : 'hear this story'} sees your version.</p>
                  <div className="row"><button className="btn main" disabled={act.busy}>Save</button><button type="button" className="btn line" onClick={() => setFixing(null)}>Cancel</button></div>
                </form>
              )}
            </section>
          )}
          {act.error && <p className="error" role="alert">{act.error}</p>}

          {!story.mine && teller?.status === 'active' && (
            <section className="telling">
              {other?.question && (
                <>
                  <p className="ask" data-testid="story-question">{other.question}</p>
                  {other.sourceWords && <p className="soft because">{letter ? `Because ${story.writer ?? 'the letter'} ${story.writer ? 'wrote' : 'says'}` : `Because ${name} said`} “{other.sourceWords}”</p>}
                </>
              )}
              <button className="btn main" onClick={() => onAsk(story.by, other?.question ?? '')}><Icon name="call" />{other?.question ? `Ask ${name} about this` : `Call ${name}`}</button>
              <button className="btn line" onClick={() => onReply(story.by)}><Icon name="mic" />Reply with your voice</button>
            </section>
          )}
          {story.mine && (removing ? (
            <div className="paper-in">
              <p>This removes the {letter ? 'photo' : 'recording'}, the words and the translation for everyone.</p>
              <div className="row">
                <button className="btn danger" disabled={act.busy} onClick={() => act.run(async () => { await api(`${at}/delete`, {}); await refresh(); onClose(); })}>{letter ? 'Remove the letter' : 'Remove the story'}</button>
                <button className="btn line" onClick={() => setRemoving(false)}>Keep it</button>
              </div>
            </div>
          ) : (
            <>
              <p className="soft">{tellers.length ? `Only ${listNames(tellers)} can ${letter ? 'open' : 'hear'} this.` : `Nobody else can ${letter ? 'open' : 'hear'} this.`}</p>
              <button className="link" onClick={() => setRemoving(true)}>Remove this {letter ? 'letter' : 'story'}</button>
            </>
          ))}
        </>
      )}
    </Sheet>
  );
}
