// Voice for Praman Saathi and the SOBO guide.
//
// Text to speech, first match wins:
//   1. Sarvam AI Bulbul (SARVAM_API_KEY): natural voices in all 7 app languages, Telugu included.
//   2. Amazon Polly neural voice Kajal (TTS=polly): Hindi and Indian English only.
//   3. Nothing on the server: the browser speaks, or the app shows large subtitles.
// Speech to text: Sarvam AI Saaras (SARVAM_API_KEY), else the browser's own recogniser.
//
// The API key stays on the server. Audio is cached in memory by (provider, voice, language,
// text), so repeated tour and IVR prompts play instantly and cost no extra credits.
import { createHash } from 'node:crypto';

// Placeholder values copied from .env.example count as not set.
const realKey = (v) => (v && !/^YOUR_/i.test(v.trim()) ? v.trim() : null);
const SARVAM_KEY = realKey(process.env.SARVAM_API_KEY);
const SARVAM_MODEL = process.env.SARVAM_TTS_MODEL?.trim() || 'bulbul:v3';
// bulbul:v3 voices are plain names (priya, ritu, kavya, shubh ...). bulbul:v4-flash voices are
// personas such as simran_en_customer. With no speaker set, Sarvam uses the model's default.
const SARVAM_SPEAKER = process.env.SARVAM_SPEAKER?.trim() || (SARVAM_MODEL === 'bulbul:v3' ? 'priya' : null);
const SARVAM_PACE = Number(process.env.SARVAM_PACE) || 0.95;
// SOBO, the guide character, gets his own bright, playful voice: a young voice, pitched up a
// little, slightly quicker and more expressive. The phone line for elders keeps the calm voice.
const GUIDE_SPEAKER = process.env.SARVAM_GUIDE_SPEAKER?.trim() || (SARVAM_MODEL === 'bulbul:v3' ? 'ritu' : null);
const clamp = (v, lo, hi, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
const GUIDE_STYLE = {
  pitch: clamp(process.env.SARVAM_GUIDE_PITCH, -0.5, 0.5, 0.3),
  pace: clamp(process.env.SARVAM_GUIDE_PACE, 0.5, 2, 1.08),
  loudness: 1.15,
  temperature: 0.75,
};
const VOICES = {
  calm: { speaker: SARVAM_SPEAKER, pace: SARVAM_PACE },
  guide: { speaker: GUIDE_SPEAKER, ...GUIDE_STYLE },
};
const POLLY = process.env.TTS === 'polly';

export const SARVAM_LANG = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN', kn: 'kn-IN', bn: 'bn-IN', mr: 'mr-IN' };
export const POLLY_LANGS = ['hi', 'en'];

export const ttsMode = SARVAM_KEY ? 'sarvam' : POLLY ? 'polly' : 'browser';
export const ttsLangs = SARVAM_KEY ? Object.keys(SARVAM_LANG) : POLLY ? POLLY_LANGS : [];
export const ttsModel = SARVAM_KEY ? SARVAM_MODEL : POLLY ? 'polly-neural-kajal' : null;
export const ttsSpeaker = SARVAM_KEY ? SARVAM_SPEAKER : POLLY ? 'Kajal' : null;
export const ttsGuideSpeaker = SARVAM_KEY ? GUIDE_SPEAKER : null;
export const sttMode = SARVAM_KEY ? 'sarvam' : 'browser';

// Last call's outcome, shown honestly on the Live Status page.
export const voiceStats = { ok: 0, failed: 0, cacheHits: 0, lastError: null, lastOkAt: null };

// ---------- tiny LRU cache ----------
const CACHE_MAX = 300;
const cache = new Map();
const cacheKey = (...parts) => createHash('sha256').update(parts.join('\u0000')).digest('hex');
function cacheGet(k) {
  const v = cache.get(k);
  if (v) {
    cache.delete(k);
    cache.set(k, v);
  }
  return v;
}
function cachePut(k, v) {
  cache.set(k, v);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
}

async function sarvamTts(text, lang, voice = VOICES.calm, speaker = voice.speaker) {
  const { speaker: _s, ...style } = voice;
  const body = {
    text,
    language_code: SARVAM_LANG[lang] ?? 'en-IN',
    model: SARVAM_MODEL,
    ...style,
  };
  if (speaker) body.speaker = speaker;
  const r = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'api-subscription-key': SARVAM_KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    // A speaker that does not belong to the chosen model is a 400: retry once with the
    // model's default voice rather than going silent.
    if (r.status === 400 && speaker && /speaker/i.test(JSON.stringify(j))) return sarvamTts(text, lang, voice, null);
    // Any other rejected setting in the playful guide voice: fall back to the calm voice.
    if (r.status === 400 && voice !== VOICES.calm) return sarvamTts(text, lang, VOICES.calm);
    throw new Error(`Sarvam ${r.status}: ${j?.error?.message ?? j?.message ?? 'error'}`);
  }
  const audio = Array.isArray(j.audios) ? j.audios.join('') : null;
  if (!audio) throw new Error('Sarvam returned no audio');
  return { audioBase64: audio, mimeType: 'audio/wav' };
}

