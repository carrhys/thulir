'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { COLOURS } from '@/lib/colours';
import { RHYTHMS, type Rhythm } from '@/lib/plant';
import { ICONS, type IconName } from './icons';
import { FlowerArt, paintedHouse } from './PlantArt';
import { dotsPath } from './Player';
import { useWords } from './language';
import { sheetOpened } from './sheet-history';

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}

/** Lets a recorder tell its sheet that something is being recorded. */
const Recording = createContext<(on: boolean) => void>(() => {});

export function Sheet({ title, onClose, unsent = false, children }: {
  title: string;
  onClose: () => void;
  /** Something here would be lost by closing: a recording, or words that are not saved. */
  unsent?: boolean;
  children: ReactNode;
}) {
  const { t } = useWords();
  const ref = useRef<HTMLDialogElement>(null);
  const [recording, setRecording] = useState(false);
  const [asking, setAsking] = useState(false);
  const losing = unsent || recording;
  // Every way out comes through here: the X, a tap outside, Escape and the phone's Back button.
  const leave = () => {
    if (!losing) return onClose();
    setAsking(true);
    ref.current?.scrollTo({ top: 0 });
  };
  const latest = useRef(leave);
  latest.current = leave;
  useEffect(() => sheetOpened(() => latest.current()), []);
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onClick={(e) => e.target === ref.current && leave()}
    >
      <div className="sheet">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="round" onClick={leave} aria-label={t('Close')}>
            <Icon name="close" />
          </button>
        </div>
        {asking && losing && (
          <div className="sure" role="alert" data-testid="unsent">
            <p><strong>{t(recording ? 'Still recording.' : 'This is not saved yet.')}</strong> {t('Closing throws it away.')}</p>
            <div className="row">
              <button type="button" className="btn main small" onClick={() => setAsking(false)}>{t('Keep it')}</button>
              <button type="button" className="btn line small" onClick={onClose}>{t('Throw it away')}</button>
            </div>
          </div>
        )}
        <Recording value={setRecording}>{children}</Recording>
      </div>
    </dialog>
  );
}

/** A button that asks once more before something is gone for good. */
export function SureButton({ label, name, question, yes, busy, onYes }: {
  label: string;
  /** What is read out, where the label alone does not say what goes. */
  name?: string;
  question: string;
  yes: string;
  busy: boolean;
  onYes: () => void;
}) {
  const { t } = useWords();
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="link" aria-label={name} disabled={busy} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div className="sure" role="alert">
      <p>{question}</p>
      <div className="row">
        <button type="button" className="btn danger small" disabled={busy} onClick={onYes}>{yes}</button>
        <button type="button" className="btn line small" disabled={busy} onClick={() => setAsking(false)}>{t('Keep it')}</button>
      </div>
    </div>
  );
}

export function FlowerIcon({ colours, special = false, open = true, more = 0 }: { colours: string[]; special?: boolean; open?: boolean; more?: number }) {
  return (
    <svg viewBox="-36 -36 72 72" aria-hidden="true">
      <g transform={open ? undefined : 'translate(0 10)'}>
        <FlowerArt x={0} y={0} turn={-90} size={1} colours={colours} special={special} more={more} openness={open ? 1 : 0} dryness={0} look={paintedHouse} />
      </g>
    </svg>
  );
}

