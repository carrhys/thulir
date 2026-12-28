'use client';
import { useId, useMemo, useRef, useState, type Ref } from 'react';
import { paint } from '@/lib/colours';
import { useWords } from './language';
import { Icon } from './ui';

const STEP = 8;
const ROWS = 7;

/** Columns of dots, like the dots a kolam is drawn around. `heights` run from 0 to 1. */
export function dotsPath(heights: number[], rows = ROWS, r = 2.6) {
  let d = '';
  heights.forEach((h, i) => {
    const n = Math.round(Math.max(0, Math.min(1, h)) * ((rows - 1) / 2));
    for (let k = -n; k <= n; k++) d += `M${i * STEP + STEP / 2 - r} ${(rows * STEP) / 2 + k * STEP}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  });
  return d;
}

/** Each recording keeps its own pattern. It marks the place in the recording and is not a measurement of it. */
function pattern(of: string, columns: number) {
  let x = 7;
  for (const c of of) x = (x * 31 + c.charCodeAt(0)) % 2147483647;
  const phase = x % 7;
  return Array.from({ length: columns }, (_, i) => {
    x = (x * 16807) % 2147483647;
    return (0.35 + 0.65 * Math.abs(Math.sin(i * 0.47 + phase))) * (0.45 + (0.55 * x) / 2147483647);
  });
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function Player({ src, label, colour, seconds, preload = 'metadata', audioRef, onPlay }: {
  src: string;
  /** What is being heard, such as "Voice note from Appa". */
  label: string;
  /** The flower colour of the person speaking. Leave it out for a computer voice. */
  colour?: string;
  /** How long it is, where that is known before the sound has loaded. */
  seconds?: number | null;
  preload?: 'none' | 'metadata';
  audioRef?: Ref<HTMLAudioElement>;
  onPlay?: () => void;
}) {
  const { t } = useWords();
  const el = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [long, setLong] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const id = useId();
  const dots = useMemo(() => dotsPath(pattern(id + label, 28)), [id, label]);
  // A fresh recording does not know its own length in some browsers.
  const total = long ?? seconds ?? 0;
  const share = total ? Math.min(1, at / total) : 0;
  const started = on || at > 0;

  const measure = (a: HTMLAudioElement) => Number.isFinite(a.duration) && a.duration > 0 && setLong(a.duration);
  const toggle = () => {
    const a = el.current!;
    if (!a.paused) return a.pause();
    setFailed(false);
    if (a.error) a.load();
    a.play().catch((e: Error) => e.name !== 'AbortError' && setFailed(true));
  };
  return (
    <div className="player" style={colour ? (paint(colour) as React.CSSProperties) : undefined}>
      <div className="player-row">
        <button type="button" className="play" onClick={toggle} aria-label={t(on ? 'Pause: {label}' : 'Play: {label}', { label })}>
          <Icon name={on ? 'pause' : 'play'} />
        </button>
        <div className="dots">
          <svg viewBox={`0 0 ${28 * STEP} ${ROWS * STEP}`} aria-hidden="true">
            <path d={dots} opacity={started ? 0.35 : 1} />
          </svg>
          {started && <svg viewBox={`0 0 ${28 * STEP} ${ROWS * STEP}`} aria-hidden="true" style={{ clipPath: `inset(0 ${100 - share * 100}% 0 0)` }}><path d={dots} /></svg>}
          <input type="range" min={0} max={total || 1} step={0.1} value={Math.min(at, total || 1)} disabled={!total}
            aria-label={t('Place in: {label}', { label })} aria-valuetext={t('{at} of {all}', { at: clock(at), all: clock(total) })}
            onChange={(e) => { const to = Number(e.target.value); setAt(to); el.current!.currentTime = to; }} />
        </div>
        <span className="time">{started ? clock(at) : total ? clock(total) : ''}</span>
      </div>
      {failed && <p className="error" role="alert">{t('This could not play. Check your connection and tap play again.')}</p>}
      <audio
        ref={(a) => {
          el.current = a;
          if (typeof audioRef === 'function') audioRef(a);
          else if (audioRef) audioRef.current = a;
        }}
        src={src} preload={preload} aria-label={label}
        onLoadedMetadata={(e) => measure(e.currentTarget)} onDurationChange={(e) => measure(e.currentTarget)}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onPlay={(e) => {
          setOn(true);
          // One voice at a time.
          for (const other of document.querySelectorAll('audio')) if (other !== e.currentTarget) other.pause();
          onPlay?.();
        }}
        onPause={() => setOn(false)}
        onEnded={() => { setOn(false); setAt(0); }}
        onError={() => on && setFailed(true)}
      />
    </div>
  );
}
