'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { COLOURS } from '@/lib/colours';
import { FlowerArt, paintedHouse } from './PlantArt';
import { useWords } from './language';
import { sheetOpened } from './sheet-history';

export function Icon({ name, size = 24 }: { name: 'close' | 'people' | 'back' | 'mic' | 'stop' | 'sound' | 'call' | 'clock'; size?: number }) {
  const d = {
    close: 'M6 6l12 12M18 6L6 18',
    people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.4-4 3-6 6.5-6s6.1 2 6.5 6M16 4.500a3.5 3.5 0 010 6.500M18 14.500c2 .8 3.2 2.6 3.5 5.5',
    back: 'M15 5l-7 7 7 7',
    mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5.5 11.500a6.5 6.5 0 0013 0M12 18v3',
    call: 'M6.5 3.500h3l1.5 4.5-2 1.500a12 12 0 005.5 5.500l1.5-2 4.5 1.500v3a2.5 2.5 0 01-2.7 2.500C10.5 19.5 4.5 13.5 4 6.200A2.5 2.5 0 016.5 3.500z',
    clock: 'M12 3.500a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM12 7.500V12l3 2',
    stop: 'M7 7h10v10H7z',
    sound: 'M4 9.500v5h3.500L12 18.500v-13L7.5 9.500zM15.5 9a4 4 0 010 6M18 6.500a8 8 0 010 11',
  }[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={name === 'stop' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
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
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useWords();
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
            <p><strong>{recording ? t('Still recording.') : t('This is not saved yet.')}</strong> {t('Closing throws it away.')}</p>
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
  const [asking, setAsking] = useState(false);
  const { t } = useWords();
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

export function Recorder({ seconds = 20, onDone, label }: { seconds?: number; onDone: (audio: Blob, seconds: number) => void; label: string }) {
  const [state, setState] = useState<'idle' | 'on'>('idle');
  const [at, setAt] = useState(0);
  const { t, tr } = useWords();
  const [error, setError] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const dropped = useRef(false);
  const setRecording = useContext(Recording);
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
    };
  }, []);
  useEffect(() => {
    if (state !== 'on') return;
    const start = Date.now();
    const t = setInterval(() => {
      const s = (Date.now() - start) / 1000;
      setAt(s);
      if (s >= seconds) rec.current?.stop();
    }, 100);
    return () => clearInterval(t);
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
        if (dropped.current) return;
        setState('idle');
        onDone(new Blob(parts, { type: r.mimeType }), (Date.now() - began) / 1000);
      };
      rec.current = r;
      setAt(0);
      const began = Date.now();
      r.start();
      setState('on');
    } catch {
      setError('The microphone is off for this page. Allow it in your browser settings, or type instead.');
    }
  };

  return (
    <div className="recorder">
      <button
        type="button"
        className="record"
        style={{ '--p': `${Math.min(100, (at / seconds) * 100)}%` } as React.CSSProperties}
        onClick={() => (state === 'on' ? rec.current?.stop() : void begin())}
        aria-label={state === 'on' ? t('Stop recording') : label}
      >
        <Icon name={state === 'on' ? 'stop' : 'mic'} />
      </button>
      <span role="status">{state === 'on' ? t('{n} seconds left', { n: Math.max(0, Math.ceil(seconds - at)) }) : label}</span>
      {error && <p className="error" role="alert">{tr(error)}</p>}
    </div>
  );
}
