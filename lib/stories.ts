import type { Db, Queryable } from './db';
import { UserError } from './errors';
import { guessLanguage, languageName, looksLike } from './languages';
import * as sarvam from './sarvam';
import { cleanText, id, one, open, spend, spendAiCall } from './service';

/**
 * Story Fruit: up to 30 seconds in someone's own voice and language, which the people they
 * choose can also hear in another. Only those people know it exists. It earns no leaves.
 */
export const STORY_SECONDS = 30;
const MAX_AUDIO = 1_000_000;
const A_DAY = 8;
const PER_PLANT = 40;
/** All stories together, so the free database never fills up. */
const SPACE = 120_000_000;
const USED = `select (coalesce((select sum(octet_length(audio)) from stories), 0) + coalesce((select sum(octet_length(audio)) from story_versions), 0))::double precision as used`;

interface StoryRow {
  id: string;
  plant_id: string;
  member_id: string;
  title: string | null;
  words: string | null;
  language: string;
  audio_type: string | null;
  url: string | null;
  seconds: number | null;
  created_at: number;
}
interface VersionRow {
  language: string;
  words: string;
  question: string | null;
  source_words: string | null;
  by_hand: boolean;
  url: string | null;
  saved: boolean;
}
const COLUMNS = 's.id, s.plant_id, s.member_id, s.title, s.words, s.language, s.audio_type, s.url, s.seconds, s.created_at';
const VERSION = 'language, words, question, source_words, by_hand, url, audio is not null as saved';

/** A story told in English is offered in Tamil. Every other language is offered in English. */
const otherLanguage = (told: string) => (told === 'en-IN' ? 'ta-IN' : 'en-IN');
const shortTitle = (s: Pick<StoryRow, 'title' | 'words'>) => s.title ?? (s.words ? `${s.words.split(' ').slice(0, 4).join(' ')}…` : 'A story');

/** The stories this member told or was chosen to hear, newest first. */
export async function storiesFor(q: Queryable, plantId: string, me: string) {
  const rows = await q.query<StoryRow & { heard_at: number | null; hearers: string }>(
    `select ${COLUMNS}, h.heard_at,
       (select coalesce(json_agg(x.member_id), '[]')::text from story_hearers x where x.story_id = s.id) as hearers
     from stories s left join story_hearers h on h.story_id = s.id and h.member_id = $2
     where s.plant_id = $1 and (s.member_id = $2 or h.member_id is not null) order by s.created_at desc limit 40`, [plantId, me]);
  return rows.map((s) => ({
    id: s.id, by: s.member_id, title: shortTitle(s), language: languageName(s.language), seconds: s.seconds, at: s.created_at,
    mine: s.member_id === me,
    isNew: s.member_id !== me && s.heard_at === null,
    // Only the storyteller sees who was chosen. Whether they listened is told to nobody.
    hearers: s.member_id === me ? (JSON.parse(s.hearers) as string[]) : [],
  }));
}

async function find(q: Queryable, device: string | null, plantId: string, storyId: string) {
  const { me } = await open(q, plantId, device);
  const story = await one<StoryRow>(
    q,
    `select ${COLUMNS} from stories s where s.id = $1 and s.plant_id = $2
     and (s.member_id = $3 or exists (select 1 from story_hearers h where h.story_id = s.id and h.member_id = $3))`,
    [storyId, plantId, me.id]);
  if (!story) throw new UserError('This story is not here for you to hear.', 404);
  return { me, story };
}
async function findMine(q: Queryable, device: string, plantId: string, storyId: string) {
  const got = await find(q, device, plantId, storyId);
  if (got.story.member_id !== got.me.id) throw new UserError('Only the person who told this story can do that.', 403);
  return got;
}
const versionOf = (q: Queryable, s: StoryRow) =>
  one<VersionRow>(q, `select ${VERSION} from story_versions where story_id = $1 and language = $2`, [s.id, otherLanguage(s.language)]);
const tellerOf = async (q: Queryable, s: StoryRow) =>
  (await one<{ name: string | null }>(q, 'select name from members where id = $1', [s.member_id]))?.name ?? 'someone';

const showVersion = (s: StoryRow, v: VersionRow) => ({
  language: languageName(v.language), words: v.words, question: v.question, sourceWords: v.source_words, byHand: v.by_hand,
  audio: v.saved ? `/api/plants/${s.plant_id}/stories/${s.id}/reading` : v.url,
});
export type StoryVersion = ReturnType<typeof showVersion>;

/* ---------- Telling ---------- */

