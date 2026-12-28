'use client';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { firstLang, isLang, localeOf, questionIn, say, translate, type Key, type Lang, type Vars } from '@/lib/words';

const KEY = 'thulir:language';
let current: Lang | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** What this person chose, or the phone's own language until they do. */
export function getLang(): Lang {
  if (current) return current;
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    /* Private browsing: fall back to the phone's language. */
  }
  return (current = isLang(saved) ? saved : firstLang(navigator.languages ?? []));
}
export function setLang(lang: Lang) {
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* Private browsing: kept until the page closes. */
  }
  listeners.forEach((fn) => fn());
}
/** Whether they have chosen, rather than been given the phone's language. */
export const hasChosenLang = () => {
  try {
    return isLang(localStorage.getItem(KEY));
  } catch {
    return false;
  }
};

/** Every screen reads its words through this, and changes at once when the language does. */
export function useWords() {
  // The server cannot know the phone's language, so the first paint is English.
  const lang = useSyncExternalStore<Lang>(subscribe, getLang, () => 'en');
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return useMemo(() => ({
    lang,
    t: (key: Key, vars?: Vars) => say(lang, key, vars),
    /** For a sentence that came from the server in English. */
    tr: (message: string) => translate(lang, message),
    /** A question to ask someone, in this language when it is one of our own. */
    ask: (question: string) => questionIn(lang, question),
    /** "7:10 in the evening", as this language says it. */
    time: (time: string) => {
      const [clock, ...part] = time.split(' ');
      return say(lang, `{clock} ${part.join(' ')}` as Key, { clock: clock! });
    },
    /** A calendar day such as 2026-12-27, written the way this language does. */
    date: (day: string) => new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`)),
  }), [lang]);
}
