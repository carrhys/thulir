// Records everything the plant says, and the sample family's story, with Sarvam's Bulbul.
// Run after changing a line in lib/moods.ts or lib/samples.ts: node scripts/make-voice.mjs [id ...]
// Needs SARVAM_API_KEY. Lines whose recording exists are skipped unless they are named.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// The app's own files import each other without the .ts that Node wants.
registerHooks({ resolve: (name, ctx, next) => next(/^\.\.?\/[^.]*$/.test(name) ? `${name}.ts` : name, ctx) });
const { SCRIPTS } = await import('../lib/moods.ts');
const { HELLO } = await import('../lib/words/onboarding.ts');
const { SAMPLE_STORY } = await import('../lib/samples.ts');
const { PLANT_VOICE, TTS_MODEL, storyteller } = await import('../lib/voices.ts');

const key = process.env.SARVAM_API_KEY?.trim();
if (!key) throw new Error('SARVAM_API_KEY is empty.');
const named = process.argv.slice(2);
const make = async (id, file, body) => {
  if (named.length ? !named.includes(id) : existsSync(file)) return;
  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: TTS_MODEL, output_audio_codec: 'mp3', ...body }),
  });
  if (!res.ok) throw new Error(`${file}: ${res.status} ${await res.text()}`);
  writeFileSync(file, Buffer.from((await res.json()).audios[0], 'base64'));
  console.log(file);
};
mkdirSync('public/voice', { recursive: true });
mkdirSync('public/samples', { recursive: true });
for (const s of SCRIPTS) {
  const calm = s.en === s.means;
  for (const [tongue, language_code] of [['ta', 'ta-IN'], ['en', 'en-IN']])
    await make(s.id, `public/voice/${s.id}.${tongue}.mp3`, { text: s[tongue], language_code, speaker: PLANT_VOICE[tongue], pace: calm ? 0.95 : 1, temperature: calm ? 0.6 : 0.9 });
}
for (const [tongue, text] of Object.entries(HELLO))
  await make('welcome', `public/voice/welcome.${tongue}.mp3`, { text, language_code: `${tongue}-IN`, speaker: PLANT_VOICE[tongue], pace: 0.95, temperature: 0.6 });
await make('jasmine', `public${SAMPLE_STORY.url}`, { text: SAMPLE_STORY.words, language_code: 'ta-IN', speaker: storyteller('ta-IN'), pace: 0.9 });
await make('jasmine', `public${SAMPLE_STORY.english.url}`, { text: SAMPLE_STORY.english.words, language_code: 'en-IN', speaker: storyteller('en-IN'), pace: 0.95 });
