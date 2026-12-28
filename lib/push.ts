import * as webpush from 'web-push';
import { randomBytes } from 'node:crypto';
import type { Queryable } from './db';
import { UserError } from './errors';
import { isLang, type Lang } from './words';

/** Phone notifications. A phone hears from the plant only after its owner turns them on. */

const SITE = 'https://thulir-murex.vercel.app';
const MAX_PHONES = 5;

export interface Message {
  title: string;
  body: string;
  /** A path inside the app, opened when the notification is tapped. */
  url: string;
  /** A later notification with the same tag replaces the earlier one. */
  tag: string;
  /** A picture, as a path inside the app. iPhones show the app's own icon instead. */
  icon?: string;
  /** Something happening now, such as a call: sent at the highest priority and dropped after 45 seconds. */
  urgent?: boolean;
}
export interface Subscription {
  id: string;
  device_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  time_zone: string;
  /** What its owner reads Thulir in, so notifications match the screens. */
  lang: Lang;
}

/** The addresses browsers really use. Anything else could aim this server at a stranger. */
const SERVICES = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export function isPushAddress(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.port && !u.username && SERVICES.test(u.hostname) && raw.length < 1000;
  } catch {
    return false;
  }
}

/** The app signs its notifications with one key pair, made on first use and kept in the database. */
async function keys(q: Queryable): Promise<{ publicKey: string; privateKey: string }> {
  const read = async () => (await q.query<{ value: string }>(`select value from settings where key = 'push_keys'`))[0];
  let row = await read();
  if (!row) {
    await q.query(`insert into settings values ('push_keys', $1) on conflict do nothing`, [JSON.stringify(webpush.generateVAPIDKeys())]);
    row = await read();
  }
  return JSON.parse(row!.value);
}
export const pushKey = async (q: Queryable) => ({ key: (await keys(q)).publicKey });

const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max && /^[\w-]+=*$/.test(v) ? v : null);

export async function subscribe(q: Queryable, device: string, body: Record<string, unknown>) {
  const k = (body.keys ?? {}) as Record<string, unknown>;
  const [p256dh, auth] = [text(k.p256dh, 200), text(k.auth, 100)];
  if (typeof body.endpoint !== 'string' || !isPushAddress(body.endpoint) || !p256dh || !auth)
    throw new UserError('This browser cannot receive notifications.');
  let zone = 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en', { timeZone: String(body.timeZone) });
    zone = String(body.timeZone);
  } catch {
    /* An unknown zone: keep the usual one. */
  }
  await q.query(
    `insert into push_subs (id, device_id, endpoint, p256dh, auth, time_zone, created_at, lang) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (endpoint) do update
     set device_id = excluded.device_id, p256dh = excluded.p256dh, auth = excluded.auth, time_zone = excluded.time_zone, created_at = excluded.created_at, lang = excluded.lang`,
    [randomBytes(12).toString('base64url'), device, body.endpoint, p256dh, auth, zone, Date.now(), isLang(body.lang) ? body.lang : 'en']);
  await q.query(
    'delete from push_subs where device_id = $1 and id not in (select id from push_subs where device_id = $1 order by created_at desc limit $2)',
    [device, MAX_PHONES]);
  return { ok: true };
}

export async function unsubscribe(q: Queryable, device: string, body: Record<string, unknown>) {
  await q.query('delete from push_subs where device_id = $1 and endpoint = $2', [device, body.endpoint]);
  return { ok: true };
}

type Send = typeof webpush.sendNotification;
let deliver: Send = webpush.sendNotification;
/** Tests stand in for the phone companies here. */
export const setSender = (s: Send | null) => (deliver = s ?? webpush.sendNotification);

/** True when the notification was handed over. A phone that has turned them off is forgotten. */
export async function sendTo(q: Queryable, sub: Subscription, m: Message): Promise<boolean> {
  const { urgent, ...payload } = m;
  try {
    await deliver({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify({ ...payload, urgent: !!urgent }), {
      vapidDetails: { subject: SITE, ...(await keys(q)) },
      TTL: urgent ? 45 : 12 * 3600,
      urgency: urgent ? 'high' : 'normal',
      timeout: 8000,
    });
    return true;
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) await q.query('delete from push_subs where id = $1', [sub.id]);
    else console.error('A notification was not sent.', status ?? (e as Error).message);
    return false;
  }
}

/**
 * Sends one notification to a member's phone at once, outside every reminder rule.
 * Returns how many browsers it reached: 0 when they never turned notifications on. Never throws.
 */
export async function notifyMember(q: Queryable, memberId: string, m: Message): Promise<number> {
  try {
    const subs = await q.query<Subscription>(
      `select s.* from push_subs s join members m on m.device_id = s.device_id where m.id = $1 and m.status = 'active'`, [memberId]);
    return (await Promise.all(subs.map((s) => sendTo(q, s, m)))).filter(Boolean).length;
  } catch (e) {
    console.error(e);
    return 0;
  }
}