export async function addStory(
  db: Db, device: string, plantId: string, body: Record<string, unknown>, voice: { bytes: Uint8Array; type: string } | null,
) {
  if (!voice?.bytes.byteLength || !sarvam.isAudioType(voice.type)) throw new UserError('This recording could not be read. Record it again.');
  if (voice.bytes.byteLength > MAX_AUDIO) throw new UserError('That recording is too long. Keep a story to 30 seconds.');
  // The words can come later, so a story is never lost because writing it out failed.
  const words = typeof body.words === 'string' && body.words.trim() ? cleanText(body.words, 'the story', 1500) : null;
  const language = typeof body.language === 'string' && /^[a-z]{2,3}-IN$/.test(body.language) ? body.language : guessLanguage(words ?? '');
  let hearers: unknown;
  try {
    hearers = JSON.parse(String(body.hearers));
  } catch {
    hearers = null;
  }
  if (!Array.isArray(hearers) || !hearers.length) throw new UserError('Choose who can hear this story.');
  return db.tx(async (q) => {
    const { me } = await open(q, plantId, device, true);
    const chosen = await q.query<{ id: string }>(
      `select id from members where plant_id = $1 and status <> 'left' and id <> $2 and id = any($3)`, [plantId, me.id, (hearers as unknown[]).map(String)]);
    if (!chosen.length) throw new UserError('Choose who can hear this story.');
    const { n } = (await one<{ n: number }>(q, 'select count(*)::int as n from stories where plant_id = $1', [plantId]))!;
    if (n >= PER_PLANT) throw new UserError(`This plant is full: it holds ${PER_PLANT} stories. Remove one to make room.`, 409);
    if ((await one<{ used: number }>(q, USED))!.used + voice.bytes.byteLength > SPACE) throw new UserError('Thulir has no room for more stories right now. Try again later.', 507);
    await spend(q, `story:${device}`, A_DAY, 'That is enough stories for today. Come back tomorrow.');
    const story = id();
    const seconds = Number(body.seconds);
    await q.query(
      `insert into stories (id, plant_id, member_id, words, language, audio, audio_type, seconds, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [story, plantId, me.id, words, language, Buffer.from(voice.bytes), sarvam.cleanAudioType(voice.type),
        seconds > 0 ? Math.min(STORY_SECONDS, Math.round(seconds)) : null, Date.now()]);
    for (const h of chosen) await q.query('insert into story_hearers values ($1,$2,null)', [story, h.id]);
    return { id: story };
  });
}

/** Writes out a recording whose first try failed. The storyteller can correct it afterwards. */
export async function writeOut(db: Db, device: string, plantId: string, storyId: string) {
  const { story } = await findMine(db, device, plantId, storyId);
  const file = await one<{ audio: Uint8Array | null }>(db, 'select audio from stories where id = $1', [story.id]);
  if (!file?.audio) throw new UserError('This recording is no longer here.', 404);
  await spendAiCall(db, device);
  const out = await sarvam.transcribe(new Blob([new Uint8Array(file.audio)], { type: story.audio_type! }));
  if (!out.transcript) throw new UserError('No words came through. You can type them instead.', 422);
  // Not saved here: the storyteller reads it over first.
  return { words: out.transcript, language: out.language, sample: out.sample };
}

/** New words make the old translation wrong, so it goes. */
export async function editWords(db: Db, device: string, plantId: string, storyId: string, body: Record<string, unknown>) {
  const { story } = await findMine(db, device, plantId, storyId);
  const words = cleanText(body.words, 'the story', 1500);
  const language = looksLike(words, story.language) ? story.language : guessLanguage(words);
  await db.tx(async (q) => {
    await q.query('update stories set words = $2, language = $3, title = null where id = $1', [story.id, words, language]);
    await q.query('delete from story_versions where story_id = $1', [story.id]);
  });
  return { ok: true };
}

export async function removeStory(db: Db, device: string, plantId: string, storyId: string) {
  const { story } = await findMine(db, device, plantId, storyId);
  // Who can hear it, its translation and both recordings go with it.
  await db.query('delete from stories where id = $1', [story.id]);
  return { ok: true };
}

/* ---------- Hearing ---------- */

export async function openStory(db: Queryable, device: string | null, plantId: string, storyId: string) {
  const { story } = await find(db, device, plantId, storyId);
  const v = await versionOf(db, story);
  return {
    words: story.words,
    audio: story.url ?? `/api/plants/${plantId}/stories/${story.id}/audio`,
    toldIn: languageName(story.language),
    otherLanguage: languageName(otherLanguage(story.language)),
    other: v ? showVersion(story, v) : null,
  };
}
export type OpenStory = Awaited<ReturnType<typeof openStory>>;

export async function storyAudio(db: Queryable, device: string | null, plantId: string, storyId: string, reading: boolean) {
  const { story } = await find(db, device, plantId, storyId);
  const file = reading
    ? await one<{ bytes: Uint8Array | null; type: string }>(
        db, 'select audio as bytes, audio_type as type from story_versions where story_id = $1 and language = $2', [story.id, otherLanguage(story.language)])
    : await one<{ bytes: Uint8Array | null; type: string }>(db, 'select audio as bytes, audio_type as type from stories where id = $1', [story.id]);
  if (!file?.bytes) throw new UserError('This recording is no longer here.', 404);
  return { bytes: file.bytes, type: file.type };
}

export async function heardStory(db: Db, device: string, plantId: string, storyId: string) {
  const { me, story } = await find(db, device, plantId, storyId);
  await db.query('update story_hearers set heard_at = coalesce(heard_at, $3) where story_id = $1 and member_id = $2', [story.id, me.id, Date.now()]);
  return { ok: true };
}

/** Translated once, then everyone reads the saved words. */
async function makeVersion(db: Queryable, story: StoryRow): Promise<VersionRow> {
  const saved = await versionOf(db, story);
  if (saved) return saved;
  if (!story.words) throw new UserError('This story has not been written out yet, so it cannot be translated.', 409);
  const language = otherLanguage(story.language);
  const teller = await tellerOf(db, story);
  const words = await sarvam.translateStory({ words: story.words, to: language, teller });
  const ask = await sarvam.askAbout({ words, language, teller }).catch(() => null);
  // Only while the words are still the ones that were translated.
  await db.query(
    `insert into story_versions (story_id, language, words, question, source_words)
     select id, $2, $3, $4, $5 from stories where id = $1 and words = $6 on conflict do nothing`,
    [story.id, language, words, ask?.question ?? null, ask?.sourceWords ?? null, story.words]);
  const made = await versionOf(db, story);
  if (!made) throw new UserError('This story has just changed. Open it again.', 409);
  return made;
}

async function makeReading(db: Queryable, story: StoryRow, v: VersionRow): Promise<VersionRow> {
  if (v.saved || v.url) return v;
  const audio = await sarvam.readStory(v.words, v.language);
  if (!audio) return v;
  if ((await one<{ used: number }>(db, USED))!.used + audio.byteLength > SPACE) throw new UserError('Thulir has no room for more readings right now. The words are still here.', 507);
  await db.query(`update story_versions set audio = $3, audio_type = 'audio/mpeg' where story_id = $1 and language = $2 and words = $4`, [story.id, v.language, audio, v.words]);
  return (await versionOf(db, story)) ?? v;
}

export async function translate(db: Db, device: string, plantId: string, storyId: string) {
  const { story } = await find(db, device, plantId, storyId);
  if (!(await versionOf(db, story))) await spendAiCall(db, device);
  return showVersion(story, await makeVersion(db, story));
}

export async function read(db: Db, device: string, plantId: string, storyId: string) {
  const { story } = await find(db, device, plantId, storyId);
  const v = await versionOf(db, story);
  if (!v) throw new UserError('Translate the story first.');
  if (!v.saved && !v.url) await spendAiCall(db, device);
  return showVersion(story, await makeReading(db, story, v));
}

/** Anyone who can hear a story can put its translation right. It is read aloud afresh afterwards. */
export async function correct(db: Db, device: string, plantId: string, storyId: string, body: Record<string, unknown>) {
  const { story } = await find(db, device, plantId, storyId);
  const words = cleanText(body.words, 'the translation', 1500);
  const v = await versionOf(db, story);
  if (!v) throw new UserError('Translate the story first.');
  if (v.words === words) return showVersion(story, v);
  // A question that quotes words which are gone is not shown.
  const keep = v.source_words !== null && sarvam.quoteIsReal(v.source_words, words);
  await db.query(
    `update story_versions set words = $3, by_hand = true, audio = null, audio_type = null, url = null,
     question = $4, source_words = $5 where story_id = $1 and language = $2`,
    [story.id, v.language, words, keep ? v.question : null, keep ? v.source_words : null]);
  return showVersion(story, (await versionOf(db, story))!);
}

/** Runs after a story is saved, so the first listener does not wait. Whatever fails here is tried again when they ask. */
export async function prepareStory(db: Db, storyId: string) {
  try {
    const story = await one<StoryRow>(db, `select ${COLUMNS} from stories s where s.id = $1`, [storyId]);
    if (!story?.words || !sarvam.sarvamIsLive()) return;
    if (!story.title) {
      const title = await sarvam.titleFor(story.words).catch(() => null);
      if (title) await db.query('update stories set title = $2 where id = $1 and words = $3', [story.id, title, story.words]);
    }
    await makeReading(db, story, await makeVersion(db, story));
  } catch (e) {
    console.error('A story was not made ready.', e instanceof Error ? e.message : e);
  }
}
