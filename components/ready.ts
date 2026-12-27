'use client';
import { useEffect } from 'react';

/** What the page is still waiting for. The splash stays up until nothing is left. */
const waiting = new Set<object>();
const listeners = new Set<() => void>();

/** Keeps the splash up while `on`, but never longer than `most` milliseconds. */
export function useWait(on: boolean, most = 12_000) {
  useEffect(() => {
    if (!on) return;
    const me = {};
    waiting.add(me);
    const done = () => {
      if (waiting.delete(me)) listeners.forEach((f) => f());
    };
    const t = setTimeout(done, most);
    return () => {
      clearTimeout(t);
      done();
    };
  }, [on, most]);
}

/** Calls back once, when nothing has been waiting for a moment. */
export function whenReady(then: () => void) {
  let t: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    clearTimeout(t);
    // What has just arrived may be about to show something that loads in turn, such as the plant.
    t = setTimeout(() => {
      if (waiting.size) return;
      stop();
      then();
    }, 60);
  };
  const stop = () => {
    clearTimeout(t);
    listeners.delete(check);
  };
  listeners.add(check);
  check();
  return stop;
}
