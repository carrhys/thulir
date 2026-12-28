// Opens a phone's plants in a computer's browser with a code, then closes them there, and saves pictures.
// Start the app first (npm run build && npm start), then: node scripts/walk-devices.mjs
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const URL_ = process.env.APP_URL ?? 'http://localhost:3000';
const OUT = process.env.OUT ?? 'test-results/devices';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  // The drawn plant is enough here, and far quicker without a graphics card than the 3D one.
  args: ['--no-sandbox', '--disable-3d-apis'],
});
const open = async (who, options) => {
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', (e) => { console.error(who, e.message); process.exitCode = 1; });
  return page;
};
let n = 0;
const snap = async (page, name) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` });
  const wide = await page.evaluate(() => Math.max(...[document.documentElement, ...document.querySelectorAll('dialog')].map((e) => e.scrollWidth - e.clientWidth)));
  assert.ok(wide <= 0, `${name} scrolls sideways by ${wide}px`);
  console.log('ok', name);
};
const tap = (page, name) => page.getByRole('button', { name, exact: true }).click();
const plant = async (page, me, them) => {
  await page.goto(`${URL_}/new`);
  await page.getByLabel('Your name').fill(me);
  await page.getByLabel('Who do you want to grow it with?').fill(them);
  await tap(page, 'Plant the seed');
  await page.waitForURL(/\/p\//);
};

const phone = await open('phone', { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
const web = await open('web', { viewport: { width: 1280, height: 800 } });
await plant(phone, 'Kavi', 'Appa');
const address = phone.url();

// The plant's own address says what to do, and a new visitor can find it without the introduction.
await web.goto(address);
await web.getByText('Bring my plants here').waitFor();
await snap(web, 'web-not-here');
await web.getByRole('link', { name: 'Go to Thulir' }).click();
await tap(web, 'Bring my plants here');
await web.getByLabel('The 12 numbers').fill('1234 5678 9012');
await tap(web, 'Find my plants');
await web.getByText('That code does not work').waitFor();
await snap(web, 'web-wrong-code');

await phone.goto(URL_);
await phone.getByRole('link', { name: 'Kavi and Appa' }).waitFor();
await snap(phone, 'phone-home');
await tap(phone, 'Open on another device');
await snap(phone, 'phone-how');
await tap(phone, 'Show the code');
const code = await phone.getByTestId('code').innerText();
await snap(phone, 'phone-code');
for (const [lang, own] of [['ta', 'தமிழ்'], ['hi', 'हिन्दी']]) {
  const p = await phone.context().newPage();
  await p.goto(URL_);
  await tap(p, own);
  // Another tab's code would cancel this one, so only the first screen is opened.
  await p.locator('.ends button').first().click();
  await snap(p, `phone-how-${lang}`);
  await p.close();
}
await phone.evaluate(() => localStorage.setItem('thulir:language', 'en'));

await web.getByLabel('The 12 numbers').fill(code.replace(/\s/g, ' '));
await tap(web, 'Find my plants');
await web.getByText('Are these your plants?').waitFor();
await snap(web, 'web-are-these-yours');
await tap(web, 'Open them here');
await web.getByText('Your plants are here').waitFor();
await snap(web, 'web-done');
await phone.getByText('Done. Your plants are open').waitFor();
await snap(phone, 'phone-done');
await tap(web, 'See your plants');
await web.getByRole('link', { name: 'Kavi and Appa' }).click();
assert.equal((await web.waitForURL(address), web.url()), address);
await tap(web, 'People and settings');
await web.getByText('Kavi (you)').waitFor();
await snap(web, 'web-same-person');

// Closed from the phone, it is gone from the computer.
await tap(phone, 'Close them everywhere else');
await snap(phone, 'phone-close-question');
await tap(phone, 'Close the others');
await phone.getByText('Your plants now open only here').waitFor();
await web.reload();
await web.getByText('This plant is not on this phone').waitFor();
await phone.goto(address);
await phone.getByTestId('words').waitFor();

// Someone who planted the seed on the computer and accepted it on the phone cannot be both.
const [both, other] = [await open('both', { viewport: { width: 390, height: 844 } }), await open('other', { viewport: { width: 390, height: 844 } })];
await plant(both, 'Kavi', 'Amma');
await tap(both, 'Send Amma the seed');
await tap(both, 'Make the link without a message');
await other.goto(await both.getByTestId('link').inputValue());
await tap(other, 'Accept the seed');
await tap(both, 'Close');
await tap(both, 'Yes, let them in');
await other.waitForURL(/\/p\//);
await other.goto(URL_);
await tap(other, 'Open on another device');
await tap(other, 'Show the code');
const second = await other.getByTestId('code').innerText();
await both.goto(URL_);
await tap(both, 'Bring my plants here');
await both.getByLabel('The 12 numbers').fill(second.replace(/\s/g, ''));
await tap(both, 'Find my plants');
await both.getByText('as someone else').waitFor();
await snap(both, 'already-here-as-someone-else');

// A browser with plants of its own is told that they will be shared too.
await plant(web, 'Kavi', 'Meena');
await web.goto(URL_);
await tap(web, 'Bring my plants here');
await web.getByLabel('The 12 numbers').fill(second.replace(/\s/g, ''));
await tap(web, 'Find my plants');
await web.getByText('will open on that device too').waitFor();
await snap(web, 'web-has-its-own');
await browser.close();
console.log('done');
