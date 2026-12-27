'use client';
import { useState } from 'react';
import type { NoteView, PlantView } from '@/lib/service';
import { api, useAction } from './client';
import { Icon, Recorder, Sheet } from './ui';

let playing: HTMLAudioElement | null = null;
/** Bulbul's voice when Sarvam is connected. Otherwise the phone's own, and says so. */
export async function readAloud(noteId: string, text: string): Promise<string | null> {
  const { audio } = await api<{ audio: string | null }>(`notes/${noteId}/speak`, {});
  playing?.pause();
  if (audio) {
    playing = new Audio(audio);
    await playing.play();
    return null;
  }
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }
  return "Sample voice from your device, not Sarvam's Bulbul.";
}

/** The note with the words the question came from picked out. */
function Quoted({ text, quote }: { text: string; quote: string }) {
  const at = text.toLowerCase().indexOf(quote.toLowerCase());
  if (at < 0) return <>“<mark>{quote}</mark>”</>;
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + quote.length)}</mark>{text.slice(at + quote.length)}</>;
}

export function NoteSheet({ v, people, start, onClose, refresh }: {
  v: PlantView;
  people: PlantView['people'];
  start: NoteView | null;
  onClose: () => void;
  refresh: () => Promise<void>;
}) {
  const act = useAction();
  const [about, setAbout] = useState(start?.about ?? people[0]!.id);
  const [draft, setDraft] = useState<{ text: string; language: string; sample: boolean } | null>(null);
  const [note, setNote] = useState<Omit<NoteView, 'mine' | 'by'> | null>(start);
  const [answer, setAnswer] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [told, setTold] = useState('');
  const person = people.find((p) => p.id === about)?.name ?? 'them';
  const mine = v.notes.filter((n) => n.mine && n.id !== note?.id);

  const send = (path: string, body: object, then: (n: NoteView) => void) =>
    act.run(async () => { then(await api<NoteView>(path, body)); await refresh(); });
  const heard = (audio: Blob) =>
    act.run(async () => {
      const f = new FormData();
      f.set('audio', audio, 'note');
      const t = await api<{ transcript: string; language: string; sample: boolean }>(`plants/${v.id}/transcribe`, f);
      setDraft({ text: t.transcript, language: t.language, sample: t.sample });
    });

  if (!note)
    return (
      <Sheet title={draft ? 'Is this what you said?' : 'Leave yourself a note'} onClose={onClose} unsent={draft ? !!draft.text.trim() : act.busy}>
        {!draft ? (
          <>
            {people.length > 1 && (
              <fieldset>
                <legend>Who is it about?</legend>
                {people.map((p) => (
                  <label key={p.id} className="choice"><input type="radio" name="about" checked={about === p.id} onChange={() => setAbout(p.id)} />{p.name}</label>
                ))}
              </fieldset>
            )}
            <p>What did {person} say that you want to remember? In about 20 seconds, in any language you like. You will get one good question for next time.</p>
            {v.sarvam.live ? (
              <p className={v.sarvam.checked ? 'soft' : 'sample'}>
                {v.sarvam.checked ? '' : 'Use test notes only for now. How long Sarvam keeps them has not been checked yet. '}
                Your recording goes to Sarvam to be written out. Thulir does not keep the audio.
              </p>
            ) : (
              <p className="sample">Sample mode. Sarvam is not connected, so a recording comes back as an example note, not your own words.</p>
            )}
            {act.busy ? <p role="status">Writing it out</p> : <Recorder label="Record a note" onDone={heard} />}
            {act.error && <p className="error" role="alert">{act.error}</p>}
            <button className="btn line" onClick={() => setDraft({ text: '', language: 'en-IN', sample: false })}>Type it instead</button>
            {mine.length > 0 && (
              <div>
                <h3>Your earlier notes</h3>
                {mine.map((n) => (
                  <div className="person" key={n.id}>
                    <div>{n.question ?? n.transcript}</div>
                    <button className="btn line small" onClick={() => { setAbout(n.about ?? about); setNote(n); }}>Open</button>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <form className="sheet" onSubmit={(e) => {
            e.preventDefault();
            void send(`plants/${v.id}/notes`, { transcript: draft.text, language: draft.language, aboutId: about }, (n) => setNote(n));
          }}>
            {draft.sample && <p className="sample">An example note, not from your recording.</p>}
            <label className="field"><span>Your note about {person}</span>
              <textarea required maxLength={1000} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} /></label>
            <p className="soft">Change anything that is wrong. Only you can see it.</p>
            {act.error && <p className="error" role="alert">{act.error}</p>}
            <button className="btn main" disabled={act.busy}>{act.busy ? 'Thinking of a question' : 'Find a question'}</button>
            <button type="button" className="link" onClick={() => setDraft(null)}>Start again</button>
          </form>
        )}
      </Sheet>
    );

  if (note.status === 'follow_up')
    return (
      <Sheet title="One more thing" onClose={onClose} unsent={!!answer.trim()}>
        <form className="sheet" onSubmit={(e) => { e.preventDefault(); void send(`notes/${note.id}/answer`, { answer }, setNote); }}>
          {note.sample && <p className="sample">Sample question, not from Sarvam.</p>}
          <label className="field"><span className="ask">{note.followUp}</span>
            <textarea value={answer} maxLength={500} onChange={(e) => setAnswer(e.target.value)} /></label>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>{answer.trim() ? 'Find a question' : 'Skip'}</button>
        </form>
      </Sheet>
    );

  return (
    <Sheet title={note.status === 'used' ? 'For next time' : 'A question for next time'} onClose={onClose} unsent={editing !== null && editing !== note.question}>
      {note.sample && <p className="sample">Sample suggestion, not from Sarvam.</p>}
      {editing === null ? <p className="ask" data-testid="question">{note.question}</p> : (
        <label className="field"><span>Your question</span><textarea value={editing} maxLength={300} onChange={(e) => setEditing(e.target.value)} /></label>
      )}
      {note.kind === 'specific' && note.sourceWords ? (
        <div><p className="soft">From your note</p><blockquote><Quoted text={note.transcript} quote={note.sourceWords} /></blockquote></div>
      ) : (
        <p className="soft">A general question. Your note did not have enough detail for a specific one.</p>
      )}
      {act.error && <p className="error" role="alert">{act.error}</p>}
      {told && <p className="sample" role="status">{told}</p>}
      {editing !== null ? (
        <div className="row">
          <button className="btn main" disabled={act.busy || !editing.trim()} onClick={() => send(`notes/${note.id}`, { question: editing, status: 'used' }, (n) => { setNote(n); setEditing(null); })}>Save and use</button>
          <button className="btn line" onClick={() => setEditing(null)}>Cancel</button>
        </div>
      ) : (
        <>
          <div className="row">
            {note.status !== 'used' && <button className="btn main" disabled={act.busy} onClick={() => send(`notes/${note.id}`, { status: 'used' }, onClose)}>Use</button>}
            <button className="btn line" onClick={() => setEditing(note.question ?? '')}>Edit</button>
            <button className="btn line" disabled={act.busy} onClick={() => send(`notes/${note.id}`, { status: 'dismissed' }, onClose)}>Dismiss</button>
          </div>
          <button className="btn line small" disabled={act.busy} onClick={() => act.run(async () => setTold((await readAloud(note.id, note.question!)) ?? ''))}><Icon name="sound" />Read aloud</button>
        </>
      )}
      <label className="choice">
        <input type="checkbox" checked={note.shared} disabled={act.busy} onChange={(e) => send(`notes/${note.id}`, { shared: e.target.checked }, setNote)} />
        <span>Share this note<small>Everyone in {v.name} can read it. Untick to take it back.</small></span>
      </label>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button className="link" disabled={act.busy} onClick={() => send(`notes/${note.id}/delete`, {}, onClose)}>Delete this note</button>
        <button className="link" onClick={() => { setNote(null); setDraft(null); setAnswer(''); setTold(''); }}>New note</button>
      </div>
    </Sheet>
  );
}
