'use client';
import { useEffect, useRef, useState } from 'react';
import { hexOf } from '@/lib/colours';
import type { PlantView } from '@/lib/service';
import type { OpenStory, StoryVersion } from '@/lib/stories';
import { api, useAction } from './client';
import { useWords } from './language';
import { localeOf, type Lang } from '@/lib/words';
import { Icon, Recorder, Sheet } from './ui';

type Person = PlantView['people'][number];
const SECONDS = 30;

/** Names as a list a person would say: "Appa, Meena and Kavi". */
export const listNames = (names: string[], lang: Lang) => new Intl.ListFormat(localeOf(lang)).format(names);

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
      const heard = await api<{ transcript: string; language: string; sample: boolean }>(`plants/${v.id}/transcribe`, f);
      setDraft({ text: heard.transcript, language: heard.language, sample: heard.sample });
    });

  if (!chosen && people.length > 1)
    return (
      <Sheet title={t('Who can hear your story?')} onClose={onClose}>
        <fieldset>
          <legend className="vh">{t('Choose people')}</legend>
          {people.map((p) => (
            <label key={p.id} className="choice">
              <input type="checkbox" checked={hearers.includes(p.id)} onChange={(e) => setHearers((h) => (e.target.checked ? [...h, p.id] : h.filter((x) => x !== p.id)))} />
              <span className="knot" style={{ background: hexOf(p.colour) }} />
              <span>{p.name}{p.status === 'invited' && <small>{t('Can hear it after joining')}</small>}</span>
            </label>
          ))}
        </fieldset>
        <p className="soft">{t('Nobody else in {name} will know there is a story.', { name: v.name })}</p>
        <button className="btn main" disabled={!hearers.length} onClick={() => setChosen(true)}>{hearers.length ? t('Tell {name}', { name: names }) : t('Choose someone')}</button>
      </Sheet>
    );
  if (draft)
    return (
      <Sheet title={t('Is this what you said?')} onClose={onClose} unsent>
        <form className="sheet" onSubmit={(e) => { e.preventDefault(); void save(draft.text); }}>
          {draft.sample && <p className="sample">{t('Sample mode. These are example words, not your recording. Type what you said.')}</p>}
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
          <audio controls src={voice.url} style={{ width: '100%' }} aria-label={t('Your story')} />
          {act.error && (
            <>
              <p className="error" role="alert">{act.error}</p>
              <p>{t('Your recording is safe. Try again, or type the words yourself.')}</p>
            </>
          )}
          <button className="btn main" disabled={act.busy} onClick={writeOut}>{act.busy ? t('Writing it out') : act.error ? t('Try again') : t('Use this one')}</button>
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
  const [making, setMaking] = useState('');
  const [fixing, setFixing] = useState<string | null>(null);
  const [words, setWords] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const original = useRef<HTMLAudioElement>(null);
  const narration = useRef<HTMLAudioElement>(null);
  const at = `plants/${v.id}/stories/${story.id}`;
  const teller = v.people.find((p) => p.id === story.by);
  const name = teller?.name ?? t('someone who was here');
  const load = async () => {
    const s = await api<OpenStory>(at);
    setFull(s);
    setOther(s.other);
  };
  useEffect(() => { void act.run(load); }, [at]);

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
          <label className="field"><span>{t('What you said')}</span><textarea required rows={7} maxLength={1500} value={words} onChange={(e) => setWords(e.target.value)} /></label>
          <p className="soft">{t('The translation is made again from this. Your recording stays as it is.')}</p>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>{t('Save the words')}</button>
        </form>
      </Sheet>
    );
  return (
    <Sheet title={story.title} onClose={onClose} unsent={fixing !== null && fixing !== other?.words}>
      {!full ? (act.error ? <p className="error" role="alert">{act.error}</p> : <p role="status">{t('Opening the story')}</p>) : (
        <>
          <section className="telling">
            <h3>{story.mine ? t('Your voice, in {language}', { language: tr(full.toldIn) }) : t('{name}’s own voice, in {language}', { name, language: tr(full.toldIn) })}</h3>
            <audio ref={original} controls preload="metadata" src={full.audio} aria-label={story.mine ? t('Your story') : t('Hear {name}', { name })}
              onPlay={() => { narration.current?.pause(); if (story.isNew) void api(`${at}/heard`, {}).then(refresh, () => {}); }} />
            {v.sample && <p className="sample">{t('A made-up story in a computer voice. In your own plant this is the person themselves.')}</p>}
            {full.words
              ? <details><summary>{t('Read it in {language}', { language: tr(full.toldIn) })}</summary><p>{full.words}</p></details>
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

          {full.words && (
            <section className="telling narrated" data-testid="narration">
              <h3>{t('{language} narration', { language: tr(full.otherLanguage) })} <span className="badge">{t('AI voice')}</span></h3>
              {other?.audio ? (
                <audio ref={narration} controls preload="metadata" src={other.audio} aria-label={t('{language} narration by an AI voice', { language: tr(full.otherLanguage) })} onPlay={() => original.current?.pause()} key={other.words} />
              ) : (
                <button className="btn main" disabled={act.busy} onClick={listen}><Icon name="sound" />{making || t('Hear it in {language}', { language: tr(full.otherLanguage) })}</button>
              )}
              {other && fixing === null && (
                <>
                  <p>{other.words}</p>
                  <p className="soft">{other.byHand ? t('Corrected by the family.') : t('Translated by Sarvam 105B.')} <button className="link inline" onClick={() => setFixing(other.words)}>{t('Something wrong?')}</button></p>
                </>
              )}
              {fixing !== null && (
                <form className="sheet" onSubmit={(e) => {
                  e.preventDefault();
                  void act.run(async () => { setOther(await api<StoryVersion>(`${at}/correct`, { words: fixing })); setFixing(null); });
                }}>
                  <label className="field"><span>{t('Correct the translation')}</span><textarea required rows={7} maxLength={1500} value={fixing} onChange={(e) => setFixing(e.target.value)} /></label>
                  <p className="soft">{t('Everyone who can hear this story sees your version.')}</p>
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
                  {other.sourceWords && <p className="soft">{t('Because {name} said “{words}”', { name, words: other.sourceWords })}</p>}
                </>
              )}
              <button className="btn main" onClick={() => onAsk(story.by, other?.question ?? '')}><Icon name="call" />{other?.question ? t('Ask {name} about this', { name }) : t('Call {name}', { name })}</button>
              <button className="btn line" onClick={() => onReply(story.by)}><Icon name="mic" />{t('Reply with your voice')}</button>
            </section>
          )}
          {story.mine && (removing ? (
            <div className="paper-in">
              <p>{t('This removes the recording, the words and the translation for everyone.')}</p>
              <div className="row">
                <button className="btn danger" disabled={act.busy} onClick={() => act.run(async () => { await api(`${at}/delete`, {}); await refresh(); onClose(); })}>{t('Remove the story')}</button>
                <button className="btn line" onClick={() => setRemoving(false)}>{t('Keep it')}</button>
              </div>
            </div>
          ) : (
            <>
              <p className="soft">{tellers.length ? t('Only {name} can hear this.', { name: listNames(tellers, lang) }) : t('Nobody else can hear this.')}</p>
              <button className="link" onClick={() => setRemoving(true)}>{t('Remove this story')}</button>
            </>
          ))}
        </>
      )}
    </Sheet>
  );
}
