/** The languages a story can be heard in: every one Bulbul can speak. `own` is the name in its own script. */
export const LANGUAGES = [
  { code: 'ta-IN', name: 'Tamil', own: 'தமிழ்', script: 'Tamil' },
  { code: 'hi-IN', name: 'Hindi', own: 'हिन्दी', script: 'Devanagari' },
  { code: 'en-IN', name: 'English', own: 'English', script: 'Latin' },
  { code: 'te-IN', name: 'Telugu', own: 'తెలుగు', script: 'Telugu' },
  { code: 'ml-IN', name: 'Malayalam', own: 'മലയാളം', script: 'Malayalam' },
  { code: 'kn-IN', name: 'Kannada', own: 'ಕನ್ನಡ', script: 'Kannada' },
  { code: 'bn-IN', name: 'Bengali', own: 'বাংলা', script: 'Bengali' },
  { code: 'mr-IN', name: 'Marathi', own: 'मराठी', script: 'Devanagari' },
  { code: 'gu-IN', name: 'Gujarati', own: 'ગુજરાતી', script: 'Gujarati' },
  { code: 'pa-IN', name: 'Punjabi', own: 'ਪੰਜਾਬੀ', script: 'Gurmukhi' },
  { code: 'od-IN', name: 'Odia', own: 'ଓଡ଼ିଆ', script: 'Oriya' },
] as const;

export const languageOf = (code: string) => LANGUAGES.find((l) => l.code === code) ?? null;

/** Saaras hears more languages than Bulbul speaks, so some codes are not in the list above. */
export function languageName(code: string): string {
  const known = languageOf(code);
  if (known) return known.name;
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code.split('-')[0]!) ?? 'their language';
  } catch {
    return 'their language';
  }
}

/** Typed words do not come with a language, but their script nearly always gives it away. */
export function guessLanguage(text: string): string {
  return LANGUAGES.find((l) => l.script !== 'Latin' && new RegExp(`\\p{Script=${l.script}}`, 'u').test(text))?.code ?? 'en-IN';
}

/** Is most of this text in the script that language is written in? */
export function looksLike(text: string, code: string): boolean {
  const l = languageOf(code);
  if (!l) return true;
  const letters = text.match(/\p{L}/gu) ?? [];
  const right = letters.filter((c) => new RegExp(`\\p{Script=${l.script}}`, 'u').test(c));
  return letters.length > 0 && right.length / letters.length > 0.6;
}