export function ColourPicker({ value, onChange, taken = [] }: { value: string; onChange: (id: string) => void; taken?: string[] }) {
  const { t } = useWords();
  return (
    <fieldset>
      <legend>{t('Your flower')}</legend>
      <div className="swatches">
        {COLOURS.filter((c) => !taken.includes(c.id)).map((c) => (
          <label key={c.id} className="swatch">
            <input type="radio" name="colour" checked={value === c.id} onChange={() => onChange(c.id)} />
            <FlowerIcon colours={[c.hex]} />
            {t(c.name)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const RHYTHM_WORDS = { daily: 'Every day', weekly: 'Every week', fortnightly: 'Every two weeks', monthly: 'Every month' } as const satisfies Record<Rhythm, string>;
export function RhythmChoice({ value, onChange, disabled, note }: { value: Rhythm; onChange: (r: Rhythm) => void; disabled?: boolean; note?: string }) {
  const { t } = useWords();
  return (
    <fieldset>
      <legend>{t('How often do you hope to talk?')}</legend>
      <div className="row two">
        {RHYTHMS.map((r) => (
          <label key={r} className="choice"><input type="radio" name="rhythm" value={r} checked={value === r} disabled={disabled} onChange={() => onChange(r)} />{t(RHYTHM_WORDS[r])}</label>
        ))}
      </div>
      {note && <small className="soft">{note}</small>}
    </fieldset>
  );
}

const COLUMNS = 38;

/** Reads how loud the microphone is, from 0 to 1. Nothing is kept or sent. */
function listenTo(stream: MediaStream) {
  try {
    const ctx = new AudioContext();
    void ctx.resume().catch(() => {}); // Safari starts it paused.
    const ears = ctx.createAnalyser();
    ears.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(ears);
    const wave = new Float32Array(ears.fftSize);
    return {
      read: () => {
        ears.getFloatTimeDomainData(wave);
        return Math.min(1, Math.sqrt(wave.reduce((n, x) => n + x * x, 0) / wave.length) * 5);
      },
      close: () => void ctx.close().catch(() => {}),
    };
  } catch {
    return null; // The recording works without the dots.
  }
}

/** Sarvam writes out 30 seconds at most, and a recorder runs on a little after it is told to stop. */
const SPARE = 1;

/** What went wrong, in words that say what to do. A call in progress takes the microphone on most phones. */
function whyNoMic(e: unknown) {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined')
    return 'This browser cannot record. Open Thulir in Chrome or Safari.' as const;
  const name = e instanceof Error || e instanceof DOMException ? e.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError'
    ? 'The microphone is blocked for this page. Tap the icon beside the web address, allow the microphone, and try again.' as const
    : 'The microphone could not start. If you are on a call, end it first. Then try again.' as const;
}

/** AAC first: every phone can play it, and the listener may have a different one. A phone can claim a kind it then fails to make. */
function startRecorder(stream: MediaStream) {
  const kinds = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].filter((k) => MediaRecorder.isTypeSupported(k));
  let last: unknown;
  for (const mimeType of [...kinds, undefined]) {
    try {
      const r = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 48_000 });
      r.start();
      return r;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export function Recorder({ seconds = 20, onDone, label }: { seconds?: number; onDone: (audio: Blob, seconds: number) => void; label: string }) {
  const { t } = useWords();
  const [state, setState] = useState<'idle' | 'on'>('idle');
  const [at, setAt] = useState(0);
  const [error, setError] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const dropped = useRef(false);
  const setRecording = useContext(Recording);
  /** How loud the last few moments were, so the dots follow the person's own voice. */
  const [levels, setLevels] = useState<number[]>([]);
  const meter = useRef<{ read: () => number; close: () => void } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // The panel grows as recording starts. Keep the stop button in reach.
  useEffect(() => { if (state === 'on') box.current?.scrollIntoView({ block: 'nearest' }); }, [state]);
  useEffect(() => {
    setRecording(state === 'on');
    return () => setRecording(false);
  }, [state, setRecording]);

  useEffect(() => {
    dropped.current = false;
    return () => {
      // Closing the sheet mid-recording throws the audio away.
      dropped.current = true;
      if (rec.current?.state === 'recording') rec.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
      meter.current?.close();
    };
  }, []);
  useEffect(() => {
    if (state !== 'on') return;
    const start = Date.now();
    const timer = setInterval(() => {
      const s = (Date.now() - start) / 1000;
      setAt(s);
      const now = meter.current?.read() ?? 0;
      setLevels((l) => [...l.slice(1 - COLUMNS), now]);
      if (s >= seconds - SPARE) finish();
    }, 100);
    // Behind another app the clock slows down and the recording would run past its end. Keep what was said.
    const away = () => document.hidden && finish();
    document.addEventListener('visibilitychange', away);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', away); };
  }, [state, seconds]);

  const finish = () => { if (rec.current?.state === 'recording') rec.current.stop(); };
  const begin = async () => {
    setError('');
    let s: MediaStream | undefined;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (dropped.current) return s.getTracks().forEach((track) => track.stop());
      stream.current = s;
      const r = startRecorder(s);
      const began = Date.now();
      const parts: Blob[] = [];
      let broke = false;
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onerror = () => { broke = true; if (r.state === 'recording') r.stop(); };
      r.onstop = () => {
        stream.current?.getTracks().forEach((track) => track.stop());
        meter.current?.close();
        meter.current = null;
        if (dropped.current) return;
        setState('idle');
        if (!parts.length) return setError(t(broke ? 'The microphone could not start. If you are on a call, end it first. Then try again.' : 'Nothing was recorded. Try again, and speak close to the phone.'));
        onDone(new Blob(parts, { type: r.mimeType || parts[0]!.type }), (Date.now() - began) / 1000);
      };
      rec.current = r;
      setAt(0);
      setLevels([]);
      meter.current = listenTo(s);
      setState('on');
    } catch (e) {
      s?.getTracks().forEach((track) => track.stop());
      setError(t(whyNoMic(e)));
    }
  };

  return (
    <div ref={box} className="recorder" data-on={state === 'on'}>
      {state === 'on' && (
        <svg className="speaking" viewBox={`0 0 ${COLUMNS * 8} 88`} aria-hidden="true">
          <path d={dotsPath([...Array<number>(COLUMNS - levels.length).fill(0), ...levels], 11, 2.7)} />
        </svg>
      )}
      <span role="status">{state === 'on' ? t('{n} seconds left', { n: Math.max(0, Math.ceil(seconds - at)) }) : label}</span>
      <button type="button" className="record" onClick={() => (state === 'on' ? finish() : void begin())} aria-label={state === 'on' ? t('Stop recording') : label}>
        <Icon name={state === 'on' ? 'stop' : 'mic'} size={34} />
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
