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
const spoken = await call('/text-to-speech', { text: line, language_code: 'ta-IN', model: 'bulbul:v3', speaker: 'kavitha' });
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
