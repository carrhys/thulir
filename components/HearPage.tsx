'use client';
import { useEffect, useRef, useState } from 'react';
import { SPOKEN } from '@/lib/words/spoken';
import { useWords } from './language';
import { Icon } from './ui';

/** Says what a page is for, out loud. If Bulbul cannot be reached, the phone's own voice says it. */
export function HearPage({ page }: { page: keyof typeof SPOKEN }) {
  const { lang, t } = useWords();
  const audio = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const stop = () => {
    audio.current?.pause();
    audio.current = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    setOn(false);
  };
  // A new language, or leaving the page, ends the old one.
  useEffect(() => stop, [lang]);
  const phoneVoice = () => {
    const voice = 'speechSynthesis' in window ? speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) : undefined;
    if (!voice) { setOn(false); setFailed(true); return; }
    const said = new SpeechSynthesisUtterance(SPOKEN[page][lang]);
    said.voice = voice;
    said.lang = voice.lang;
    said.rate = 0.9;
    said.onend = said.onerror = () => setOn(false);
    speechSynthesis.speak(said);
  };
  const start = () => {
    setFailed(false);
    setOn(true);
    for (const other of document.querySelectorAll('audio')) other.pause();
    const a = new Audio(`/api/spoken/${page}/${lang}`);
    audio.current = a;
    const still = () => audio.current === a;
    a.onended = () => still() && setOn(false);
    let gone = false;
    const lost = () => { if (still() && !gone) { gone = true; phoneVoice(); } };
    a.onerror = lost;
    a.play().catch((e: Error) => e.name !== 'AbortError' && lost());
  };
  return (
    <>
      <button type="button" className="btn line" onClick={on ? stop : start}><Icon name={on ? 'stop' : 'sound'} />{t(on ? 'Stop' : page === 'guide' ? 'Hear how it works' : 'Hear what this is')}</button>
      {failed && <p className="error" role="alert">{t(page === 'guide' ? 'This could not be read aloud just now. The words are below.' : 'This could not be read aloud. Ask the person who sent it to help.')}</p>}
    </>
  );
}
