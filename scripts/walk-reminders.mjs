// Walks through streaks, special days, moods and notifications in a real browser.
// Start the app first (npm run build && npm start), then: node scripts/walk-reminders.mjs
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const APP = process.env.APP_URL ?? 'http://localhost:3000';
const OUT = process.env.OUT ?? 'test-results/reminders';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await ctx.grantPermissions(['notifications'], { origin: APP });
// The browser's own push company is not reachable from a test, so stand in for its address.
await ctx.addInitScript(() => {
  const fake = {
    endpoint: `https://fcm.googleapis.com/fcm/send/test-${Math.random().toString(36).slice(2)}`,
    toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'BPk_1', auth: 'a-1' } }; },
    unsubscribe: async () => { sessionStorage.removeItem('sub'); return true; },
  };
  PushManager.prototype.getSubscription = async () => (sessionStorage.getItem('sub') ? fake : null);
  PushManager.prototype.subscribe = async () => { sessionStorage.setItem('sub', '1'); return fake; };
});
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
let n = 0;
const snap = async (name, top = false) => {
  if (top) await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(wide <= 0, `${name} scrolls sideways by ${wide}px`);
  console.log('ok', name);
};
const tap = (name) => page.getByRole('button', { name, exact: true }).click();

await page.goto(APP);
await tap('See a sample family');
await page.getByTestId('streak').waitFor();
await snap('sample-with-rewards', true);
await page.getByTestId('soon').getByText('Paatti’s birthday is in 5 days').waitFor();
await page.getByTestId('soon').scrollIntoViewIfNeeded();
await snap('birthday-soon');
await page.getByTestId('streak').click();
await page.getByRole('heading', { name: '5 weeks in a row' }).waitFor();
await snap('streak');
await tap('Close');
await page.getByTestId('dates').click();
await tap('Add a day');
await page.getByLabel('An anniversary').check();
await page.getByLabel('Whose?').fill('Amma and Appa');
await page.getByLabel('Day', { exact: true }).selectOption('31');
await page.getByLabel('Month', { exact: true }).selectOption('February');
await tap('Save this day');
await page.getByText('That day is not in the calendar').waitFor();
await page.getByLabel('Month', { exact: true }).selectOption('May');
await page.getByLabel('Year').fill('1988');
await snap('add-a-day');
await tap('Save this day');
await page.getByText('Amma and Appa’s anniversary').waitFor();
await snap('special-days');
await tap('Close');

await page.getByRole('button', { name: /^Reminders/ }).click();
await tap('Turn on reminders');
await page.getByText('Reminders are on for this phone.').waitFor();
await snap('reminders-on');
await tap('Close');
await tap('People and settings');
await page.getByLabel(/Dramatic plant/).click();
await page.locator('label', { hasText: 'Dramatic plant' }).locator('input:checked').waitFor();
await snap('dramatic-on');
await tap('Close');
for (const [button, line] of [['1 week later', 'hello'], ['2 days later', 'sad'], ['2 days later', 'angry'], ['2 days later', 'dramatic']]) {
  await tap(button);
  await page.waitForTimeout(900);
  await snap(line, true);
}
await tap('People and settings');
await page.getByLabel(/Dramatic plant/).click();
await page.waitForTimeout(600);
await tap('Close');
assert.equal(await page.getByTestId('words').getAttribute('data-mood'), 'sleepy');
await snap('drama-off', true);

// Another place changes the picture and the colours, and is remembered.
for (const place of ['Window sill', 'Office desk']) {
  await page.getByRole('button', { name: /^Move the plant/ }).click();
  await page.getByRole('dialog').getByText(place).click();
  await page.locator('label', { hasText: place }).locator('input:checked').waitFor();
  await tap('Close');
  await snap(place.toLowerCase().replace(' ', '-'), true);
}
await page.reload();
await page.locator('[data-place=desk]').waitFor();

// Hand the service worker a message exactly as a phone would.
const cdp = await ctx.newCDPSession(page);
let registration;
cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { registration ??= e.registrations[0]?.registrationId; });
await cdp.send('ServiceWorker.enable');
await page.waitForTimeout(500);
await cdp.send('ServiceWorker.deliverPushMessage', { origin: APP, registrationId: registration, data: JSON.stringify({ title: 'Fine 😤', body: 'I’ll just photosynthesise alone.', icon: '/faces/angry.png', tag: 'mood:x', url: '/' }) });
await page.waitForTimeout(800);
const shown = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((x) => ({ title: x.title, body: x.body, icon: x.icon, url: x.data.url })));
assert.equal(shown.length, 1);
assert.equal(shown[0].title, 'Fine 😤');
console.log('ok notification', shown[0]);
await page.setViewportSize({ width: 320, height: 640 });
await page.getByTestId('streak').scrollIntoViewIfNeeded();
await snap('narrow');
await browser.close();
console.log('done');