async function pollyTts(text, lang) {
  const { PollyClient, SynthesizeSpeechCommand } = await import('@aws-sdk/client-polly');
  const r = await new PollyClient({}).send(
    new SynthesizeSpeechCommand({
      Engine: 'neural',
      VoiceId: 'Kajal',
      LanguageCode: lang === 'hi' ? 'hi-IN' : 'en-IN',
      OutputFormat: 'mp3',
      Text: text.slice(0, 1500),
    }),
  );
  const bytes = await r.AudioStream.transformToByteArray();
  return { audioBase64: Buffer.from(bytes).toString('base64'), mimeType: 'audio/mpeg' };
}

/**
 * Returns { ok: true, provider, audioBase64, mimeType, cached } or
 * { ok: false, fallback: true, error } (the browser then speaks or shows subtitles).
 */
export async function synthesize(rawText, lang, voiceName = 'calm') {
  const voice = VOICES[voiceName] ?? VOICES.calm;
  const text = String(rawText).replace(/\s+/g, ' ').trim().slice(0, 2500);
  const provider = SARVAM_KEY ? 'sarvam' : POLLY && POLLY_LANGS.includes(lang) ? 'polly' : null;
  if (!provider) {
    return { ok: false, fallback: true, error: SARVAM_KEY || POLLY ? `No server voice for ${lang}` : 'SARVAM_API_KEY is not set' };
  }
  const k = cacheKey(provider, ttsModel, provider === 'sarvam' ? JSON.stringify(voice) : ttsSpeaker ?? '', lang, text);
  const hit = cacheGet(k);
  if (hit) {
    voiceStats.cacheHits++;
    return { ok: true, provider, ...hit, cached: true };
  }
  try {
    const out = provider === 'sarvam' ? await sarvamTts(text, lang, voice) : await pollyTts(text, lang);
    cachePut(k, out);
    voiceStats.ok++;
    voiceStats.lastOkAt = new Date().toISOString();
    return { ok: true, provider, ...out, cached: false };
  } catch (e) {
    voiceStats.failed++;
    voiceStats.lastError = String(e.message ?? e).slice(0, 160);
    console.error('tts failed', e);
    return { ok: false, fallback: true, error: voiceStats.lastError };
  }
}

/** Sarvam speech to text. Returns { ok, transcript, language } or { ok:false, fallback:true }. */
export async function transcribe(audioBase64, mimeType, lang) {
  if (!SARVAM_KEY) return { ok: false, fallback: true, error: 'SARVAM_API_KEY is not set' };
  try {
    const type = String(mimeType || 'audio/webm').split(';')[0];
    const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : type.includes('wav') ? 'wav' : 'webm';
    const form = new FormData();
    form.append('file', new Blob([Buffer.from(audioBase64, 'base64')], { type }), `speech.${ext}`);
    form.append('language_code', SARVAM_LANG[lang] ?? 'unknown');
    form.append('mode', 'transcribe');
    const r = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: { 'api-subscription-key': SARVAM_KEY },
      body: form,
      signal: AbortSignal.timeout(25000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Sarvam ${r.status}: ${j?.error?.message ?? 'error'}`);
    return { ok: true, provider: 'sarvam', transcript: String(j.transcript ?? ''), language: j.language_code ?? null };
  } catch (e) {
    console.error('stt failed', e);
    return { ok: false, fallback: true, error: String(e.message ?? e).slice(0, 160) };
  }
}
