'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWords } from './language';
import { useWait } from './ready';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T>(path: string, body?: object | FormData): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: body ? 'POST' : 'GET',
      ...(body instanceof FormData
        ? { body }
        : body
          ? { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }
          : {}),
    });
  } catch {
    throw new ApiError('You seem to be offline. Check your connection and try again.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Try again.', res.status);
  return data as T;
}

/** Fetches, then keeps checking while the page is visible so both phones stay in step. */
export function useLive<T>(path: string, every = 3000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const { tr } = useWords();
  const latest = useRef(0);
  useWait(!data && !error);
  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const next = await api<T>(path);
      if (mine === latest.current) {
        setData(next);
        setError(null);
      }
    } catch (e) {
      if (mine === latest.current) setError(e as ApiError);
    }
  }, [path]);
  useEffect(() => {
    void refresh();
    const tick = () => document.visibilityState === 'visible' && void refresh();
    const t = setInterval(tick, every);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh, every]);
  const shown = useMemo(() => error && new ApiError(tr(error.message), error.status), [error, tr]);
  return { data, error: shown, refresh };
}

/** Moves a set of named numbers toward their targets. New names start at 0. */
export function useTween(target: Record<string, number>, ms = 1300): Record<string, number> {
  const [now, setNow] = useState(target);
  const from = useRef(target);
  const live = useRef(target);
  const key = JSON.stringify(target);
  useEffect(() => {
    const goal: Record<string, number> = JSON.parse(key);
    from.current = live.current;
    const same = Object.entries(goal).every(([k, v]) => (from.current[k] ?? 0) === v);
    if (same || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      live.current = goal;
      setNow(goal);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / ms));
      const eased = 1 - (1 - p) ** 3;
      live.current = Object.fromEntries(
        Object.entries(goal).map(([k, v]) => {
          const a = from.current[k] ?? 0;
          return [k, p === 1 ? v : a + (v - a) * eased];
        }),
      );
      setNow(live.current);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key, ms]);
  return now;
}

/** Runs one action at a time and keeps its error message for display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { tr } = useWords();
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error: tr(error), run, setError };
}

const store = {
  get(key: string) {
    try {
      return localStorage.getItem(key) ?? '';
    } catch {
      return '';
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Private browsing: the value is simply not remembered. */
    }
  },
};
/** Who the introduction was tried with, for the form that follows. It stays out of the address, and so out of server logs. */
export const meant = {
  get: () => store.get('thulir:meant'),
  set: (name: string) => store.set('thulir:meant', name),
};
export const skipped = {
  has: (key: string) => store.get(`thulir:skip:${key}`) === '1',
  add: (key: string) => store.set(`thulir:skip:${key}`, '1'),
};

/** The day as this phone sees it, such as 2026-12-27. */
export const phoneDay = (at = new Date()) => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
/** Who was just called, kept for the rest of the day because phones often reload a page after a long call. */
export const pendingCall = {
  get(plantId: string): string | null {
    const [day, who] = store.get(`thulir:called:${plantId}`).split(' ');
    return day === phoneDay() && who ? who : null;
  },
  set: (plantId: string, who: string | null) => store.set(`thulir:called:${plantId}`, who ? `${phoneDay()} ${who}` : ''),
};

/** Digits with a country code. Ten digits are taken as an Indian number. */
export function dialable(raw: string): string | null {
  const plus = raw.trim().startsWith('+');
  let d = raw.replace(/\D/g, '');
  if (!plus && d.startsWith('00')) d = d.slice(2);
  else if (!plus && d.length === 11 && d.startsWith('0')) d = `91${d.slice(1)}`;
  else if (!plus && d.length === 10) d = `91${d}`;
  return d.length >= 10 && d.length <= 15 ? d : null;
}

/** The ways to reach one person. Kept on this device, and never sent to the server. */
export interface Ways {
  phone: string;
  whatsapp: string;
  telegram: string;
  email: string;
  link: string;
}
const NO_WAYS: Ways = { phone: '', whatsapp: '', telegram: '', email: '', link: '' };
export const contacts = {
  get(memberId: string): Ways {
    try {
      const saved = JSON.parse(store.get(`thulir:ways:${memberId}`) || 'null');
      if (saved) return { ...NO_WAYS, ...saved };
    } catch {
      /* Unreadable: start again. */
    }
    // Numbers saved before there were other ways.
    return { ...NO_WAYS, phone: store.get(`thulir:phone:${memberId}`) };
  },
  set: (memberId: string, w: Ways) => store.set(`thulir:ways:${memberId}`, JSON.stringify(w)),
};

const handle = (raw: string, shape: RegExp) => {
  const h = raw.trim().replace(/^@/, '');
  return shape.test(h) ? h : null;
};
export const whatsappName = (raw: string) => handle(raw, /^(?!www\.)(?=.*[a-z])[a-z0-9._]{3,35}$/i);
export const telegramName = (raw: string) =>
  handle(raw.trim().replace(/^(https?:\/\/)?(t|telegram)\.me\//i, ''), /^[a-z][a-z0-9_]{3,31}$/i);
export const emailAddress = (raw: string) => (/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(raw.trim()) ? raw.trim() : null);
/** Only https links, so a saved link can never run code here. */
export function webLink(raw: string): URL | null {
  const s = raw.trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    return u.protocol === 'https:' && u.hostname.includes('.') ? u : null;
  } catch {
    return null;
  }
}

interface Picked {
  tel?: string[];
  email?: string[];
}
interface Picker {
  select(what: string[], options: { multiple: boolean }): Promise<Picked[]>;
}
/** The phone's own contact list. The person picks one entry; the rest is never visible to us. */
export const phoneContacts = () =>
  (typeof navigator !== 'undefined' && (navigator as unknown as { contacts?: Partial<Picker> }).contacts?.select
    ? (navigator as unknown as { contacts: Picker }).contacts
    : null);
