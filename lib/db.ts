import { mkdirSync } from 'node:fs';

/**
 * One small query interface over two Postgres engines: a hosted one when
 * DATABASE_URL is set, and an embedded one (PGlite) on a developer's machine.
 * Times are stored as milliseconds in double precision so both return numbers.
 */
export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

const SCHEMA = `
create table if not exists devices (
  id text primary key, token_hash text unique not null, created_at double precision not null);
create table if not exists device_tokens (
  token_hash text primary key, device_id text not null references devices(id) on delete cascade, created_at double precision not null);
create index if not exists device_tokens_device on device_tokens(device_id);
create table if not exists link_codes (
  device_id text primary key references devices(id) on delete cascade, code_hash text unique not null, expires_at double precision not null);
create table if not exists plants (
  id text primary key, name text not null, circle text not null, rhythm text not null,
  time_zone text not null, planted_at double precision not null,
  demo boolean not null default false, sample boolean not null default false,
  demo_offset double precision not null default 0);
create table if not exists members (
  id text primary key, plant_id text not null references plants(id) on delete cascade,
  device_id text references devices(id), pending_device_id text references devices(id),
  pending_name text, name text, colour text not null, status text not null,
  joined_at double precision, left_at double precision, seq serial);
create index if not exists members_plant on members(plant_id);
create index if not exists members_device on members(device_id);
create unique index if not exists members_colour on members(plant_id, colour) where status <> 'left';
create table if not exists pauses (
  id text primary key, member_id text not null references members(id) on delete cascade,
  from_at double precision not null, to_at double precision);
create unique index if not exists pauses_open on pauses(member_id) where to_at is null;
create table if not exists invites (
  id text primary key, plant_id text not null references plants(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  created_by text not null references members(id) on delete cascade,
  token_hash text unique not null, expires_at double precision not null,
  accepted_at double precision, accepted_by text references devices(id), revoked boolean not null default false,
  voice bytea, voice_type text);
create table if not exists events (
  id text primary key, plant_id text not null references plants(id) on delete cascade,
  kind text not null, pair text not null, day text not null, at double precision not null,
  by_member text not null references members(id), with_member text not null references members(id),
  confirmed_at double precision, unique (plant_id, pair, kind, day));
create table if not exists checks (
  event_id text not null references events(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  glad boolean, would_have boolean, primary key (event_id, member_id));
create table if not exists notes (
  id text primary key, plant_id text not null references plants(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  device_id text not null references devices(id), about_member text references members(id),
  transcript text not null, language text not null, follow_up text, answer text,
  question text, source_words text, kind text, status text not null,
  shared boolean not null default false, sample boolean not null default false,
  created_at double precision not null);
create table if not exists voices (
  id text primary key, plant_id text not null references plants(id) on delete cascade,
  from_member text not null references members(id) on delete cascade,
  to_member text not null references members(id) on delete cascade,
  audio bytea not null, audio_type text not null,
  created_at double precision not null, expires_at double precision not null, heard_at double precision);
create index if not exists voices_plant on voices(plant_id);
create index if not exists voices_expiry on voices(expires_at);
create table if not exists settings (key text primary key, value text not null);
create table if not exists push_subs (
  id text primary key, device_id text not null references devices(id) on delete cascade,
  endpoint text unique not null, p256dh text not null, auth text not null,
  time_zone text not null, created_at double precision not null);
create index if not exists push_subs_device on push_subs(device_id);
create table if not exists pushes (
  device_id text not null references devices(id) on delete cascade, key text not null,
  day text not null, nudge boolean not null, at double precision not null, primary key (device_id, key));
create table if not exists prefs (
  member_id text primary key references members(id) on delete cascade, drama boolean not null default false);
alter table push_subs add column if not exists lang text not null default 'en';
alter table prefs add column if not exists tongue text not null default 'ta';
alter table prefs add column if not exists names boolean not null default false;
alter table prefs add column if not exists place text not null default 'home';
alter table members add column if not exists time_zone text;
alter table members add column if not exists share_time boolean not null default true;
create table if not exists dates (
  id text primary key, plant_id text not null references plants(id) on delete cascade,
  kind text not null, who text not null, member_id text references members(id) on delete cascade,
  month integer not null, day integer not null, year integer,
  created_by text not null references members(id) on delete cascade, created_at double precision not null);
create index if not exists dates_plant on dates(plant_id);
create table if not exists stories (
  id text primary key, plant_id text not null references plants(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  title text, words text, language text not null, audio bytea, audio_type text, url text,
  seconds double precision, created_at double precision not null);
create index if not exists stories_plant on stories(plant_id);
alter table stories add column if not exists kind text not null default 'voice';
alter table stories add column if not exists writer text;
alter table stories add column if not exists photo bytea;
create table if not exists story_hearers (
  story_id text not null references stories(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  heard_at double precision, primary key (story_id, member_id));
create table if not exists story_versions (
  story_id text not null references stories(id) on delete cascade, language text not null,
  words text not null, question text, source_words text, by_hand boolean not null default false,
  audio bytea, audio_type text, url text, primary key (story_id, language));
create table if not exists gestures (
  id text primary key, plant_id text not null references plants(id) on delete cascade,
  from_member text not null references members(id) on delete cascade,
  to_member text not null references members(id) on delete cascade,
  kind text not null, words text, created_at double precision not null, seen_at double precision);
create index if not exists gestures_to on gestures(to_member);
alter table events add column if not exists more integer not null default 0;
alter table plants add column if not exists rhythm_at double precision;
alter table plants add column if not exists earned integer not null default 0;
create table if not exists usage (
  bucket text not null, day text not null, count integer not null, primary key (bucket, day));
`;

