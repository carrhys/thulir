import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../lib/languages';
import { storyteller } from '../lib/voices';

describe('storytellers', () => {
  // A voice made for another language is accepted by Sarvam, so a gap here would go unnoticed.
  it.each(LANGUAGES.map((l) => l.code))('has one made for %s', (code) => {
    expect(storyteller(code)).toContain(`_${code === 'od-IN' ? 'or' : code.split('-')[0]}_`);
  });
  it('falls back to English', () => expect(storyteller('ur-IN')).toBe(storyteller('en-IN')));
});
