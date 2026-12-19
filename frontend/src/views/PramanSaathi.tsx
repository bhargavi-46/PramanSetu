import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, MessageSquareText, Mic, Phone, PhoneOff, Send, Volume2, VolumeX } from 'lucide-react';
import { api, type Case, type IntakeFlags } from '../api';
import { LANGS, langName, useI18n, type Lang, type TKey } from '../i18n';
import { useApp } from '../state';
import { CALLERS, DISTRICT_IDS, DISTRICT_PINS, type Caller } from '../data/callers';
import { beep, browserVoiceFor, listen, recognitionSupported, speak, stopSpeaking, type VoiceMode } from '../utils/audio';
import { translatorFor } from '../components/CaseDrawer';
import { Button, Card, Field, Toggle, cx, inputCls } from '../components/ui';

type Step = 'idle' | 'dialing' | 'menu' | 'alone' | 'finger' | 'travel' | 'stopped' | 'voice' | 'consent' | 'status' | 'done';
type Line = { who: 'ivr' | 'caller'; text: string };
type Answers = { option: number; livingAlone: boolean; fingerprintFailed: boolean; housebound: boolean; pensionStopped: boolean; voice: boolean };

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
const QUESTIONS: Step[] = ['alone', 'finger', 'travel', 'stopped'];
const PROMPT: Partial<Record<Step, TKey>> = { menu: 'ivr.welcome', alone: 'ivr.alone', finger: 'ivr.finger', travel: 'ivr.travel', stopped: 'ivr.stopped', consent: 'ivr.consent', voice: 'ivr.voicePrompt' };

function Wave({ active, className }: { active: boolean; className?: string }) {
  return (
    <div className={cx('wave flex h-6 items-center', className)} aria-hidden>
      {Array.from({ length: 18 }, (_, i) => (
        <span key={i} style={{ animationDelay: `${(i % 6) * 0.11}s`, animationPlayState: active ? 'running' : 'paused', opacity: active ? 1 : 0.25 }} />
      ))}
    </div>
  );
}

