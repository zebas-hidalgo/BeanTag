// The barista's voice: the request the current Gemini speech models expect, and audio the phone can play.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { callGeminiTts, GEMINI_TTS_MODEL, wrapPcmAsWav } = createRequire(import.meta.url)('../backend/aiEngine.js');

let failed = 0;
const test = async (name, fn) => {
  try { await fn(); console.log(`  ok   ${name}`); } catch (err) { failed += 1; console.log(`  FAIL ${name}\n       ${err.message}`); }
};
const PHRASE = 'Vierte hasta 250 gramos.';
const pcm = Buffer.alloc(480, 7);
const speak = async (mimeType, bytes) => {
  let sent;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent = { url: String(url), headers: init.headers, body: JSON.parse(init.body) };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType, data: bytes.toString('base64') } }] } }] }));
  };
  try { return { ...(await callGeminiTts(PHRASE, 'test-key')), sent }; } finally { globalThis.fetch = realFetch; }
};

await test('does not use a model Google is switching off', () => assert.doesNotMatch(GEMINI_TTS_MODEL, /2\.5|3\.1|preview/));
await test('only the phrase is read aloud; the tone travels apart', async () => {
  const [part] = (await speak('audio/wav', wrapPcmAsWav(pcm))).sent.body.contents[0].parts;
  assert.equal(part.text, PHRASE);
  assert.match(part.speechMetadata.style, /español/i);
});
await test('the key is not written in the address', async () => {
  const { sent } = await speak('audio/wav', wrapPcmAsWav(pcm));
  assert.doesNotMatch(sent.url, /test-key/);
  assert.equal(sent.headers['x-goog-api-key'], 'test-key');
});
await test('a WAV answer is passed on untouched', async () => {
  const wav = wrapPcmAsWav(pcm);
  assert.deepEqual((await speak('audio/wav', wav)).audioBuffer, wav);
});
await test('a WAV labelled as something else does not get a second header', async () => {
  const wav = wrapPcmAsWav(pcm);
  assert.deepEqual((await speak('audio/l16;rate=24000', wav)).audioBuffer, wav);
});
await test('raw audio still gets its header', async () => {
  assert.deepEqual((await speak('audio/l16;rate=24000', pcm)).audioBuffer, wrapPcmAsWav(pcm));
});
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
