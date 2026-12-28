import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openEmbedded, type Db } from '@/lib/db';
import { DAY } from '@/lib/plant';
import { setSender, subscribe } from '@/lib/push';
import * as r from '@/lib/reminders';
import * as s from '@/lib/service';

let db: Db;
const send = vi.fn();
const titles = () => send.mock.calls.map((c) => JSON.parse(c[1] as string).title as string);
const T0 = Date.UTC(2026, 0, 5, 4, 30); // 10:00 in India
const HOUR = DAY / 24;
/** `hour` is the hour of the day in India. */
const run = async (day: number, hour: number) => {
  send.mockClear();
  vi.setSystemTime(T0 + day * DAY + (hour - 10) * HOUR);
  await r.runReminders(db);
  return titles();
};
beforeEach(async () => {
  vi.useFakeTimers({ now: T0, toFake: ['Date'] });
  db = await openEmbedded();
  send.mockReset().mockResolvedValue({});
  setSender(send as never);
});
afterEach(() => {
  setSender(null);
  vi.useRealTimers();
});

let n = 0;
async function phone(timeZone = 'Asia/Kolkata') {
  const d = (await s.newDevice(db)).id;
  await subscribe(db, d, { endpoint: `https://fcm.googleapis.com/${++n}`, keys: { p256dh: 'a', auth: 'b' }, timeZone });
  return d;
}
/** These reminders are about the dramatic plant, so it is switched on unless a test says otherwise. */
async function plant(d: string, demo = false) {
  const { id } = await s.createPlant(db, d, { name: 'P', myName: 'Kavi', theirName: 'Appa', circle: 'pair', rhythm: 'weekly', timeZone: 'Asia/Kolkata', demo });
  await r.setPrefs(db, d, id, { drama: true, tongue: 'en', names: true });
  const v = await s.viewPlant(db, d, id);
  return { id, appa: v.people.find((p) => p.name === 'Appa')!.id, me: v.me.id };
}

describe('reminders', () => {
  it('nudges in the evening only, once for each mood, then stops', async () => {
    const p = await plant(await phone());
    expect(await run(6, 19)).toEqual([]);
    expect(await run(7, 11)).toEqual([]);
    expect(await run(7, 19)).toHaveLength(1);
    expect(await run(7, 20)).toEqual([]);
    expect(await run(8, 19)).toEqual([]);
    let all = 0;
    for (let d = 9; d < 80; d++) all += (await run(d, 18)).length;
    expect(all).toBe(6);
    expect(send.mock.calls).toEqual([]);
    expect(p.id).toBeTruthy();
  });
  it('never names the other person in a nudge', async () => {
    await plant(await phone());
    for (let d = 7; d < 40; d++) {
      await run(d, 18);
      for (const c of send.mock.calls) expect(c[1]).not.toMatch(/Appa/);
    }
  });
  it('says nothing after a try, or while paused', async () => {
    const d = await phone();
    const p = await plant(d);
    vi.setSystemTime(T0 + 6 * DAY);
    await s.logContact(db, d, p.id, { kind: 'attempt', withId: p.appa });
    expect(await run(9, 19)).toEqual([]);
    await s.setPaused(db, d, p.id, true);
    expect(await run(30, 19)).toEqual([]);
  });
  it('sends one nudge a day, however many plants', async () => {
    const d = await phone();
    await plant(d);
    await plant(d);
    expect((await run(7, 18)).length + (await run(7, 19)).length).toBe(1);
    expect(await run(8, 18)).toHaveLength(1);
  });
  it('keeps to the phone’s own time zone', async () => {
    await plant(await phone('America/New_York'));
    expect(await run(7, 19)).toEqual([]);
    expect(await run(8, 5)).toHaveLength(1); // 18:30 the evening before in New York
  });
  it('is gentle when drama is off', async () => {
    const d = await phone();
    const p = await plant(d);
    await r.setPrefs(db, d, p.id, { drama: false });
    const heard: string[] = [];
    for (let k = 1; k < 60; k++) heard.push(...(await run(k, 18)));
    expect(heard).toEqual(Array(2).fill('Your plant has something to say 🌱'));
  });
  it('warns on the last evening of a streak, and tries again if a send fails', async () => {
    const d = await phone();
    const p = await plant(d);
    for (const k of [1, 12]) {
      vi.setSystemTime(T0 + k * DAY);
      await s.logContact(db, d, p.id, { kind: 'conversation', withId: p.appa });
    }
    expect(await run(19, 19)).toHaveLength(1); // quiet for seven days
    vi.spyOn(console, 'error').mockImplementation(() => {});
    send.mockRejectedValueOnce(new Error('busy'));
    await run(20, 18);
    expect((await run(20, 19))[0]).toMatch(/2 weeks ends tonight/);
    expect((await s.viewPlant(db, d, p.id)).streak).toMatchObject({ count: 2, safe: false });
  });
  it('never opens with a goodbye', async () => {
    const d = (await s.newDevice(db)).id;
    await plant(d);
    vi.setSystemTime(T0 + 50 * DAY);
    await subscribe(db, d, { endpoint: `https://fcm.googleapis.com/${++n}`, keys: { p256dh: 'a', auth: 'b' } });
    expect(await run(50, 19)).toEqual([]);
  });
  it('speaks at once when a demo clock moves, and stays out of the hourly run', async () => {
    const p = await plant(await phone(), true);
    expect(await run(9, 19)).toEqual([]);
    await r.remindDemo(db, p.id);
    expect(titles()).toHaveLength(1);
    await r.remindDemo(db, p.id);
    expect(titles()).toHaveLength(1);
  });
});

