import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openEmbedded, type Db } from '@/lib/db';
import * as l from '@/lib/link';
import * as s from '@/lib/service';

let db: Db;
beforeAll(async () => { db = await openEmbedded(); });
beforeEach(() => { vi.stubEnv('SARVAM_API_KEY', ''); vi.useRealTimers(); });

const browser = async () => {
  const d = await s.newDevice(db);
  return { ...d, now: () => s.deviceFor(db, d.token) };
};
const plant = async (device: string, name = 'Appa and me') =>
  (await s.createPlant(db, device, { name, myName: 'Kavi', theirName: 'Appa', circle: 'pair', rhythm: 'weekly', timeZone: 'Asia/Kolkata' })).id;
const invite = async (device: string, id: string) => {
  const appa = (await s.viewPlant(db, device, id)).people.find((p) => p.name === 'Appa')!.id;
  return { appa, token: (await s.createInvite(db, device, id, appa, null)).path.slice(3) };
};
const names = async (device: string | null) => (await s.listPlants(db, device)).map((p) => p.name).sort();

describe('opening plants on another device', () => {
  it('opens them as the same person, and nothing before the code is used', async () => {
    const [phone, web] = [await browser(), await browser()];
    const id = await plant(phone.id);
    const { code } = await l.makeCode(db, phone.id);
    expect(code).toMatch(/^\d{12}$/);
    expect((await l.checkCode(db, web.id, { code })).plants.map((p) => p.name)).toEqual(['Appa and me']);
    await expect(s.viewPlant(db, web.id, id)).rejects.toThrow(/not on this device/);
    await l.useCode(db, web.id, { code });
    const [a, b] = [await s.viewPlant(db, await phone.now(), id), await s.viewPlant(db, await web.now(), id)];
    expect(b.me).toEqual(a.me);
    expect(b.people).toHaveLength(2);
    expect(await l.linkState(db, await web.now())).toEqual({ browsers: 2 });
    // A seed planted on one is on the other.
    await plant((await web.now())!, 'Amma and me');
    expect(await names(await phone.now())).toEqual(['Amma and me', 'Appa and me']);
  });
  it('reads a code however it is typed', async () => {
    const phone = await browser();
    await plant(phone.id);
    const { code } = await l.makeCode(db, phone.id);
    for (const zero of ['0', '०', '௦'])
      await l.checkCode(db, (await browser()).id, { code: ` ${[...code].map((c) => String.fromCharCode(zero.charCodeAt(0) + Number(c))).join('').replace(/(.{4})/g, '$1 ')}` });
  });
  it('refuses wrong, replaced, expired, used and own codes', async () => {
    const [phone, web, third] = [await browser(), await browser(), await browser()];
    await expect(l.makeCode(db, phone.id)).rejects.toThrow(/no plants/);
    await plant(phone.id);
    const old = await l.makeCode(db, phone.id);
    const { code } = await l.makeCode(db, phone.id);
    for (const wrong of [old.code, '', null, 5, code.slice(1), `${code}1`, "' or 1=1"]) await expect(l.useCode(db, web.id, { code: wrong })).rejects.toThrow(/does not work/);
    await expect(l.useCode(db, phone.id, { code })).rejects.toThrow(/from this browser/);
    vi.useFakeTimers({ now: Date.now() + 10 * 60_000 + 1, toFake: ['Date'] });
    await expect(l.useCode(db, web.id, { code })).rejects.toThrow(/does not work/);
    vi.useRealTimers();
    await l.useCode(db, web.id, { code });
    await expect(l.useCode(db, third.id, { code })).rejects.toThrow(/does not work/);
    expect(await names(await third.now())).toEqual([]);
  });
  it('lets one code open one browser, however many type it at once', async () => {
    const [phone, a, b] = [await browser(), await browser(), await browser()];
    await plant(phone.id);
    const { code } = await l.makeCode(db, phone.id);
    const tries = await Promise.allSettled([l.useCode(db, a.id, { code }), l.useCode(db, b.id, { code })]);
    expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
  });
  it('brings along everything the second browser had', async () => {
    const [phone, web, other] = [await browser(), await browser(), await browser()];
    await plant(phone.id);
    const mine = await plant(web.id, 'From the web');
    const { appa } = await invite(web.id, mine);
    await s.createNote(db, web.id, mine, { transcript: 'Appa has a doctor visit on Friday', aboutId: appa });
    // Still waiting to be let in to a third plant.
    const theirs = await plant(other.id, 'Waiting');
    const seat = await invite(other.id, theirs);
    await s.acceptInvite(db, web.id, seat.token, { name: 'Kavi' });
    for (const [d, key] of [[phone, 'same'], [web, 'same'], [web, 'web']] as const)
      await db.query(`insert into pushes values ($1,$2,'2026-12-28',false,0)`, [d.id, key]);

    const { code } = await l.makeCode(db, phone.id);
    await l.useCode(db, web.id, { code });
    const me = (await phone.now())!;
    expect(await names(me)).toEqual(['Appa and me', 'From the web']);
    expect((await s.viewPlant(db, me, mine)).notes[0]!.mine).toBe(true);
    expect((await s.viewInvite(db, me, seat.token)).state).toBe('waiting');
    await s.answerRequest(db, other.id, theirs, seat.appa, true);
    expect(await names(await web.now())).toContain('Waiting');
    expect((await db.query('select 1 from pushes where device_id = $1', [me])).length).toBe(2);
  });
  it('never puts one person in a plant twice, and keeps the code for a better browser', async () => {
    const [phone, web] = [await browser(), await browser()];
    const id = await plant(web.id, 'Shared');
    const { appa, token } = await invite(web.id, id);
    await s.acceptInvite(db, phone.id, token, { name: 'Appa' });
    await plant(phone.id, 'Another');
    const { code } = await l.makeCode(db, phone.id);
    // Waiting to be let in counts too.
    await expect(l.useCode(db, web.id, { code })).rejects.toThrow('This browser is already in “Shared” as someone else.');
    await s.answerRequest(db, web.id, id, appa, true);
    for (const act of [l.checkCode, l.useCode]) await expect(act(db, web.id, { code })).rejects.toThrow(/already in/);
    expect(await names(web.id)).toEqual(['Shared']);
    await l.useCode(db, (await browser()).id, { code });
  });
  it('can be closed everywhere else from either browser', async () => {
    for (const from of ['phone', 'web'] as const) {
      const all = { phone: await browser(), web: await browser(), third: await browser() };
      const id = await plant(all.phone.id);
      for (const b of [all.web, all.third]) await l.useCode(db, b.id, { code: (await l.makeCode(db, all.phone.id)).code });
      const pending = await l.makeCode(db, all.phone.id);
      const me = (await all[from].now())!;
      await db.query(`insert into push_subs values ($1,$2,$1,'p','a','Asia/Kolkata',0)`, [s.id(), me]);
      await l.closeOthers(db, me, all[from].token);
      expect((await s.viewPlant(db, await all[from].now(), id)).me.name).toBe('Kavi');
      for (const [k, b] of Object.entries(all)) if (k !== from) expect(await b.now(), `${from} closed ${k}`).toBeNull();
      expect(await l.linkState(db, me)).toEqual({ browsers: 1 });
      expect(await db.query('select 1 from push_subs where device_id = $1', [me])).toEqual([]);
      await expect(l.useCode(db, (await browser()).id, pending)).rejects.toThrow(/does not work/);
    }
  });
});
