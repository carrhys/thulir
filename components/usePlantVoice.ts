'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Say } from '@/lib/moods';

const STEP = 0.04;
/** How loud each moment is, so the mouth can follow. The sound itself plays from an ordinary audio element, which a silenced iPhone still lets through. */
async function shape(url: string): Promise<number[]> {
  const data = await (await fetch(url)).arrayBuffer();
  const sound = await new OfflineAudioContext(1, 1, 44_100).decodeAudioData(data);
  const wave = sound.getChannelData(0), size = Math.floor(sound.sampleRate * STEP);
  const loud = Array.from({ length: Math.ceil(wave.length / size) }, (_, i) => {
    let sum = 0;
    for (let j = i * size; j < Math.min(wave.length, (i + 1) * size); j += 4) sum += wave[j]! ** 2;
    return Math.sqrt((sum * 4) / size);
  });
  const top = Math.max(...loud, 0.001);
  return loud.map((x) => Math.min(1, (x / top) * 1.25));
}

/** Plays what the plant is saying, only when asked. A second tap stops it. */
export function usePlantVoice(loudness: { current: ((level: number) => void) | null }) {
  const [speaking, setSpeaking] = useState(false);
  const [failed, setFailed] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const stop = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    loudness.current?.(0);
    setSpeaking(false);
  }, [loudness]);
  useEffect(() => stop, [stop]);

  const speak = useCallback((say: Say) => {
    if (audio.current) return stop();
    const url = `/voice/${say.id}.${say.tongue}.mp3`;
    const a = new Audio(url);
    audio.current = a;
    let mouth: number[] | null = null;
    setFailed(false);
    setSpeaking(true);
    // The sound starts within the tap, because phones refuse it later. The mouth joins in when it can.
    a.play().catch(() => {
      if (audio.current !== a) return;
      stop();
      setFailed(true);
    });
    shape(url).then((m) => (mouth = m), () => {});
    a.onended = () => audio.current === a && stop();
    const follow = () => {
      if (audio.current !== a) return;
      loudness.current?.(a.currentTime > 0 ? (mouth?.[Math.floor(a.currentTime / STEP)] ?? 0.3 + 0.3 * Math.sin(a.currentTime * 24)) : 0);
      requestAnimationFrame(follow);
    };
    follow();
  }, [loudness, stop]);
  return { speaking, failed, speak, stop };
}