describe('special days', () => {
  it('reminds a week before, the evening before and that morning', async () => {
    const d = await phone();
    const p = await plant(d);
    // Keep the plant happy, so only the birthday speaks.
    await r.addDate(db, d, p.id, { kind: 'birthday', memberId: p.appa, month: 1, day: 13, year: 1960 });
    expect(await run(1, 18)).toEqual(['Appa’s birthday is in a week 📅']);
    expect(await run(1, 19)).toEqual([]);
    expect((await run(7, 18)).sort()).toEqual(expect.arrayContaining(['Appa’s birthday is tomorrow 🎁']));
    expect(await run(8, 7)).toEqual([]);
    expect(await run(8, 8)).toEqual(['Today is Appa’s birthday 🎉']);
    expect((await s.viewPlant(db, d, p.id)).dates[0]).toMatchObject({ name: 'Appa’s birthday', inDays: 0, years: 66 });
  });
  it('checks what is typed, and keeps strangers out', async () => {
    const d = await phone();
    const p = await plant(d);
    await expect(r.addDate(db, d, p.id, { kind: 'birthday', memberId: p.appa, month: 2, day: 30 })).rejects.toThrow(/calendar/);
    await expect(r.addDate(db, d, p.id, { kind: 'anniversary', month: 2, day: 3 })).rejects.toThrow(/whose day/);
    await expect(r.addDate(db, await phone(), p.id, { kind: 'other', who: 'Pongal', month: 1, day: 14 })).rejects.toThrow(/not on this device/);
    await r.addDate(db, d, p.id, { kind: 'other', who: 'Pongal', month: 1, day: 14 });
    await r.addDate(db, d, p.id, { kind: 'birthday', memberId: p.appa, month: 2, day: 3 });
    await r.addDate(db, d, p.id, { kind: 'birthday', memberId: p.appa, month: 2, day: 4 });
    const { dates } = await s.viewPlant(db, d, p.id);
    expect(dates.map((x) => x.name)).toEqual(['Pongal', 'Appa’s birthday']);
    await r.removeDate(db, d, p.id, dates[0]!.id);
    expect((await s.viewPlant(db, d, p.id)).dates).toHaveLength(1);
  });
});

it('shows the mood only to someone who wants drama', async () => {
  const d = await phone();
  const p = await plant(d);
  vi.setSystemTime(T0 + 11 * DAY + HOUR);
  expect((await s.viewPlant(db, d, p.id)).plant).toMatchObject({ mood: 'angry', step: 'angry' });
  await r.setPrefs(db, d, p.id, { drama: false });
  expect((await s.viewPlant(db, d, p.id)).plant).toMatchObject({ mood: 'cheerful', step: null });
});

it('is gentle until someone asks for drama, and the words match the face', async () => {
  const d = await phone();
  const { id } = await s.createPlant(db, d, { name: 'P', myName: 'Kavi', theirName: 'Appa', circle: 'pair', rhythm: 'weekly' });
  for (const day of [7, 9, 11, 13]) {
    vi.setSystemTime(T0 + day * DAY + HOUR);
    const { plant: p } = await s.viewPlant(db, d, id);
    expect(p.step).toBeNull();
    expect(['cheerful', 'hopeful']).toContain(p.mood);
    expect(['calm-hello', 'planted']).toContain(p.say.id);
  }
  await r.setPrefs(db, d, id, { drama: true });
  expect((await s.viewPlant(db, d, id)).plant).toMatchObject({ mood: 'dramatic', step: 'dramatic', say: { id: expect.stringMatching(/^dramatic/), tongue: 'ta' } });
  vi.setSystemTime(T0 + 23 * DAY + HOUR);
  expect((await s.viewPlant(db, d, id)).plant).toMatchObject({ stage: 'faded', mood: 'dramatic', say: { id: 'faded-1' } });
});

it('gives the sample family a streak and a birthday', async () => {
  const d = await phone();
  const { id } = await s.createSampleFamily(db, d, { timeZone: 'Asia/Kolkata' });
  const v = await s.viewPlant(db, d, id);
  expect(v.streak).toMatchObject({ count: 5, best: 5 });
  expect(v.dates[0]).toMatchObject({ name: 'Paatti’s birthday', inDays: 5 });
});

it('writes to each phone in the language its owner reads', async () => {
  const d = await phone();
  const p = await plant(d);
  const on = (lang: unknown) => subscribe(db, d, { endpoint: `https://fcm.googleapis.com/${n}`, keys: { p256dh: 'a', auth: 'b' }, timeZone: 'Asia/Kolkata', lang });
  await r.addDate(db, d, p.id, { kind: 'birthday', memberId: p.appa, month: 1, day: 13 });
  await r.addDate(db, d, p.id, { kind: 'other', who: 'Pongal', month: 1, day: 14 });
  const said = () => send.mock.calls.map((c) => JSON.parse(c[1] as string) as { title: string; body: string });
  await on('hi');
  expect(await run(1, 18)).toEqual(['एक हफ़्ते में Appa का जन्मदिन 📅']);
  await on('ta');
  expect(await run(2, 18)).toEqual(['அடுத்த வாரம் Pongal 📅']);
  await on('hi');
  await run(11, 18);
  expect(said()).toHaveLength(1);
  expect(said()[0]!.title).toMatch(/[\u0900-\u097F]/);
  expect(said()[0]!.body).toMatch(/[\u0900-\u097F]/);
  await on('xx');
  await r.tryMood(db, d, p.id, { step: 'sad' });
  expect(said().at(-1)!.title).toBe('Your plant has something to say 🥺');
});
