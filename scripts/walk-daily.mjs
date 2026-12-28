// Walks a couple who talk every day: a daily plant, several talks in one day, a streak in days,
// and an existing plant changed to another rhythm. Start the app first, then: node scripts/walk-daily.mjs
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const URL_ = process.env.APP_URL ?? 'http://localhost:3000';
const OUT = process.env.OUT ?? 'test-results/daily';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.setDefaultTimeout(25000);
page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
const snap = async (name) => {
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${name} scrolls sideways`);
  console.log('ok', name);
};
const tap = (name) => page.getByRole('button', { name, exact: true }).click();
const post = (path, body, from = page) => from.evaluate(async ([p, b]) => {
  const r = await fetch(`/api/${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  return { status: r.status, body: await r.json() };
}, [path, body]);

await page.goto(`${URL_}/new`);
await page.getByLabel('Who do you want to grow it with?').fill('Meena');
await page.getByLabel('Your name').fill('Ravi');
await page.getByLabel('Every day').check();
await page.getByText('More choices').click();
await page.getByLabel(/demo plant/).check();
await snap('1-new');
await tap('Plant the seed');
await page.waitForURL(/\/p\//);
const id = page.url().split('/p/')[1];
const view = () => page.evaluate(async (p) => (await fetch(`/api/plants/${p}`)).json(), id);
const them = (await view()).people.find((p) => p.name === 'Meena').id;
// Meena joins from a second browser.
const { path } = (await post(`plants/${id}/people/${them}/invite`, {})).body;
const hers = await (await browser.newContext()).newPage();
await hers.goto(URL_ + path);
await hers.getByRole('button', { name: 'Accept the seed' }).click();
await hers.getByRole('heading', { name: 'Your seed is planted' }).waitFor();
await post(`plants/${id}/people/${them}/answer`, { yes: true });
const talk = () => post(`plants/${id}/contact`, { kind: 'conversation', withId: them });

for (let day = 0; day < 3; day++) {
  await talk();
  await post(`plants/${id}/demo/time`, { days: 1 });
}
await page.reload();
await page.getByText('3 days in a row').waitFor();
await talk();
// The rest of the day's talks go through the screen, as a person would tell them.
for (let i = 0; i < 4; i++) {
  await page.getByRole('button', { name: /^We were in touch/ }).click();
  await tap('Tell the plant');
  await page.getByText(i < 3 ? 'Another talk today! Your flower is growing fuller.' : 'Today’s flower is as full as it can be. Keep talking!').waitFor();
  if (i === 0 || i === 3) await snap(`2-talk-${i + 2}`);
}
await post(`plants/${id}/demo/time`, { days: 2 });
await page.reload();
await page.getByRole('button', { name: /People/ }).first().waitFor();
await page.waitForTimeout(3000);
await snap('3-open');
await page.getByRole('button', { name: /People/ }).first().click();
await page.getByRole('dialog').getByLabel('Every week').click();
await page.waitForTimeout(800);
const v = await view();
assert.equal(v.rhythm, 'weekly');
assert.ok(v.streak.earned >= 4, 'rewards are kept');
await page.getByText('How often do you hope to talk?').scrollIntoViewIfNeeded();
await snap('4-settings');
// Both leave, which deletes the plant.
for (const who of [page, hers]) assert.equal((await post(`plants/${id}/leave`, {}, who)).status, 200);
await browser.close();
