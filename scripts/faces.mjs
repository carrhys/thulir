// Draws the pictures used in notifications. Run after changing components/faces.ts: node scripts/faces.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { TEAR, UPSET } from '../components/faces.ts';

const CALM = {
  cheerful: { mouth: 'M206 146Q256 204 306 146' },
  hopeful: { mouth: 'M228 158Q256 178 284 158' },
  sleepy: { mouth: 'M240 164Q256 169 272 164', shut: true },
};
const WALL = { cheerful: '#8fd6c4', hopeful: '#8fd6c4', party: '#ffd23f', sleepy: '#9aa8dc', sad: '#8db9dd', angry: '#f2866b', dramatic: '#c9a3dc' };
const LEAF = 'M0 0C6 -13 24 -16 42 0C24 16 6 13 0 0Z';
const INK = '#4a1a12';
const picture = (mood) => {
  const u = UPSET[mood];
  const f = u ?? CALM[mood === 'party' ? 'cheerful' : mood];
  const [rx, ry] = u?.eye ?? [18, 20];
  const eyes = f.shut
    ? '<path d="M118 96Q148 122 178 96M334 96Q364 122 394 96" fill="none"/>'
    : [148, 364].map((x) => `<ellipse cx="${x}" cy="98" rx="${rx * 1.25}" ry="${ry * 1.25}" stroke="none"/><circle cx="${x + 8}" cy="90" r="7" fill="#fff" stroke="none"/>`).join('');
  const sag = { sad: 62, dramatic: 96, sleepy: 58, angry: 12 }[mood] ?? 0;
  const leaf = (x, y, turn, s) => `<path d="${LEAF}" fill="#1f7a4d" stroke="#165b39" stroke-width="1.5" transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 192 192">
    <rect width="192" height="192" rx="40" fill="${WALL[mood]}"/>
    <path d="M96 84Q92 62 96 38" stroke="#2c5e3f" stroke-width="6" fill="none" stroke-linecap="round"/>
    ${leaf(95, 62, -28 + sag, 0.95)}${leaf(95, 62, 208 - sag, 0.95)}${leaf(96, 42, -52 + sag, 0.9)}${leaf(96, 42, 232 - sag, 0.9)}
    ${mood === 'party' ? [[40, 40, '#e5316f'], [150, 34, '#4456d6'], [28, 78, '#1f7a4d'], [164, 74, '#e5316f'], [62, 20, '#4456d6'], [126, 16, '#b5382a']].map(([x, y, c], i) => `<rect x="${x}" y="${y}" width="9" height="9" rx="2" fill="${c}" transform="rotate(${i * 27} ${x} ${y})"/>`).join('') : ''}
    <path d="M36 92H156L145 170Q143 180 133 180H59Q49 180 47 170Z" fill="#fdfbf4"/>
    <rect x="28" y="80" width="136" height="20" rx="7" fill="#b5382a"/>
    <g transform="translate(${96 - 256 * 0.27} 106) scale(0.27)" stroke="${INK}" fill="${INK}" stroke-width="17" stroke-linecap="round">
      ${eyes}${(u?.brows ?? []).map((d) => `<path d="${d}" fill="none"/>`).join('')}<path d="${f.mouth}" fill="none"/>
      <g fill="${u?.cheeks ?? 'rgba(214,92,70,.28)'}" stroke="none"><ellipse cx="92" cy="150" rx="34" ry="20"/><ellipse cx="420" cy="150" rx="34" ry="20"/></g>
      ${(u?.tears ?? []).map((d) => `<path d="${d}" fill="${TEAR}" stroke="none"/>`).join('')}
    </g></svg>`;
};
const badge = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><g fill="#fff">
  <path d="M44 90V46h8v44z"/><path d="M48 52C20 54 8 38 8 14C34 14 48 28 48 52Z"/><path d="M48 62C48 40 62 28 88 30C88 52 72 64 48 62Z"/></g></svg>`;

mkdirSync('public/faces', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
const shoot = async (svg, path) => {
  await page.setContent(`<body style="margin:0;background:transparent">${svg}`);
  await page.locator('svg').screenshot({ path, omitBackground: true });
};
for (const mood of Object.keys(WALL)) await shoot(picture(mood), `public/faces/${mood}.png`);
await shoot(badge, 'public/badge.png');
if (process.env.SHEET) await (async () => {
  await page.setViewportSize({ width: 7 * 266, height: 266 });
  await page.setContent(`<body style="margin:5px;display:flex;gap:10px;background:#444">${Object.keys(WALL).map(picture).join('')}`);
  await page.screenshot({ path: process.env.SHEET });
})();
await browser.close();
