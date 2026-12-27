'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { COLOURS } from '@/lib/colours';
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

export function FlowerIcon({ colours, special = false, open = true }: { colours: string[]; special?: boolean; open?: boolean }) {
  return (
    <svg viewBox="-36 -36 72 72" aria-hidden="true">
      <g transform={open ? undefined : 'translate(0 10)'}>
        <FlowerArt x={0} y={0} turn={-90} size={1} colours={colours} special={special} openness={open ? 1 : 0} dryness={0} look={paintedHouse} />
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
      if (s >= seconds) rec.current?.stop();
    }, 100);
    return () => clearInterval(timer);
  }, [state, seconds]);

  const begin = async () => {
    setError('');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (dropped.current) return s.getTracks().forEach((t) => t.stop());
      stream.current = s;
      // AAC first: every phone can play it, and the listener may have a different one.
      const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 48_000 });
      const parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        s.getTracks().forEach((t) => t.stop());
        meter.current?.close();
        meter.current = null;
        if (dropped.current) return;
        setState('idle');
        onDone(new Blob(parts, { type: r.mimeType }), (Date.now() - began) / 1000);
      };
      rec.current = r;
      setAt(0);
      setLevels([]);
      meter.current = listenTo(s);
      const began = Date.now();
      r.start();
      setState('on');
    } catch {
      setError(t('The microphone is off for this page. Allow it in your browser settings, or type instead.'));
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
      <button type="button" className="record" onClick={() => (state === 'on' ? rec.current?.stop() : void begin())} aria-label={state === 'on' ? t('Stop recording') : label}>
        <Icon name={state === 'on' ? 'stop' : 'mic'} size={34} />
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
