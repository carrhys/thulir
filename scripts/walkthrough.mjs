// Walks two separate browsers through the whole demo and saves a picture of each step.
// Start the app first (npm run build && npm start), then: node scripts/walkthrough.mjs
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const URL_ = process.env.APP_URL ?? 'http://localhost:3000';
const OUT = process.env.OUT ?? 'test-results';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    // Draw the 3D plant without a graphics card.
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const phone = async (who) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.error(who, e.message); process.exitCode = 1; });
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) { console.error(who, m.text()); process.exitCode = 1; } });
  return page;
};
let n = 0;
const snap = async (page, name) => {
  await page.waitForTimeout(1700);
  await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(wide <= 0, `${name} scrolls sideways by ${wide}px`);
  console.log('ok', name);
};
const tap = (page, name) => page.getByRole('button', { name, exact: true }).click();
const words = (page, text) => page.getByTestId('words').filter({ hasText: text }).waitFor();

const kavi = await phone('kavi');
const appa = await phone('appa');

await kavi.goto(URL_);
await snap(kavi, 'home');
await kavi.getByRole('link', { name: 'Plant a seed' }).click();
await kavi.getByLabel('Your name').fill('Kavi');
await kavi.getByLabel('Who do you want to grow it with?').fill('Appa');
await kavi.getByLabel('Name your plant').fill('Appa and me');
await kavi.getByLabel(/demo plant/).check();
await snap(kavi, 'create');
await tap(kavi, 'Plant the seed');
await words(kavi, 'Freshly planted');
await snap(kavi, 'new-plant');

await tap(kavi, 'Send Appa the seed');
await tap(kavi, 'Send the seed');
await tap(kavi, 'Record a message');
await kavi.waitForTimeout(1500);
await tap(kavi, 'Stop recording');
await tap(kavi, 'Make the link');
const link = await kavi.getByTestId('link').inputValue();
await snap(kavi, 'invite-link');
await tap(kavi, 'Close');

await appa.goto(link);
await appa.getByRole('heading', { name: 'Kavi sent you a seed' }).waitFor();
assert.ok(await appa.locator('audio').count());
await snap(appa, 'seed');
await tap(appa, 'Accept the seed');
await appa.getByRole('heading', { name: 'Your seed is planted' }).waitFor();
await kavi.getByTestId('request').waitFor();
await snap(kavi, 'is-this-appa');
await tap(kavi, 'Yes, let them in');
await words(appa, 'Freshly planted');

await tap(kavi, 'Call Appa');
await kavi.getByLabel("Appa's number").fill('98765 43210');
assert.equal(await kavi.getByRole('link', { name: 'Open WhatsApp' }).getAttribute('href'), 'https://wa.me/919876543210');
await snap(kavi, 'call');
const [popup] = await Promise.all([kavi.waitForEvent('popup'), kavi.getByRole('link', { name: 'Open WhatsApp' }).click()]);
await popup.close();
await kavi.getByTestId('called').waitFor();
await words(kavi, 'Freshly planted'); // opening WhatsApp earned nothing
await snap(kavi, 'did-you-talk');
await tap(kavi, 'We talked');
await words(kavi, 'There is a new bud');
await snap(kavi, 'bud');

await appa.getByTestId('confirm').waitFor();
await snap(appa, 'confirm');
await tap(appa, 'Yes, we did');
await words(kavi, 'Happy');
await kavi.getByTestId('check').waitFor();
await snap(kavi, 'two-colour-flower');
await tap(kavi, 'Yes');
await kavi.getByRole('heading', { name: 'Would you have called today anyway?' }).waitFor();
await tap(kavi, 'No');

await tap(kavi, 'Leave yourself a note');
await tap(kavi, 'Record a note');
await kavi.waitForTimeout(1500);
await snap(kavi, 'recording');
await tap(kavi, 'Stop recording');
await kavi.getByLabel('Your note about Appa').waitFor();
await snap(kavi, 'transcript');
await tap(kavi, 'Find a question');
await kavi.getByTestId('question').waitFor();
await snap(kavi, 'question');
await tap(kavi, 'Use');
await kavi.getByTestId('next').waitFor();
await snap(kavi, 'for-next-time');

for (const [stage, line] of [['asleep', 'Fast asleep'], ['faded', 'Still dozing'], ['dry', 'Resting deeply']]) {
  await tap(kavi, `Until ${stage}`);
  await words(kavi, line);
  await kavi.evaluate(() => scrollTo(0, 0));
  await snap(kavi, stage);
}
const talk = async () => {
  await tap(kavi, 'We were in touch');
  await tap(kavi, 'Tell the plant');
};
await talk();
await words(kavi, 'Awake again');
await kavi.evaluate(() => scrollTo(0, 0));
await snap(kavi, 'awake');
await tap(kavi, '1 day later');
await kavi.waitForTimeout(500);
await tap(kavi, 'We were in touch');
await kavi.getByLabel(/We met/).check();
await tap(kavi, 'Tell the plant');
await words(kavi, 'There is a new bud');
await kavi.evaluate(() => scrollTo(0, 0));
await snap(kavi, 'flowers-again');
await snap(appa, 'same-plant-on-the-other-phone');
await kavi.getByRole('button', { name: /All your flowers/ }).click();
await snap(kavi, 'all-flowers');
await tap(kavi, 'Close');
await tap(kavi, 'People and settings');
await snap(kavi, 'settings');

await kavi.goto(URL_);
await tap(kavi, 'See a sample family');
await words(kavi, 'Happy');
await snap(kavi, 'family');
await tap(kavi, 'Have two others talk');
await kavi.getByText('Their flower has both colours').waitFor();
await kavi.evaluate(() => scrollTo(0, 0));
await snap(kavi, 'family-flower');

await kavi.setViewportSize({ width: 1280, height: 800 });
await snap(kavi, 'desktop');
await kavi.setViewportSize({ width: 320, height: 640 });
await snap(kavi, 'narrow');
await browser.close();
console.log('done');
