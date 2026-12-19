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

// ---------- text to speech: server voice (Sarvam / Polly) -> browser voice -> subtitles ----------
export type VoiceMode = 'sarvam' | 'polly' | 'browser' | 'subtitles';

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

export interface SpeakOpts {
  /** languages the server can voice (from /api/health) */
  serverLangs: string[];
  muted: boolean;
  onStart?: (mode: VoiceMode) => void;
  /** 0..1 loudness, ~60 times a second while speaking (drives SOBO's mouth) */
  onLevel?: (level: number) => void;
  /** 0..1 share of the text already spoken (drives karaoke subtitles) */
  onProgress?: (fraction: number) => void;
}

type TtsReply = { ok: true; provider: 'sarvam' | 'polly'; audioBase64: string; mimeType: string } | { ok: false; fallback: true; error: string };

// Same text in the same language is fetched once per page load.
const clipCache = new Map<string, Promise<TtsReply>>();
function fetchClip(text: string, lang: Lang) {
  const key = `${lang}|${text}`;
  let p = clipCache.get(key);
  if (!p) {
    p = api<TtsReply>('/api/tts', { method: 'POST', json: { text, lang } }).catch((e) => ({ ok: false, fallback: true, error: String(e) }) as TtsReply);
    clipCache.set(key, p);
    p.then((r) => !r.ok && clipCache.delete(key));
  }
  return p;
}
/** Start fetching a clip early so it plays the moment it is needed. */
export const preloadSpeech = (text: string, lang: Lang, serverLangs: string[]) => {
  if (serverLangs.includes(lang)) fetchClip(text, lang);
};

let current: HTMLAudioElement | null = null;
let stopLoop: (() => void) | null = null;
let finishCurrent: (() => void) | null = null;
let generation = 0;

export function stopSpeaking() {
  generation++;
  current?.pause();
  current = null;
  stopLoop?.();
  stopLoop = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  finishCurrent?.();
  finishCurrent = null;
}

