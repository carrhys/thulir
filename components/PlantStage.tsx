'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTween } from './client';
import { useWait } from './ready';
import { PlantArt } from './PlantArt';
import type { PlantScene, SceneInput, Splash, Touched } from './plant3d/scene';

const FLAT = {
  fresh: { droop: 0, dryness: 0 },
  asleep: { droop: 0.4, dryness: 0 },
  faded: { droop: 0.58, dryness: 0.45 },
  dry: { droop: 0.85, dryness: 1 },
};

/**
 * The plant in 3D. A drawn plant stands in while the scene loads, and stays
 * where WebGL is missing or the phone drops it.
 */
export function PlantStage({ title, describe, splash, onTouch, loudness, ...input }: SceneInput & {
  title: string;
  /** Words to show beside whatever was touched. */
  describe?: (t: Touched) => string | null;
  /** Change `n` to play an effect. */
  splash?: { kind: Splash; n: number } | null;
  onTouch?: (t: Touched) => void;
  /** Is given a function that says how loudly the plant is speaking. */
  loudness?: { current: ((level: number) => void) | null };
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<PlantScene | null>(null);
  const latest = useRef({ input, describe, onTouch });
  latest.current = { input, describe, onTouch };
  const [mode, setMode] = useState<'loading' | 'live' | 'flat'>('loading');
  // A slow phone shows the drawn plant rather than a longer wait.
  useWait(mode === 'loading', 3000);
  const [tag, setTag] = useState<{ text: string; x: number; y: number; n: number } | null>(null);

  useEffect(() => {
    let gone = false;
    void import('./plant3d/scene')
      .then(({ PlantScene }) => {
        if (gone || !canvas.current) return;
        scene.current = new PlantScene(
          canvas.current,
          latest.current.input,
          {
            ready: () => setMode('live'),
            lost: () => setMode('flat'),
            touch: (t, at) => {
              latest.current.onTouch?.(t);
              const text = latest.current.describe?.(t);
              if (text) setTag((old) => ({ text, ...at, n: (old?.n ?? 0) + 1 }));
            },
          },
          matchMedia('(prefers-reduced-motion: reduce)').matches,
        );
      })
      .catch(() => !gone && setMode('flat'));
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (!loudness) return;
    loudness.current = (level) => scene.current?.speak(level);
    return () => {
      loudness.current = null;
    };
  }, [loudness]);

  const key = JSON.stringify(input);
  useEffect(() => {
    scene.current?.update(latest.current.input);
  }, [key]);
  const played = useRef(splash?.n);
  useEffect(() => {
    if (!splash || splash.n === played.current) return;
    played.current = splash.n;
    scene.current?.splash(splash.kind);
  }, [splash]);
  useEffect(() => {
    if (!tag) return;
    const t = setTimeout(() => setTag(null), 2600);
    return () => clearTimeout(t);
  }, [tag]);

  return (
    <div className="scene" data-mode={mode}>
      {mode !== 'live' && <Flat title={title} {...input} />}
      <canvas ref={canvas} role="img" aria-label={title} hidden={mode === 'flat'} />
      {tag && <span key={tag.n} className="tag" style={{ left: `clamp(80px, ${tag.x}px, calc(100% - 80px))`, top: Math.max(56, tag.y - 26) }} role="status">{tag.text}</span>}
    </div>
  );
}

function Flat({ title, branches, blooms, stage, mood, flowersShown }: SceneInput & { title: string }) {
  const target = useMemo(
    () => ({ ...FLAT[stage], bloom: flowersShown ? 1 : 0, ...Object.fromEntries(branches.map((b) => [`l${b.memberId}`, b.leaves])) }),
    [stage, flowersShown, branches],
  ) as Record<string, number>;
  const n = useTween(target);
  return (
    <div className="stage">
      <PlantArt title={title} mood={mood} droop={n.droop!} dryness={n.dryness!} bloom={n.bloom!} blooms={blooms}
        branches={branches.map((b) => ({ ...b, leaves: n[`l${b.memberId}`] ?? 0 }))} />
    </div>
  );
}
