import type { Db } from './db';
import { UserError } from './errors';
import { readStory, sarvamIsLive } from './sarvam';
import { one } from './service';
import { isLang } from './words';
import { SPOKEN } from './words/spoken';
import { storyteller } from './voices';

const mark = (s: string) => [...s].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 2147483647, 7).toString(36);

export async function spokenPage(db: Db, page: string, lang: string): Promise<{ bytes: Uint8Array; type: string }> {
  if (!Object.hasOwn(SPOKEN, page) || !isLang(lang)) throw new UserError('Not found.', 404);
  const words = SPOKEN[page as keyof typeof SPOKEN][lang];
  // Changed words, or a new voice, are recorded again.
  const key = `spoken:${page}:${lang}:${mark(storyteller(`${lang}-IN`) + words)}`;
  const kept = await one<{ value: string }>(db, 'select value from settings where key = $1', [key]);
  if (kept) return { bytes: Buffer.from(kept.value, 'base64'), type: 'audio/mpeg' };
  if (!sarvamIsLive()) throw new UserError('Sample mode. Sarvam is not connected, so nothing can be read aloud here.', 503);
  const audio = (await readStory(words, `${lang}-IN`))!;
  await db.query('insert into settings values ($1,$2) on conflict do nothing', [key, audio.toString('base64')]);
  return { bytes: audio, type: 'audio/mpeg' };
}
