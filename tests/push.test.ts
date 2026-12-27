import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openEmbedded, type Db } from '@/lib/db';
import { isPushAddress, notifyMember, pushKey, setSender, subscribe, unsubscribe } from '@/lib/push';
import * as s from '@/lib/service';

let db: Db;
beforeAll(async () => {
  db = await openEmbedded();
});
const send = vi.fn();
beforeEach(() => {
  send.mockReset().mockResolvedValue({ statusCode: 201 });
  setSender(send as never);
});
afterEach(() => setSender(null));

const at = (n: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: 'BPk_1', auth: 'a-1' }, timeZone: 'Asia/Kolkata' });
async function person() {
  const device = (await s.newDevice(db)).id;
  const { id } = await s.createPlant(db, device, { name: 'P', myName: 'Kavi', theirName: 'Appa', circle: 'pair', rhythm: 'weekly', timeZone: 'Asia/Kolkata' });
  return { device, member: (await s.viewPlant(db, device, id)).me.id };
}
const hello = { title: 'Hi', body: 'There', url: '/', tag: 't' };

describe('phone notifications', () => {
  it('only ever sends to a real notification service', async () => {
    for (const good of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://sg2p.notify.windows.com/w/?token=x'])
      expect(isPushAddress(good)).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://evilfcm.googleapis.com.example.com/x', 'https://notfcm.googleapis.com:8443/x', 'https://localhost/x', 'https://xpush.apple.com/', 'nonsense'])
      expect(isPushAddress(bad)).toBe(false);
    const p = await person();
    await expect(subscribe(db, p.device, { ...at('x'), endpoint: 'https://example.com/x' })).rejects.toThrow(/cannot receive/);
  });
  it('keeps one signing key', async () => {
    expect(await pushKey(db)).toEqual(await pushKey(db));
  });
  it('reaches a member who turned them on, and nobody after they turn them off', async () => {
    const p = await person();
    expect(await notifyMember(db, p.member, hello)).toBe(0);
    await subscribe(db, p.device, at('one'));
    await subscribe(db, p.device, at('one'));
    expect(await notifyMember(db, p.member, { ...hello, urgent: true })).toBe(1);
    expect(send.mock.calls[0]![2]).toMatchObject({ TTL: 45, urgency: 'high' });
    await unsubscribe(db, p.device, at('one'));
    expect(await notifyMember(db, p.member, hello)).toBe(0);
  });
  it('forgets a phone that is gone, and never throws', async () => {
    const p = await person();
    await subscribe(db, p.device, at('gone'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    send.mockRejectedValueOnce(Object.assign(new Error('busy'), { statusCode: 500 }));
    expect(await notifyMember(db, p.member, hello)).toBe(0);
    send.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }));
    expect(await notifyMember(db, p.member, hello)).toBe(0);
    expect(await notifyMember(db, p.member, hello)).toBe(0);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
