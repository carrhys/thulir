'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { COLOURS } from '@/lib/colours';
import { FlowerArt, paintedHouse } from './PlantArt';

export function Icon({ name }: { name: 'close' | 'people' | 'back' | 'mic' | 'stop' | 'sound' }) {
  const d = {
    close: 'M6 6l12 12M18 6L6 18',
    people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.4-4 3-6 6.5-6s6.100 2 6.500 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2 .8 3.200 2.600 3.500 5.500',
    back: 'M15 5l-7 7 7 7',
    mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5.500 11.500a6.500 6.500 0 0013 0M12 18v3',
    stop: 'M7 7h10v10H7z',
    sound: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11',
  }[name];
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill={name === 'stop' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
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
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="round" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** White rice-flour lines round a row of dots, drawn as if on the floor. */
export function Kolam() {
  const rows = [
    { y: 18, step: 46, h: 11, r: 2.4 },
    { y: 44, step: 62, h: 15, r: 3.2 },
    { y: 78, step: 84, h: 20, r: 4.2 },
  ];
  return (
    <svg className="kolam" viewBox="-400 0 800 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {rows.map(({ y, step, h, r }) =>
        Array.from({ length: Math.ceil(860 / step) + 1 }, (_, i) => {
          const x = (i - Math.round(430 / step)) * step;
          const w = step / 2;
          return (
            <g key={`${y}${i}`} fill="none" stroke="#fff3e4" strokeWidth={r * 0.8}>
              <path d={`M${x - w} ${y}Q${x} ${y - h * 1.7} ${x + w} ${y}Q${x} ${y + h * 1.7} ${x - w} ${y}`} />
              <ellipse cx={x} cy={y} rx={r} ry={r * 0.6} fill="#fff3e4" stroke="none" />
            </g>
          );
        }),
      )}
    </svg>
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
  return (
    <fieldset>
      <legend>Your flower</legend>
      <div className="swatches">
        {COLOURS.filter((c) => !taken.includes(c.id)).map((c) => (
          <label key={c.id} className="swatch">
            <input type="radio" name="colour" checked={value === c.id} onChange={() => onChange(c.id)} />
            <FlowerIcon colours={[c.hex]} />
            {c.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Recorder({ seconds = 20, onDone, label }: { seconds?: number; onDone: (audio: Blob) => void; label: string }) {
  const [state, setState] = useState<'idle' | 'on'>('idle');
  const [at, setAt] = useState(0);
  const [error, setError] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const dropped = useRef(false);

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
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 48_000 });
      const parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        s.getTracks().forEach((t) => t.stop());
        if (dropped.current) return;
        setState('idle');
        onDone(new Blob(parts, { type: r.mimeType }));
      };
      rec.current = r;
      setAt(0);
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
        aria-label={state === 'on' ? 'Stop recording' : label}
      >
        <Icon name={state === 'on' ? 'stop' : 'mic'} />
      </button>
      <span role="status">{state === 'on' ? `${Math.max(0, Math.ceil(seconds - at))} seconds left` : label}</span>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
