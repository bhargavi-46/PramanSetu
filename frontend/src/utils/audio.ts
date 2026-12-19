import { api } from '../api';
import { bcp47, type Lang } from '../i18n';

// ---------- DTMF keypad tones (real phone key sounds, Web Audio API) ----------
const DTMF: Record<string, [number, number]> = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
  '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
  '*': [941, 1209], '0': [941, 1336], '#': [941, 1477],
};
let ctx: AudioContext | null = null;

export function beep(key: string, ms = 140) {
  const f = DTMF[key];
  if (!f) return;
  try {
    ctx ??= new AudioContext();
    const gain = ctx.createGain();
    gain.gain.value = 0.08;
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    for (const freq of f) {
      const o = ctx.createOscillator();
      o.frequency.value = freq;
      o.connect(gain);
      o.start(now);
      o.stop(now + ms / 1000);
    }
  } catch {
    /* audio not available: silent keypad */
  }
}

// ---------- text to speech: Polly (server) -> browser voice -> subtitles ----------
export type VoiceMode = 'polly' | 'browser' | 'subtitles';

export function browserVoiceFor(lang: Lang): SpeechSynthesisVoice | null {
  if (!('speechSynthesis' in window)) return null;
  const want = bcp47(lang).toLowerCase();
  const voices = speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.toLowerCase() === want) ??
    voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(lang)) ??
    null
  );
}

let current: HTMLAudioElement | null = null;

export function stopSpeaking() {
  current?.pause();
  current = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

/**
 * Speaks text and resolves when finished. Reports which voice was used.
 * `onBoundary` lets the UI highlight subtitles; it receives the char index.
 */
export async function speak(
  text: string,
  lang: Lang,
  opts: { serverLangs: string[]; muted: boolean; onStart?: (mode: VoiceMode) => void },
): Promise<VoiceMode> {
  stopSpeaking();
  if (opts.muted) {
    opts.onStart?.('subtitles');
    await new Promise((r) => setTimeout(r, Math.min(6000, 900 + text.length * 35)));
    return 'subtitles';
  }
  if (opts.serverLangs.includes(lang)) {
    try {
      const r = await api<{ audio: string }>('/api/tts', { method: 'POST', json: { text, lang } });
      const audio = new Audio(`data:audio/mp3;base64,${r.audio}`);
      current = audio;
      opts.onStart?.('polly');
      await new Promise<void>((res) => {
        audio.onended = () => res();
        audio.onerror = () => res();
        audio.play().catch(() => res());
      });
      return 'polly';
    } catch {
      /* fall through to the browser voice */
    }
  }
  const voice = browserVoiceFor(lang);
  if (voice) {
    opts.onStart?.('browser');
    await new Promise<void>((res) => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 0.92;
      u.onend = () => res();
      u.onerror = () => res();
      speechSynthesis.speak(u);
      setTimeout(res, 25000);
    });
    return 'browser';
  }
  opts.onStart?.('subtitles');
  await new Promise((r) => setTimeout(r, Math.min(7000, 1200 + text.length * 45)));
  return 'subtitles';
}

// ---------- speech recognition ----------
type Rec = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function recognitionSupported() {
  const w = window as unknown as Record<string, unknown>;
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function listen(lang: Lang): { promise: Promise<string>; stop: () => void } {
  const w = window as unknown as Record<string, new () => Rec>;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return { promise: Promise.reject(new Error('unsupported')), stop: () => {} };
  const rec = new Ctor();
  rec.lang = bcp47(lang);
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  const promise = new Promise<string>((resolve, reject) => {
    let got = '';
    rec.onresult = (e) => {
      got = Array.from(e.results).map((r) => r[0]?.transcript ?? '').join(' ');
    };
    rec.onerror = (e) => reject(e);
    rec.onend = () => (got ? resolve(got) : reject(new Error('no speech')));
  });
  rec.start();
  return { promise, stop: () => rec.stop() };
}
