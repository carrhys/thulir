// Walks two separate browsers through the whole demo and saves a picture of each step.
// Start the app first (npm run build && npm start), then: node scripts/walkthrough.mjs
// The browser's microphone beeps. To tell a real story with a real key, give it a made-up recording:
// ffmpeg -i public/samples/jasmine.ta.mp3 /tmp/story.wav && MIC=/tmp/story.wav node scripts/walkthrough.mjs
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const URL_ = process.env.APP_URL ?? 'http://localhost:3000';
const OUT = process.env.OUT ?? 'test-results';
const MIC = process.env.MIC;
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    ...(MIC ? [`--use-file-for-fake-audio-capture=${MIC}`] : []),
    // Draw the 3D plant without a graphics card.
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const phone = async (who) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', (e) => { console.error(who, e.message); process.exitCode = 1; });
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) { console.error(who, m.text()); process.exitCode = 1; } });
  return page;
};
let n = 0;
const snap = async (page, name) => {
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(wide <= 0, `${name} scrolls sideways by ${wide}px`);
  console.log('ok', name);
};
const tap = (page, name) => page.getByRole('button', { name, exact: true }).click();
const pick = (page, title) => page.getByRole('dialog').getByRole('button', { name: title }).click();
const words = (page, text) => page.getByTestId('words').filter({ hasText: text }).waitFor();

const kavi = await phone('kavi');
const appa = await phone('appa');

await kavi.goto(URL_);
await snap(kavi, 'home');
// The introduction, tried with the person it will be planted with.
await tap(kavi, 'Appa');
await tap(kavi, 'We talked');
await tap(kavi, 'Appa says yes');
await snap(kavi, 'introduction');
await tap(kavi, 'Let three quiet weeks pass');
await tap(kavi, 'Wake it up');
await kavi.getByRole('link', { name: 'Plant a seed with Appa' }).click();
await kavi.getByLabel('Your name').fill('Kavi');
assert.equal(await kavi.getByLabel('Who do you want to grow it with?').inputValue(), 'Appa');
await kavi.getByText('More choices').click();
await kavi.getByLabel('Name your plant').fill('Appa and me');
await kavi.getByLabel(/demo plant/).check();
await snap(kavi, 'create');
await tap(kavi, 'Plant the seed');
await words(kavi, 'Freshly planted');
await snap(kavi, 'new-plant');

await tap(kavi, 'Send Appa the seed');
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
await words(appa, 'Hello! I am your plant');
await snap(appa, 'welcome');
await tap(appa, 'Got it');
await words(appa, 'Freshly planted');
await tap(kavi, 'Got it');

// Appa tells a story in Tamil. Kavi hears Appa's voice, then the same story in English.
await tap(appa, 'Talk');
await snap(appa, 'talk');
await pick(appa, 'Tell a story');
await appa.getByRole('heading', { name: 'Tell Kavi a story' }).waitFor();
await tap(appa, 'Start recording');
await appa.waitForTimeout(MIC ? 25000 : 1500);
await tap(appa, 'Stop recording');
await tap(appa, 'Use this one');
await appa.getByRole('heading', { name: 'Is this what you said?' }).waitFor();
console.log('written out:', await appa.getByLabel('Your story').inputValue());
// Without a Sarvam key nothing is written out, so the storyteller types it.
if (!(await appa.getByLabel('Your story').inputValue())) await appa.getByLabel('Your story').fill('ஆத்தங்கரையில மாம்பழம் சாப்பிட்டோம்.');
await snap(appa, 'story-words');
await tap(appa, 'Share with Kavi');
await appa.getByText('Only Kavi can hear it').waitFor();
await kavi.getByTestId('story').waitFor();
await kavi.evaluate(() => scrollTo(0, 0));
await snap(kavi, 'story-fruit');
await tap(kavi, 'Hear Appa');
await kavi.getByRole('heading', { name: 'Appa’s own voice, in Tamil' }).waitFor();
await kavi.getByRole('button', { name: 'Play: Appa’s story' }).click();
const narration = kavi.getByTestId('narration');
const began = Date.now();
// The narration is made ready as soon as the story is shared, so it may be there before anyone asks.
const ask = narration.getByRole('button', { name: 'Hear it in English' });
await ask.or(narration.locator('audio')).first().waitFor({ state: 'attached' });
if (await ask.count()) await ask.click();
await narration.locator('audio').waitFor({ state: 'attached', timeout: 40000 });
console.log(`narrated in ${((Date.now() - began) / 1000).toFixed(1)} s:`, await narration.locator('p').first().innerText());
await kavi.waitForFunction(() => document.querySelector('[data-testid=narration] audio').duration > 1);
await snap(kavi, 'story-in-english');
const question = kavi.getByTestId('story-question');
const asked = (await question.count()) ? await question.innerText() : '';
console.log('question:', asked || 'none');
await tap(kavi, asked ? 'Ask Appa about this' : 'Call Appa');
if (asked) assert.equal(await kavi.getByTestId('asking').getByText(asked).count(), 1);
await snap(kavi, 'ask-appa');
await tap(kavi, 'Close');

