// One small call to each Sarvam product, to prove the key and model names work.
// Run: npm run check:sarvam   (needs SARVAM_API_KEY in .env.local)
const key = process.env.SARVAM_API_KEY?.trim();
if (!key) {
  console.error('SARVAM_API_KEY is empty. Add it to .env.local first.');
  process.exit(1);
}
const call = async (path, body) => {
  const form = body instanceof FormData;
  const res = await fetch(`https://api.sarvam.ai${path}`, {
    method: 'POST',
    headers: {
      'api-subscription-key': key,
      ...(form ? {} : { 'content-type': 'application/json', authorization: `Bearer ${key}` }),
    },
    body: form ? body : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} answered ${res.status}: ${await res.text()}`);
  return res.json();
};
const line = 'அப்பா சொன்னார், மல்லிகை செடி பூத்திருக்கிறது.';
const spoken = await call('/text-to-speech', { text: line, language_code: 'ta-IN', model: 'bulbul:v4-flash', speaker: 'meenakshi_ta_narration' });
console.log('Bulbul spoke', Buffer.from(spoken.audios[0], 'base64').length, 'bytes');

const form = new FormData();
form.set('file', new Blob([Buffer.from(spoken.audios[0], 'base64')], { type: 'audio/wav' }), 'line.wav');
form.set('model', 'saaras:v4');
form.set('mode', 'transcribe');
form.set('language_code', 'unknown');
const heard = await call('/speech-to-text', form);
console.log('Saaras heard', heard.language_code, heard.transcript);

const chat = await call('/v1/chat/completions', {
  model: 'sarvam-105b',
  reasoning_effort: null,
  max_tokens: 200,
  messages: [{ role: 'user', content: `Suggest one short question to ask Appa next time, in Tamil, from this note: ${heard.transcript}` }],
});
console.log('Sarvam 105B asked', chat.choices[0].message.content);

// Vision goes through the app's own code, so this also proves how its answer is read.
// Your own page: npm run check:sarvam -- letter.jpg ta-IN
const { readFileSync } = await import('node:fs');
const { registerHooks } = await import('node:module');
registerHooks({ resolve: (name, ctx, next) => next(/^\.\.?\/[^.]*$/.test(name) ? `${name}.ts` : name, ctx) });
const { readPage } = await import('../lib/sarvam.ts');
const { SAMPLE_LETTER } = await import('../lib/samples.ts');
const [photo = `public${SAMPLE_LETTER.url}`, language = 'ta-IN'] = process.argv.slice(2);
const began = Date.now();
const page = await readPage(new Blob([readFileSync(photo)], { type: 'image/jpeg' }), language);
console.log(`Vision read ${photo} in ${((Date.now() - began) / 1000).toFixed(1)} s:\n${page.words}`);
if (!process.argv[2]) {
  const list = (s) => s.split(/\s+/);
  const got = new Set(list(page.words)), all = list(SAMPLE_LETTER.words);
  console.log(`${all.filter((w) => got.has(w)).length} of the ${all.length} words match the sample letter exactly.`);
}