export async function openEmbedded(dir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dir) mkdirSync(dir, { recursive: true });
  const lite = dir ? new PGlite(dir) : new PGlite();
  await lite.exec(SCHEMA);
  return {
    query: async <T>(sql: string, params: unknown[] = []) => (await lite.query<T>(sql, params)).rows,
    tx: (fn) =>
      lite.transaction((t) =>
        fn({ query: async <T>(sql: string, params: unknown[] = []) => (await t.query<T>(sql, params)).rows }),
      ) as Promise<never>,
  };
}

async function openHosted(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  const { attachDatabasePool } = await import('@vercel/functions');
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  // Close idle connections before a hosted instance is paused. Does nothing elsewhere.
  attachDatabasePool(pool);
  // Serialise first-run table creation across server instances.
  const setup = await pool.connect();
  try {
    await setup.query('begin');
    await setup.query('select pg_advisory_xact_lock(730114)');
    await setup.query(SCHEMA);
    await setup.query('commit');
  } catch (e) {
    await setup.query('rollback');
    throw e;
  } finally {
    setup.release();
  }
  return {
    query: async <T>(sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows as T[],
    tx: async (fn) => {
      const c = await pool.connect();
      try {
        await c.query('begin');
        const out = await fn({
          query: async <T>(sql: string, params: unknown[] = []) => (await c.query(sql, params)).rows as T[],
        });
        await c.query('commit');
        return out;
      } catch (e) {
        await c.query('rollback');
        throw e;
      } finally {
        c.release();
      }
    },
  };
}

const held = globalThis as unknown as { thulirDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!held.thulirDb) {
    const url = process.env.DATABASE_URL;
    if (!url && process.env.VERCEL) {
      return Promise.reject(new Error('DATABASE_URL is required when hosted: local files do not persist there.'));
    }
    held.thulirDb = url ? openHosted(url) : openEmbedded(process.env.THULIR_DATA_DIR ?? '.data/thulir');
    held.thulirDb.catch(() => (held.thulirDb = undefined));
  }
  return held.thulirDb;
}