// Chrome on a computer has no contact list, so stand in for the one on a phone.
await kavi.evaluate(() => Object.defineProperty(navigator, 'contacts', { configurable: true, value: {
  select: async () => [{ tel: ['098765 43210', '+91 98765 43210', '+65 9123 4567'], email: ['appa@example.com'] }],
} }));
await tap(kavi, 'Call');
await tap(kavi, 'Choose from phone contacts');
await kavi.getByRole('group', { name: 'Which number?' }).waitFor();
assert.equal(await kavi.getByRole('radio').count(), 2); // the same number written twice is offered once
await snap(kavi, 'choose-contact');
await kavi.getByText('Other ways, such as').click();
await kavi.getByLabel('Telegram username').fill('not a name');
await tap(kavi, 'Save');
await kavi.getByText('Use the name after t.me/').waitFor();
await snap(kavi, 'other-ways');
await kavi.getByLabel('Telegram username').fill('@appa_home');
await kavi.getByLabel('WhatsApp username').fill('appa.home');
await kavi.getByLabel('Another link').fill('instagram.com/appa');
await tap(kavi, 'Save');
const to = (name) => kavi.getByRole('link', { name, exact: true }).getAttribute('href');
assert.equal(await to('Open WhatsApp'), 'https://wa.me/919876543210');
assert.equal(await to('Phone'), 'tel:+919876543210');
assert.equal(await to('Text message'), 'sms:+919876543210');
assert.equal(await to('Telegram'), 'https://t.me/appa_home');
assert.equal(await to('Email'), 'mailto:appa@example.com');
assert.equal(await to('instagram.com'), 'https://instagram.com/appa');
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
await words(kavi, /Happy|new bud/);
await kavi.getByTestId('check').waitFor();
await snap(kavi, 'two-colour-flower');
await tap(kavi, 'Yes');
await kavi.getByRole('heading', { name: 'Would you have called today anyway?' }).waitFor();
await kavi.waitForTimeout(3500); // the second question outlasts a refresh
await tap(kavi, 'No');

await tap(kavi, 'Talk');
await pick(kavi, 'Send a voice note');
await tap(kavi, 'Record a voice note');
await kavi.waitForTimeout(2500);
await tap(kavi, 'Stop recording');
await snap(kavi, 'voice-ready');
await tap(kavi, 'Send to Appa');
await appa.getByTestId('voice').waitFor();
await appa.evaluate(() => scrollTo(0, 0));
await snap(appa, 'voice-arrived');
const player = appa.getByTestId('voice').locator('audio');
await player.evaluate(async (a) => { await a.play(); });
await appa.waitForFunction(() => document.querySelector('[data-testid=voice] audio').currentTime > 0.5);
await appa.waitForTimeout(4000); // the plant refreshes; the note being played stays put
assert.equal(await player.count(), 1);
await appa.getByTestId('voice').scrollIntoViewIfNeeded();
await snap(appa, 'voice-played');
await appa.reload();
await words(appa, /Happy|new bud/);
assert.equal(await player.count(), 0);

// A small gift, seen only by the person it was left for.
await kavi.getByRole('button', { name: /^Leave something/ }).click();
await kavi.getByText('Filter coffee').click();
await kavi.getByLabel('A few words, if you like').fill('For the jasmine story');
await snap(kavi, 'give');
await tap(kavi, 'Leave it for Appa');
await appa.getByTestId('gift').waitFor();
await appa.evaluate(() => scrollTo(0, 0));
await snap(appa, 'gift-beside-the-pot');
await appa.getByTestId('gift').scrollIntoViewIfNeeded();
await snap(appa, 'gift');
assert.equal(await kavi.getByTestId('gift').count(), 0);

await tap(kavi, 'Talk');
await pick(kavi, 'Leave yourself a note');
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
  await kavi.getByRole('button', { name: /^We were in touch/ }).click();
  await tap(kavi, 'Tell the plant');
};
await talk();
await words(kavi, 'Awake again');
await kavi.evaluate(() => scrollTo(0, 0));
await snap(kavi, 'awake');
await tap(kavi, '1 day later');
await kavi.waitForTimeout(500);
await kavi.getByRole('button', { name: /^We were in touch/ }).click();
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