export function PramanSaathi() {
  const { health, go, openCase, setHighlightId, refresh, errorText, notify } = useApp();
  const { t, tx } = useI18n();
  const [callerId, setCallerId] = useState(CALLERS[0].id);
  const [custom, setCustom] = useState<Caller>({ ...CALLERS[0], id: 'custom', name: '', age: 82, says: '' });
  const caller = callerId === 'custom' ? custom : CALLERS.find((c) => c.id === callerId)!;
  const ivr = translatorFor(caller.lang);

  const [step, setStep] = useState<Step>('idle');
  const [lines, setLines] = useState<Line[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceMode, setVoiceMode] = useState<VoiceMode | null>(null);
  const [muted, setMuted] = useState(false);
  const [voiceFirst, setVoiceFirst] = useState(false);
  const [typed, setTyped] = useState('');
  const [flags, setFlags] = useState<IntakeFlags | null>(null);
  const [result, setResult] = useState<{ c: Case; rank: number; sms: string } | null>(null);
  const answers = useRef<Answers>({ option: 1, livingAlone: false, fingerprintFailed: false, housebound: false, pensionStopped: true, voice: false });
  const callId = useRef(0);
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: 'smooth' });
  }, [lines]);
  useEffect(() => () => stopSpeaking(), []);
  // voices load asynchronously in Chrome
  const [, force] = useState(0);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const h = () => force((n) => n + 1);
    speechSynthesis.addEventListener('voiceschanged', h);
    return () => speechSynthesis.removeEventListener('voiceschanged', h);
  }, []);

  const say = useCallback(
    async (text: string) => {
      const id = callId.current;
      setLines((l) => [...l, { who: 'ivr', text }]);
      setSpeaking(true);
      await speak(text, caller.lang, { serverLangs: health?.ttsLangs ?? [], muted, onStart: setVoiceMode });
      if (id === callId.current) setSpeaking(false);
    },
    [caller.lang, health?.ttsLangs, muted],
  );

  const enter = useCallback(
    (s: Step) => {
      setStep(s);
      const key = PROMPT[s];
      if (key) say(ivr.t(key));
    },
    [say, ivr],
  );

  const hangup = () => {
    callId.current++;
    stopSpeaking();
    setSpeaking(false);
    setListening(false);
    setStep('idle');
  };

  const call = async () => {
    callId.current++;
    if (callerId === 'custom' && custom.name.trim().length < 2) return notify(t('err.VALIDATION'), 'error');
    setLines([]);
    setResult(null);
    setFlags(null);
    answers.current = { option: 1, livingAlone: false, fingerprintFailed: false, housebound: false, pensionStopped: true, voice: false };
    setStep('dialing');
    setLines([{ who: 'ivr', text: t('s.dialing') }]);
    for (let i = 0; i < 2; i++) {
      beep('#', 420);
      await new Promise((r) => setTimeout(r, 700));
    }
    setLines([]);
    enter('menu');
  };

  const submit = async () => {
    const a = answers.current;
    try {
      const r = await api<{ case: Case; rank: number }>('/api/ivr', {
        method: 'POST',
        json: {
          option: a.option,
          voice: a.voice,
          name: caller.name.trim(),
          age: caller.age,
          district: caller.district,
          wardPin: caller.wardPin,
          lang: caller.lang,
          callbackPhone: caller.callbackPhone,
          widow: caller.widow,
          livingAlone: a.livingAlone,
          fingerprintFailed: a.fingerprintFailed,
          housebound: a.housebound,
          pensionStopped: a.pensionStopped,
        },
      });
      setStep('done');
      setResult({ c: r.case, rank: r.rank, sms: ivr.t('ivr.sms', { name: caller.name, id: r.case.id }) });
      await say(ivr.t('ivr.done', { name: caller.name, id: r.case.id }));
      refresh().catch(() => {});
    } catch (e) {
      notify(errorText(e), 'error');
      hangup();
    }
  };

  const statusLookup = async () => {
    setStep('status');
    try {
      const r = await api<{ case: Case | null }>(`/api/ivr/status?phone=${encodeURIComponent(caller.callbackPhone)}`);
      const c = r.case;
      if (!c) return say(ivr.t('ivr.statusNone'));
      let text = ivr.t('ivr.status', { name: c.name, status: ivr.tx(`status.${c.status}`) });
      if (c.slot && c.safetyCode && c.status === 'scheduled') text += ' ' + ivr.t('ivr.statusVisit', { slot: c.slot, code: c.safetyCode.split('').join(' ') });
      await say(text);
    } catch (e) {
      notify(errorText(e), 'error');
    }
  };

  const press = (k: string) => {
    beep(k);
    if (step === 'idle' || step === 'dialing' || step === 'done') return;
    stopSpeaking();
    setSpeaking(false);
    setLines((l) => [...l, { who: 'caller', text: `⌨ ${k}` }]);
    const a = answers.current;
    if (k === '*') return enter('menu');
    if (step === 'menu') {
      if (k === '3') return statusLookup();
      if (!['1', '2', '4'].includes(k)) return say(ivr.t('ivr.invalid'));
      a.option = Number(k);
      if (k === '4') return enter('consent');
      return enter(voiceFirst ? 'voice' : 'alone');
    }
    if (QUESTIONS.includes(step) || step === 'consent') {
      if (k !== '1' && k !== '2') return say(ivr.t('ivr.invalid'));
      const yes = k === '1';
      if (step === 'alone') a.livingAlone = yes;
      if (step === 'finger') a.fingerprintFailed = yes;
      if (step === 'travel') a.housebound = !yes;
      if (step === 'stopped') a.pensionStopped = yes;
      if (step === 'consent') {
        if (!yes) {
          say(ivr.t('ivr.noconsent'));
          return setStep('done');
        }
        return submit();
      }
      const next = QUESTIONS[QUESTIONS.indexOf(step) + 1];
      return enter(next ?? 'consent');
    }
  };

  // physical keyboard works as the keypad
  const pressRef = useRef(press);
  pressRef.current = press;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (KEYS.includes(e.key)) pressRef.current(e.key);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const understand = async (text: string) => {
    if (!text.trim()) return;
    setLines((l) => [...l, { who: 'caller', text }]);
    try {
      const r = await api<{ source: string; flags: IntakeFlags }>('/api/intake/parse', { method: 'POST', json: { text, lang: caller.lang } });
      const f = r.flags;
      setFlags(f);
      Object.assign(answers.current, { voice: true, livingAlone: f.livingAlone, fingerprintFailed: f.fingerprintFailed, housebound: f.housebound, pensionStopped: true });
      enter('consent');
    } catch (e) {
      notify(errorText(e), 'error');
    }
  };

  const speakNow = async () => {
    if (!recognitionSupported()) return notify(t('s.noRecognition'), 'info');
    stopSpeaking();
    setListening(true);
    try {
      const heard = await listen(caller.lang).promise;
      await understand(heard);
    } catch {
      notify(t('s.noRecognition'), 'info');
    } finally {
      setListening(false);
    }
  };

  const noVoice = !muted && !(health?.ttsLangs ?? []).includes(caller.lang) && !browserVoiceFor(caller.lang);
  const flagText = flags
    ? (Object.entries(flags) as [keyof IntakeFlags, unknown][]).filter(([k, v]) => k !== 'age' && v).map(([k]) => tx(`flag.${k}`)).join(', ') || t('flag.none')
    : '';
  const inCall = step !== 'idle' && step !== 'done';

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className="max-w-3xl">
        <h1 className="text-3xl">{t('s.title')}</h1>
        <p className="mt-1 text-muted">{t('s.lead')}</p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[22rem_1fr]">
        {/* phone */}
        <div className="mx-auto w-full max-w-[22rem]">
          <div className="rounded-[2.2rem] border-[10px] border-[#1E2A32] bg-[#24323C] p-4 text-white shadow-2xl">
            <div className="rounded-2xl bg-[#B9D3B0] p-3 font-mono text-[#1E2A32]">
              <div className="flex items-center justify-between text-[0.7rem]">
                <span>1800-PRAMAN</span>
                <span>{langName(caller.lang)}</span>
              </div>
              <div className="mt-1 truncate text-[0.95rem] font-semibold">{caller.name || '—'}</div>
              <Wave active={speaking || listening} className="mt-1 text-[#1E2A32]" />
              <div className="text-[0.68rem]">{listening ? t('s.listening') : inCall ? '●' : t('s.call')}</div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {KEYS.map((k) => (
                <motion.button key={k} whileTap={{ scale: 0.9 }} onClick={() => press(k)} className="h-12 rounded-2xl bg-[#3A4A55] font-mono text-xl font-semibold shadow-inner hover:bg-[#465863]">
                  {k}
                </motion.button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button onClick={call} disabled={inCall} className="flex h-12 items-center justify-center rounded-2xl bg-[#16A34A] disabled:opacity-40" aria-label={t('s.call')}>
                <Phone size={22} />
              </button>
              <button onClick={hangup} disabled={!inCall} className="flex h-12 items-center justify-center rounded-2xl bg-[#DC2626] disabled:opacity-40" aria-label={t('s.end')}>
                <PhoneOff size={22} />
              </button>
            </div>
          </div>
          <p className="mt-2 text-center text-[0.74rem] text-muted">{t('s.simulated')}</p>
        </div>

        <div className="space-y-4">
          {/* caller + settings */}
          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap gap-2">
              {CALLERS.map((c) => (
                <button key={c.id} disabled={inCall} onClick={() => setCallerId(c.id)} className={cx('rounded-xl border px-3 py-2 text-left text-[0.8rem] transition disabled:opacity-50', callerId === c.id ? 'border-teal bg-teal-soft' : 'border-line hover:border-line-strong')}>
                  <div className="font-semibold">{c.name}, {c.age}</div>
                  <div className="text-muted">{tx(`district.${c.district}`)} · {langName(c.lang)}</div>
                </button>
              ))}
              <button disabled={inCall} onClick={() => setCallerId('custom')} className={cx('rounded-xl border border-dashed px-3 py-2 text-[0.8rem] font-semibold disabled:opacity-50', callerId === 'custom' ? 'border-teal bg-teal-soft' : 'border-line-strong')}>
                + {t('s.custom')}
              </button>
            </div>
            {callerId === 'custom' && (
              <div className="grid gap-3 sm:grid-cols-4">
                <Field label={t('r.name')}><input className={inputCls} value={custom.name} maxLength={60} onChange={(e) => setCustom({ ...custom, name: e.target.value })} /></Field>
                <Field label={t('r.age')}><input className={`${inputCls} num`} type="number" min={50} max={115} value={custom.age} onChange={(e) => setCustom({ ...custom, age: Number(e.target.value) })} /></Field>
                <Field label={t('r.district')}>
                  <select className={inputCls} value={custom.district} onChange={(e) => setCustom({ ...custom, district: e.target.value, wardPin: DISTRICT_PINS[e.target.value][0] })}>
                    {DISTRICT_IDS.map((d) => <option key={d} value={d}>{tx(`district.${d}`)}</option>)}
                  </select>
                </Field>
                <Field label={t('r.lang')}>
                  <select className={inputCls} value={custom.lang} onChange={(e) => setCustom({ ...custom, lang: e.target.value as Lang })}>
                    {LANGS.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
                  </select>
                </Field>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-4 border-t border-line pt-3">
              <Toggle checked={voiceFirst} onChange={setVoiceFirst} label={<span className="inline-flex items-center gap-1"><Mic size={15} /> {t('s.voiceFirst')}</span>} />
              <Toggle checked={!muted} onChange={(v) => setMuted(!v)} label={<span className="inline-flex items-center gap-1">{muted ? <VolumeX size={15} /> : <Volume2 size={15} />} {t('s.mute')}</span>} />
              {voiceMode && <span className="text-[0.76rem] text-muted">{t('s.voice', { voice: t(`s.voice.${voiceMode}` as TKey) })}</span>}
            </div>
            {noVoice && <div className="rounded-xl bg-weather-soft px-3 py-2 text-[0.8rem] text-weather">{t('s.noVoice', { lang: langName(caller.lang) })}</div>}
          </Card>

          {/* transcript with large subtitles */}
          <Card className="p-4">
            <div className="mb-2 text-[0.76rem] font-bold uppercase tracking-wide text-muted">{t('s.transcript')}</div>
            <div ref={transcriptRef} className="max-h-80 min-h-40 space-y-2 overflow-y-auto pr-1" lang={caller.lang}>
              {lines.length === 0 && <p className="text-[0.88rem] text-muted">{t('s.idle')}</p>}
              {lines.map((l, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cx('flex', l.who === 'caller' && 'justify-end')}>
                  <div className={cx('max-w-[85%] rounded-2xl px-3.5 py-2', l.who === 'ivr' ? 'bg-teal-soft text-ink' : 'bg-saffron text-white', l.who === 'ivr' && i === lines.length - 1 && speaking && 'ring-2 ring-teal/40', l.who === 'ivr' && voiceMode === 'subtitles' ? 'text-[1.08rem] font-medium' : 'text-[0.9rem]')}>
                    {l.text}
                  </div>
                </motion.div>
              ))}
            </div>
            {step === 'voice' && (
              <div className="mt-3 space-y-2 rounded-xl border border-line bg-canvas p-3">
                <div className="text-[0.8rem] text-muted">{t('s.voiceHint', { example: caller.says || t('s.example') })}</div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={speakNow} disabled={listening}><Mic size={15} /> {listening ? t('s.listening') : t('s.speak')}</Button>
                  {caller.says && <Button size="sm" variant="outline" onClick={() => understand(caller.says)}>“{caller.says.slice(0, 28)}…”</Button>}
                </div>
                <div className="flex gap-2">
                  <input className={`${inputCls} !py-1.5`} placeholder={t('s.typeInstead')} value={typed} onChange={(e) => setTyped(e.target.value)} />
                  <Button size="sm" variant="outline" onClick={() => { understand(typed); setTyped(''); }} aria-label={t('s.send')}><Send size={15} /></Button>
                </div>
              </div>
            )}
            {flags && <div className="mt-2 text-[0.8rem] font-medium text-teal">{t('s.understood', { flags: flagText })}</div>}
          </Card>

          {/* SMS + handoff */}
          <AnimatePresence>
            {result && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid gap-4 md:grid-cols-2">
                <Card className="p-4">
                  <div className="mb-2 flex items-center gap-1.5 text-[0.76rem] font-bold uppercase tracking-wide text-muted"><MessageSquareText size={15} /> {t('s.sms')}</div>
                  <div className="rounded-2xl rounded-tl-sm bg-[#E9F7EF] p-3 text-[0.88rem]" lang={caller.lang}>{result.sms}</div>
                </Card>
                <Card className="relative overflow-hidden p-4">
                  <motion.div initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.3, type: 'spring' }} className="space-y-2">
                    <div className="text-[0.8rem] text-muted">{t('s.landed', { id: result.c.id, rank: result.rank })}</div>
                    <div className="flex items-baseline gap-2">
                      <motion.span initial={{ scale: 2.2 }} animate={{ scale: 1 }} transition={{ delay: 0.6, type: 'spring' }} className="num text-5xl font-bold text-teal">#{result.rank}</motion.span>
                      <span className="font-semibold">{result.c.name}</span>
                    </div>
                    <div className="text-[0.84rem]">{tx(`band.${result.c.score.band}`)} · <span className="num">{result.c.score.total}</span>/100</div>
                    <Button size="sm" onClick={() => { go('queue'); setHighlightId(result.c.id); setTimeout(() => openCase(result.c.id), 400); }}>
                      {t('s.openQueue')} <ArrowRight size={15} />
                    </Button>
                  </motion.div>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
