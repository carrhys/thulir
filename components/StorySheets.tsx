'use client';
import { useEffect, useRef, useState } from 'react';
import { hexOf, paint } from '@/lib/colours';
import type { PlantView } from '@/lib/service';
import type { OpenStory, StoryVersion } from '@/lib/stories';
import { api, useAction } from './client';
import { useWords } from './language';
import { Player } from './Player';
import { localeOf, type Lang } from '@/lib/words';
import { Icon, Recorder, Sheet } from './ui';

type Person = PlantView['people'][number];
const SECONDS = 30;

/** Names as a list a person would say: "Appa, Meena and Kavi". */
export const listNames = (names: string[], lang: Lang) => new Intl.ListFormat(localeOf(lang)).format(names);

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
  const { t, tr, lang } = useWords();
  // With one other person there is nothing to choose. In a family, nobody is ticked for them.
  const [hearers, setHearers] = useState<string[]>(people.length === 1 ? [people[0]!.id] : []);
  const [chosen, setChosen] = useState(false);
  const [voice, setVoice] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const [draft, setDraft] = useState<{ text: string; language: string; sample: boolean } | null>(null);
  const names = listNames(people.filter((p) => hearers.includes(p.id)).map((p) => p.name!), lang);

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
        <p className="soft">{t('Nobody else in {plant} will know there is a story.', { plant: v.sample ? tr(v.name) : v.name })}</p>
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
  const { t, tr, lang } = useWords();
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
  const name = teller?.name ?? t('someone who was here');
  const writer = story.writer && v.sample ? tr(story.writer) : story.writer;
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
          setMaking(t('Putting it into {language}', { language: tr(full!.otherLanguage) }));
          now = await api<StoryVersion>(`${at}/translate`, {});
          setOther(now);
        }
        if (!now.audio) {
          setMaking(t('Reading it aloud'));
          now = await api<StoryVersion>(`${at}/read`, {});
          setOther(now);
        }
      } finally {
        setMaking('');
      }
    });
  const tellers = v.people.filter((p) => story.hearers.includes(p.id)).map((p) => p.name ?? t('someone who left'));

  if (words !== null)
    return (
      <Sheet title={t('Correct your words')} onClose={() => setWords(null)} unsent={words !== (full?.words ?? '')}>
        <form className="sheet" onSubmit={(e) => {
          e.preventDefault();
          void act.run(async () => { await api(`${at}/words`, { words }); setWords(null); await Promise.all([load(), refresh()]); });
        }}>
          <label className="field"><span>{t(letter ? 'What the letter says' : 'What you said')}</span><textarea required rows={letter ? 12 : 7} maxLength={letter ? 3000 : 1500} value={words} onChange={(e) => setWords(e.target.value)} /></label>
          <p className="soft">{t(letter ? 'The translation is made again from this. Your photo stays as it is.' : 'The translation is made again from this. Your recording stays as it is.')}</p>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>{t('Save the words')}</button>
        </form>
      </Sheet>
    );
  return (
    <Sheet title={story.title} onClose={onClose} unsent={fixing !== null && fixing !== other?.words}>
      {!full ? (act.error ? <p className="error" role="alert">{act.error}</p> : <p role="status">{t(letter ? 'Opening the letter' : 'Opening the story')}</p>) : (
        <>
          <section className="telling own" style={paint(hexOf(teller?.colour ?? '')) as React.CSSProperties}>
            {letter ? (
              <>
                <h3>{writer ? t('{name}’s handwriting, in {language}', { name: writer, language: tr(full.toldIn) }) : t('The letter, in {language}', { language: tr(full.toldIn) })}</h3>
                <a className="page" href={full.photo!} target="_blank" rel="noreferrer"><img src={full.photo!} alt={writer ? t('A page written by {name}. The words are below.', { name: writer }) : t('The handwritten page. The words are below.')} /></a>
                {v.sample && <p className="sample">{t('A made-up letter, drawn for this sample. In your own plant this is the real page.')}</p>}
              </>
            ) : (<>
            <h3>{story.mine ? t('Your voice, in {language}', { language: tr(full.toldIn) }) : t('{name}’s own voice, in {language}', { name, language: tr(full.toldIn) })}</h3>
            <Player audioRef={original} src={full.audio!} seconds={story.seconds} label={story.mine ? t('Your story') : t('{name}’s story', { name })}
              onPlay={() => { narration.current?.pause(); if (story.isNew) void api(`${at}/heard`, {}).then(refresh, () => {}); }} />
            {v.sample && <p className="sample">{t('A made-up story in a computer voice. In your own plant this is the person themselves.')}</p>}
            </>)}
            {full.words
              ? <details><summary>{t('Read it in {language}', { language: tr(full.toldIn) })}</summary><p className="read">{full.words}</p></details>
              : <p className="soft">{t('It has not been written out yet, so there is no translation.')}</p>}
            {story.mine && (
              <div className="row">
                <button className="btn line small" disabled={act.busy} onClick={() => full.words ? setWords(full.words) : act.run(async () => setWords((await api<{ words: string }>(`${at}/write`, {})).words))}>
                  {full.words ? t('Correct the words') : t('Try writing it out again')}
                </button>
                {!full.words && <button className="btn line small" onClick={() => setWords('')}>{t('Type the words')}</button>}
              </div>
            )}
          </section>

          {letter && full.canRead && (
            <section className="telling narrated" data-testid="own-reading">
              <h3>{t('Read aloud in {language}', { language: tr(full.toldIn) })} <span className="badge">{t('AI voice')}</span></h3>
              {own?.audio
                ? <Player src={own.audio} label={t('The letter in {language}, read by an AI voice', { language: tr(full.toldIn) })} key={own.words} />
                : <button className="btn line" disabled={act.busy} onClick={readOwn}><Icon name="sound" />{act.busy && !making ? t('Getting it ready') : t('Hear it in {language}', { language: tr(full.toldIn) })}</button>}
            </section>
          )}

          {full.words && (
            <section className="telling narrated" data-testid="narration">
              <h3>{t(letter ? 'In {language}' : '{language} narration', { language: tr(full.otherLanguage) })} <span className="badge">{t('AI voice')}</span></h3>
              {other?.audio ? (
                <Player audioRef={narration} src={other.audio} label={t('{language} narration by an AI voice', { language: tr(full.otherLanguage) })} onPlay={() => original.current?.pause()} key={other.words} />
              ) : (
                <button className="btn main" disabled={act.busy} onClick={listen}><Icon name="sound" />{making || t('Hear it in {language}', { language: tr(full.otherLanguage) })}</button>
              )}
              {other && fixing === null && (
                <>
                  <p className="read">{other.words}</p>
                  <p className="soft">{other.byHand ? t('Corrected by the family.') : letter && v.sample ? t('Written for this sample.') : t('Translated by Sarvam 105B.')} <button className="link inline" onClick={() => setFixing(other.words)}>{t('Something wrong?')}</button></p>
                </>
              )}
              {fixing !== null && (
                <form className="sheet" onSubmit={(e) => {
                  e.preventDefault();
                  void act.run(async () => { setOther(await api<StoryVersion>(`${at}/correct`, { words: fixing })); setFixing(null); });
                }}>
                  <label className="field"><span>{t('Correct the translation')}</span><textarea required rows={7} maxLength={letter ? 3000 : 1500} value={fixing} onChange={(e) => setFixing(e.target.value)} /></label>
                  <p className="soft">{t(letter ? 'Everyone who can open this letter sees your version.' : 'Everyone who can hear this story sees your version.')}</p>
                  <div className="row"><button className="btn main" disabled={act.busy}>{t('Save')}</button><button type="button" className="btn line" onClick={() => setFixing(null)}>{t('Cancel')}</button></div>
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
                  {other.sourceWords && <p className="soft because">{t(!letter ? 'Because {name} said “{words}”' : writer ? 'Because {name} wrote “{words}”' : 'Because the letter says “{words}”', { name: writer ?? name, words: other.sourceWords })}</p>}
                </>
              )}
              <button className="btn main" onClick={() => onAsk(story.by, other?.question ?? '')}><Icon name="call" />{other?.question ? t('Ask {name} about this', { name }) : t('Call {name}', { name })}</button>
              <button className="btn line" onClick={() => onReply(story.by)}><Icon name="mic" />{t('Reply with your voice')}</button>
            </section>
          )}
          {story.mine && (removing ? (
            <div className="paper-in">
              <p>{t(letter ? 'This removes the photo, the words and the translation for everyone.' : 'This removes the recording, the words and the translation for everyone.')}</p>
              <div className="row">
                <button className="btn danger" disabled={act.busy} onClick={() => act.run(async () => { await api(`${at}/delete`, {}); await refresh(); onClose(); })}>{t(letter ? 'Remove the letter' : 'Remove the story')}</button>
                <button className="btn line" onClick={() => setRemoving(false)}>{t('Keep it')}</button>
              </div>
            </div>
          ) : (
            <>
              <p className="soft">{tellers.length ? t(letter ? 'Only {name} can open this.' : 'Only {name} can hear this.', { name: listNames(tellers, lang) }) : t(letter ? 'Nobody else can open this.' : 'Nobody else can hear this.')}</p>
              <button className="link" onClick={() => setRemoving(true)}>{t(letter ? 'Remove this letter' : 'Remove this story')}</button>
            </>
          ))}
        </>
      )}
    </Sheet>
  );
}