function frameLoop(fn: () => void) {
  let id = 0;
  const tick = () => {
    fn();
    id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

/** Plays audio through an AnalyserNode so the guide's mouth follows the real voice. */
async function playClip(src: string, opts: SpeakOpts) {
  const audio = new Audio(src);
  current = audio;
  let analyser: AnalyserNode | null = null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') await ctx.resume();
    const node = ctx.createMediaElementSource(audio);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.55;
    node.connect(analyser);
    analyser.connect(ctx.destination);
  } catch {
    analyser = null; // plays directly; the mouth uses the gentle pulse instead
  }
  const bins = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
  await new Promise<void>((res) => {
    finishCurrent = res;
    audio.onended = () => res();
    audio.onerror = () => res();
    audio.onplay = () => {
      stopLoop = frameLoop(() => {
        if (analyser && bins) {
          analyser.getByteFrequencyData(bins);
          // speech energy sits roughly in the first quarter of the spectrum
          let sum = 0;
          const n = Math.floor(bins.length / 4);
          for (let i = 2; i < n; i++) sum += bins[i];
          opts.onLevel?.(Math.min(1, sum / (n - 2) / 140));
        } else {
          opts.onLevel?.(0.5 + 0.5 * Math.sin(performance.now() / 70));
        }
        if (audio.duration) opts.onProgress?.(Math.min(1, audio.currentTime / audio.duration));
      });
    };
    audio.play().catch(() => res());
  });
  stopLoop?.();
  stopLoop = null;
  opts.onLevel?.(0);
  opts.onProgress?.(1);
}

/** Speaks text and resolves when finished. Reports which voice was used. */
export async function speak(text: string, lang: Lang, opts: SpeakOpts): Promise<VoiceMode> {
  stopSpeaking();
  const gen = generation;
  const subtitles = async () => {
    opts.onStart?.('subtitles');
    const ms = Math.min(9000, 1400 + text.length * 55);
    const t0 = performance.now();
    await new Promise<void>((res) => {
      finishCurrent = res;
      stopLoop = frameLoop(() => {
        const f = (performance.now() - t0) / ms;
        opts.onProgress?.(Math.min(1, f));
        if (f >= 1) res();
      });
    });
    stopLoop?.();
    stopLoop = null;
    return 'subtitles' as const;
  };
  if (opts.muted) return subtitles();

  if (opts.serverLangs.includes(lang)) {
    const r = await fetchClip(text, lang);
    if (gen !== generation) return 'subtitles';
    if (r.ok) {
      opts.onStart?.(r.provider);
      await playClip(`data:${r.mimeType};base64,${r.audioBase64}`, opts);
      return r.provider;
    }
  }

  const voice = browserVoiceFor(lang);
  if (voice) {
    opts.onStart?.('browser');
    await new Promise<void>((res) => {
      finishCurrent = res;
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 0.92;
      u.onboundary = (e) => opts.onProgress?.(Math.min(1, (e.charIndex + (e.charLength || 1)) / text.length));
      u.onend = () => res();
      u.onerror = () => res();
      speechSynthesis.speak(u);
      // browsers do not expose the voice's loudness: a soft talking pulse instead
      stopLoop = frameLoop(() => opts.onLevel?.(speechSynthesis.speaking ? 0.5 + 0.5 * Math.sin(performance.now() / 85) : 0));
      setTimeout(res, 30000);
    });
    stopLoop?.();
    stopLoop = null;
    opts.onLevel?.(0);
    opts.onProgress?.(1);
    return 'browser';
  }
  return subtitles();
}

/** Splits text into short lines for karaoke subtitles, and finds the line being spoken. */
export function subtitleLines(text: string): string[] {
  return text
    .split(/(?<=[.!?।॥?!])\s+/u)
    .flatMap((s) => (s.length > 90 ? s.split(/(?<=[,;:—])\s+/u) : [s]))
    .map((s) => s.trim())
    .filter(Boolean);
}
export function activeLine(lines: string[], fraction: number): number {
  const total = lines.reduce((a, l) => a + l.length, 0) || 1;
  let acc = 0;
  for (let i = 0; i < lines.length; i++) {
    acc += lines[i].length;
    if (fraction * total < acc) return i;
  }
  return lines.length - 1;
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

// ---------- recording for server speech to text (Sarvam Saaras) ----------
export const recordingSupported = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/**
 * Records one spoken sentence. Stops after ~1.4 s of silence once speech has started,
 * after `maxMs`, or when `stop()` is called. Resolves with base64 audio.
 */
export function recordSpeech(maxMs = 12000, onLevel?: (l: number) => void): { promise: Promise<{ audioBase64: string; mimeType: string }>; stop: () => void } {
  let stopFn = () => {};
  const promise = (async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mimeType = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') await ctx.resume();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    const src = ctx.createMediaStreamSource(stream);
    src.connect(analyser);
    const bins = new Uint8Array(analyser.fftSize);
    let heard = false;
    let quietSince = performance.now();
    const t0 = performance.now();
    const done = new Promise<void>((res) => (rec.onstop = () => res()));
    stopFn = () => rec.state === 'recording' && rec.stop();
    rec.start(250);
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(bins);
      let peak = 0;
      for (const b of bins) peak = Math.max(peak, Math.abs(b - 128));
      const level = Math.min(1, peak / 64);
      onLevel?.(level);
      const now = performance.now();
      if (level > 0.12) {
        heard = true;
        quietSince = now;
      }
      if ((heard && now - quietSince > 1400) || now - t0 > maxMs) stopFn();
    }, 60);
    await done;
    clearInterval(timer);
    src.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    onLevel?.(0);
    const blob = new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { audioBase64: btoa(bin), mimeType: blob.type };
  })();
  return { promise, stop: () => stopFn() };
}
