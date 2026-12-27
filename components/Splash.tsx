'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { KOLAM, LATIN, THULIR } from './kolam-shape';
import { useWords } from './language';
import { whenReady } from './ready';

const LOBES = 16;
/** One dot in every cell of the kolam, as they are laid down before the line is drawn. */
const DOTS = Array.from({ length: LOBES * 2 }, (_, i) =>
  (i % 2 ? [0.25, -0.65] : [0.65, -0.25]).map((k) => {
    const a = (i / LOBES) * Math.PI, r = 292 + 150 * k;
    return [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)] as const;
  })).flat();

/** A kolam that draws itself in one unbroken line, with a sprout coming up in the middle. */
export function KolamArt() {
  return (
    <svg className="kolam" viewBox="-460 -460 920 920" aria-hidden="true">
      <g className="kolam-dots">{DOTS.map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="6.5" />)}</g>
      <path className="kolam-line" d={KOLAM} pathLength={1} />
      <path className="kolam-glint" d={KOLAM} pathLength={1} />
      <g className="sprout">
        <path className="sprout-stem" d="M0 78C-4 44 4 18 0 -8" pathLength={1} />
        <path className="sprout-leaf" d="M0 -6C-12 -50 -52 -72 -96 -64C-88 -22 -48 4 0 -6Z" />
        <path className="sprout-leaf right" d="M0 -8C6 -56 42 -90 92 -92C94 -44 54 -4 0 -8Z" />
      </g>
    </svg>
  );
}

/** Not shown for its own sake: it leaves as soon as the page behind it is ready. This only stops it from being a flicker. */
const LEAST = 650;

/**
 * The first thing on screen. It is part of the page the server sends and moves by CSS
 * alone, so it is there before any script or font. If the scripts never arrive, CSS takes it away.
 */
export function Splash() {
  const [phase, setPhase] = useState<'up' | 'leaving' | 'gone'>('up');
  /** How far down the plant's floor is, when there is one to lie on. */
  const [drop, setDrop] = useState<number | null>(null);
  const { t: say } = useWords();
  const [across, setAcross] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const stop = whenReady(() => {
      const painted = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now();
      t = setTimeout(() => {
        // With the plant behind it, the kolam lies down on the plant's own floor.
        const floor = document.querySelector(".scene[data-mode='live']")?.getBoundingClientRect();
        const mine = box.current?.querySelector('.kolam')?.getBoundingClientRect();
        if (floor && mine) {
          setDrop(floor.top + floor.height * 0.87 - (mine.top + mine.height / 2));
          setAcross(floor.left + floor.width / 2 - (mine.left + mine.width / 2));
        }
        setPhase('leaving');
        t = setTimeout(() => setPhase('gone'), 750);
      }, Math.max(0, painted + LEAST - performance.now()));
    });
    return () => {
      stop();
      clearTimeout(t);
    };
  }, []);
  if (phase === 'gone') return null;
  return (
    <div ref={box} className="splash" data-phase={phase} data-floor={drop !== null || undefined} data-testid="splash"
      style={{ '--drop': `${drop ?? 0}px`, '--across': `${across}px` } as CSSProperties}>
      <KolamArt />
      <svg className="splash-word" viewBox="-4 -94 354 208" role="img" aria-label="Thulir">
        <path d={THULIR} />
        <path d={LATIN} transform="translate(105 108) scale(.45)" />
      </svg>
      <p className="splash-slow" aria-hidden="true">{say('Your connection is slow. Still opening.')}</p>
    </div>
  );
}

/** The same picture inside the app, while a plant is fetched. */
export function Opening({ children }: { children: string }) {
  return (
    <main className="opening">
      <KolamArt />
      <p role="status">{children}</p>
    </main>
  );
}
