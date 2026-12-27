'use client';
import { LANGS } from '@/lib/words';
import { setLang, useWords } from './language';

/** Each language is written in its own script, so it can be found by someone who reads only that one. */
export function LanguagePicker() {
  const { lang, t } = useWords();
  return (
    <div className="languages" role="group" aria-label={t('Language')}>
      {LANGS.map((l) => (
        <button key={l.code} type="button" lang={l.code} aria-pressed={lang === l.code} onClick={() => setLang(l.code)}>{l.own}</button>
      ))}
    </div>
  );
}
