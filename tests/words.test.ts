import { expect, it } from 'vitest';
import { LANGS, PARTS, firstLang, translate, type Words } from '@/lib/words';

const SCRIPT = { ta: /[\u0B80-\u0BFF]/, hi: /[\u0900-\u097F]/ };
const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map(String).sort();

it('has every line in every language, in the right script, with nothing dropped or invented', () => {
  for (const [en, said] of Object.entries(PARTS as Words))
    for (const { code } of LANGS)
      if (code !== 'en') {
        expect(said[code], `${en} (${code})`).toMatch(SCRIPT[code]);
        for (const hole of holes(said[code])) expect(holes(en), `${en} (${code})`).toContain(hole);
        if (holes(en).includes('{name}')) expect(holes(said[code]), `${en} (${code})`).toContain('{name}');
      }
});

it('starts in the phone’s language when the app speaks it', () => {
  expect(firstLang(['en-IN', 'ta-IN'])).toBe('ta');
  expect(firstLang(['hi-IN', 'en-IN'])).toBe('hi');
  expect(firstLang(['fr-FR', 'en-GB'])).toBe('en');
});

it('translates what the server says, with the numbers kept, and leaves the unknown alone', () => {
  expect(translate('hi', 'Something went wrong. Try again.')).toMatch(SCRIPT.hi);
  expect(translate('ta', 'Keep your name under 30 characters.')).toContain('30');
  expect(translate('ta', 'Some new message.')).toBe('Some new message.');
  expect(translate('en', 'Enter your name.')).toBe('Enter your name.');
});
