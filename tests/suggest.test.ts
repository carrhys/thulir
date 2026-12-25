import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readReply, suggest } from '../lib/sarvam';

const NOTE = 'Appa said the jasmine near the gate has started flowering.';
const replies = (...texts: string[]) => {
  const fetch = vi.fn(async () => Response.json({ choices: [{ finish_reason: 'stop', message: { content: texts.shift() ?? '' } }] }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
beforeEach(() => {
  vi.stubEnv('SARVAM_API_KEY', 'test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const run = (answer: string | null = null) => suggest({ note: NOTE, answer, about: 'Appa' });

test('reads the two lines, with or without blank lines around them', () => {
  expect(readReply('\nWORDS: the jasmine\nASK: How is it?\n')).toEqual({ words: 'the jasmine', ask: 'How is it?' });
  expect(readReply('WORDS: none\nASK: What else?')).toEqual({ words: null, ask: 'What else?' });
  expect(readReply('Here is a poem')).toBeNull();
});
test('a question whose quote is in the note is shown with it', async () => {
  replies('WORDS: the jasmine near the gate\nASK: How are the flowers?');
  expect(await run()).toEqual({ kind: 'specific', question: 'How are the flowers?', sourceWords: 'the jasmine near the gate', sample: false });
});
test('a made-up quote is never shown, nor the question built on it', async () => {
  replies('WORDS: the new mango tree\nASK: How is the mango tree?');
  const s = await run();
  expect(s.kind).toBe('follow_up');
  expect(s.question).not.toContain('mango');
});
test('an unusable reply is tried once more', async () => {
  const fetch = replies('', 'WORDS: the jasmine\nASK: How is it?');
  expect((await run()).kind).toBe('specific');
  expect(fetch).toHaveBeenCalledTimes(2);
});
test('a thin note gets one follow-up, then a general question', async () => {
  replies('WORDS: none\nASK: What else did he say?', 'WORDS: none\nASK: Anything more?');
  expect(await run()).toMatchObject({ kind: 'follow_up', question: 'What else did he say?' });
  expect(await run('Not much')).toMatchObject({ kind: 'general', sourceWords: null });
});
