import { randomInt } from 'node:crypto';
import type { Db, Queryable } from './db';
import { UserError } from './errors';
import { deviceFor, hash, listPlants, one } from './service';

/**
 * Opening the same plants on another device. One device shows a code, the other types it, and from
 * then on both browsers count as one device: the same person, the same place in every plant.
 *
 * Twelve digits that live ten minutes cannot be guessed, so there is no limit on tries for a
 * stranger to use up.
 */
const MINUTES = 10;

/** Digits only, however they were spaced, and from a Hindi or Tamil keyboard too. */
const digits = (raw: unknown) =>
  (typeof raw === 'string' ? raw : '')
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
    .replace(/[௦-௯]/g, (c) => String(c.charCodeAt(0) - 0xbe6))
    .replace(/\D/g, '');

/** A new code always cancels the earlier one. */
export async function makeCode(db: Queryable, device: string) {
  const any = await one(db, `select 1 from members where device_id = $1 and status = 'active'`, [device]);
  if (!any) throw new UserError('There are no plants on this device yet.', 409);
  const code = String(randomInt(10 ** 12)).padStart(12, '0');
  await db.query(
    `insert into link_codes values ($1,$2,$3) on conflict (device_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at`,
    [device, hash(code), Date.now() + MINUTES * 60_000]);
  return { code, seconds: MINUTES * 60 };
}

/** How many browsers open these plants. The device showing a code watches this to know when it was used. */
export async function linkState(db: Queryable, device: string | null) {
  if (!device) return { browsers: 0 };
  const { n } = (await one<{ n: number }>(db, 'select count(*)::int as n from device_tokens where device_id = $1', [device]))!;
  return { browsers: n + 1 };
}

/** Whose code this is, once it is certain that joining the two devices is safe. */
async function match(q: Queryable, device: string, raw: unknown): Promise<string> {
  const link = await one<{ device_id: string }>(
    q, 'select device_id from link_codes where code_hash = $1 and expires_at > $2', [hash(digits(raw)), Date.now()]);
  if (!link) throw new UserError('That code does not work. Check the numbers, or show a new code on the other device.', 404);
  if (link.device_id === device) throw new UserError('This code is from this browser. Type it on your other device.', 409);
  // One person has one place in a plant, whether joined or waiting to be let in. Two would make them their own relative.
  const both = await one<{ name: string }>(
    q,
    `select p.name from plants p
     where exists (select 1 from members m where m.plant_id = p.id and m.status <> 'left' and $1 in (m.device_id, m.pending_device_id))
       and exists (select 1 from members m where m.plant_id = p.id and m.status <> 'left' and $2 in (m.device_id, m.pending_device_id)) limit 1`,
    [device, link.device_id]);
  if (both) throw new UserError(`This browser is already in “${both.name}” as someone else. Use the code in a different browser.`, 409);
  return link.device_id;
}

/** What would open, shown before anything is joined. Looking does not use the code up. */
export async function checkCode(db: Queryable, device: string, body: Record<string, unknown>) {
  const other = await match(db, device, body.code);
  return { plants: await listPlants(db, other), here: await listPlants(db, device) };
}

/** This browser keeps its cookie, which from now on stands for the other device. Everything it had goes along. */
export async function useCode(db: Db, device: string, body: Record<string, unknown>) {
  return db.tx(async (q) => {
    // Locked in one order. Anything still being saved for either device finishes first.
    const other = await match(q, device, body.code);
    const both = await q.query('select 1 from devices where id in ($1, $2) order by id for update', [device, other]);
    // Looked at again now that nothing can change, so a code opens one browser and no more.
    if (both.length < 2 || (await match(q, device, body.code)) !== other) throw new UserError('Something went wrong. Try again.', 409);
    await q.query('delete from link_codes where device_id in ($1, $2)', [device, other]);

    await q.query('insert into device_tokens select token_hash, $2, $3 from devices where id = $1', [device, other, Date.now()]);
    await q.query('update device_tokens set device_id = $2 where device_id = $1', [device, other]);
    await q.query('update members set device_id = $2 where device_id = $1', [device, other]);
    await q.query('update members set pending_device_id = $2 where pending_device_id = $1', [device, other]);
    await q.query('update invites set accepted_by = $2 where accepted_by = $1', [device, other]);
    await q.query('update notes set device_id = $2 where device_id = $1', [device, other]);
    await q.query('update push_subs set device_id = $2 where device_id = $1', [device, other]);
    // What has been sent already, so that no reminder comes twice.
    await q.query('insert into pushes select $2, key, day, nudge, at from pushes where device_id = $1 on conflict do nothing', [device, other]);
    await q.query('delete from devices where id = $1', [device]);
    return { ok: true };
  });
}

/** Closes the plants in every browser but this one, and stops their notifications. */
export async function closeOthers(db: Db, device: string, token: string) {
  return db.tx(async (q) => {
    await q.query('select 1 from devices where id = $1 for update', [device]);
    // Closed by the other browser a moment ago: this one no longer has a say.
    if ((await deviceFor(q, token)) !== device) throw new UserError('This plant is not on this device.', 404);
    await q.query('delete from device_tokens where device_id = $1', [device]);
    await q.query('delete from link_codes where device_id = $1', [device]);
    await q.query('update devices set token_hash = $2 where id = $1', [device, hash(token)]);
    // Which browser each address belongs to is not known. This one gives its own again straight away.
    await q.query('delete from push_subs where device_id = $1', [device]);
    return { ok: true };
  });
}
