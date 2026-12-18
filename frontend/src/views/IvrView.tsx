import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquare, Phone, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { api, type Case, type Health } from '../api';
import type { Notify } from '../App';
import { Button, cx, Segmented } from '../components/ui';

type Lang = 'hi' | 'en';
type Step = 'idle' | 'menu' | 'help' | 'alone' | 'finger' | 'travel' | 'stopped' | 'consent' | 'callbackConsent' | 'done';

interface Caller {
  key: string;
  name: string;
  age: number;
  district: 'lucknow' | 'kanpur' | 'patna';
  districtName: string;
  wardPin: string;
  widow: boolean;
  phone: string;
  note: string;
}
const CALLERS: Caller[] = [
  { key: 'savitri', name: 'Savitri Devi', age: 84, district: 'lucknow', districtName: 'Lucknow', wardPin: '226004', widow: true, phone: '98XXXX4101', note: 'Widow, keypad phone, first call' },
  { key: 'rameshwar', name: 'Rameshwar Yadav', age: 89, district: 'kanpur', districtName: 'Kanpur Nagar', wardPin: '208001', widow: false, phone: '98XXXX4102', note: 'Retired teacher, first call' },
  { key: 'champa', name: 'Champa Kumari', age: 81, district: 'patna', districtName: 'Patna Sadar', wardPin: '800020', widow: true, phone: '98XXXX4103', note: 'Widow, first call' },
  { key: 'kamla', name: 'Kamla Devi', age: 82, district: 'lucknow', districtName: 'Lucknow', wardPin: '226004', widow: true, phone: '98XXXX1100', note: 'Already registered, try option 3' },
];

const P: Record<Lang, Record<string, string | ((x: Record<string, string>) => string)>> = {
  hi: {
    menu: 'प्रमाण साथी में आपका स्वागत है। ठंड में बैंक की लाइन में न लगें। जीवन प्रमाण पत्र की जानकारी के लिए 1 दबाएँ। घर पर अधिकृत पोस्टमैन बुलाने के लिए 2 दबाएँ। अपने अनुरोध की स्थिति के लिए 3 दबाएँ। स्वयंसेवक से बात करने के लिए 4 दबाएँ।',
    help: 'जीवन प्रमाण पत्र अब घर से भी बन सकता है। परिवार के स्मार्टफ़ोन से चेहरे की पहचान से, या अधिकृत पोस्टमैन घर आकर बना सकते हैं। अगर उंगली का निशान नहीं आता, तो आँख या चेहरे से पहचान माँगें। पोस्टमैन बुलाने के लिए 2 दबाएँ। मुख्य मेनू के लिए स्टार दबाएँ।',
    alone: 'क्या आप घर में अकेले रहते हैं? हाँ के लिए 1, नहीं के लिए 2 दबाएँ।',
    finger: 'क्या बैंक में आपका उंगली का निशान पहले फेल हुआ है? हाँ के लिए 1, नहीं के लिए 2 दबाएँ।',
    travel: 'क्या आप घर से बाहर नहीं जा सकते? घर से नहीं निकल सकते तो 1, किसी की मदद से जा सकते हैं तो 2 दबाएँ।',
    stopped: 'क्या इस महीने आपकी पेंशन रुक गई है? हाँ के लिए 1, नहीं के लिए 2 दबाएँ।',
    consent: (x) => `${x.name} जी, ${x.district}, पिन ${x.pin}। क्या आप चाहते हैं कि अधिकृत पोस्टमैन आपसे संपर्क करें? हाँ के लिए 1 दबाएँ। हम आपका आधार नंबर, OTP या PIN कभी नहीं पूछेंगे।`,
    callbackConsent: (x) => `${x.name} जी, क्या आप चाहते हैं कि एक स्वयंसेवक आपको वापस फ़ोन करे? हाँ के लिए 1 दबाएँ।`,
    done: (x) => `धन्यवाद। आपका अनुरोध दर्ज हो गया है। सुबह की ठंड में बैंक न जाएँ। हम दोपहर साढ़े ग्यारह से ढाई बजे के बीच संपर्क करेंगे। आपको SMS भेजा गया है। आपका नंबर ${x.ref} है।`,
    statusNone: 'इस नंबर से कोई अनुरोध नहीं मिला। नया अनुरोध दर्ज करने के लिए 2 दबाएँ।',
    status: (x) => `${x.name} जी, आपके अनुरोध की स्थिति: ${x.status}। मुख्य मेनू के लिए स्टार दबाएँ।`,
    invalid: 'यह विकल्प सही नहीं है। फिर से सुनने के लिए हैश दबाएँ।',
  },
  en: {
    menu: 'Welcome to Praman Saathi. Do not stand in the cold bank queue. For life certificate help, press 1. To get an authorized postman to your home, press 2. For the status of your request, press 3. To talk to a volunteer, press 4.',
    help: 'Your life certificate can now be made from home: with face authentication on a family smartphone, or an authorized postman can come to your house. If your fingerprint does not work, ask for iris or face authentication. To request a postman, press 2. For the main menu, press star.',
    alone: 'Do you live alone? Press 1 for yes, 2 for no.',
    finger: 'Has your fingerprint failed at the bank before? Press 1 for yes, 2 for no.',
    travel: 'Are you unable to leave the house? Press 1 if you cannot leave home, 2 if you can go with help.',
    stopped: 'Has your pension stopped this month? Press 1 for yes, 2 for no.',
    consent: (x) => `${x.name} ji, ${x.district}, pin ${x.pin}. Do you want an authorized postman to contact you? Press 1 for yes. We will never ask for your Aadhaar number, OTP or PIN.`,
    callbackConsent: (x) => `${x.name} ji, do you want a volunteer to call you back? Press 1 for yes.`,
    done: (x) => `Thank you. Your request is registered. Please do not go to the bank in the morning cold. We will contact you between 11:30 and 2:30 in the afternoon. An SMS has been sent. Your reference is ${x.ref}.`,
    statusNone: 'No request found from this number. To register one, press 2.',
    status: (x) => `${x.name} ji, your request status is: ${x.status}. For the main menu, press star.`,
    invalid: 'That option is not valid. Press hash to hear the menu again.',
  },
};

const STATUS_WORDS: Record<Lang, Record<string, string>> = {
  hi: { New: 'दर्ज हो गया, जल्द संपर्क होगा', 'Guidance sent': 'जानकारी भेज दी गई है', Dispatched: 'पोस्टमैन के लिए कतार में', Scheduled: 'पोस्टमैन का समय तय', Verified: 'प्रमाण पत्र बन गया, पेंशन फिर शुरू होगी', Retry: 'दोबारा जाँच होगी, आँख या चेहरे से' },
  en: { New: 'registered, we will contact you soon', 'Guidance sent': 'guidance has been sent', Dispatched: 'queued for a postman visit', Scheduled: 'postman visit scheduled', Verified: 'certificate done, pension will resume', Retry: 'a retry with iris or face is planned' },
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
const SUB: Record<string, string> = { '2': 'ABC', '3': 'DEF', '4': 'GHI', '5': 'JKL', '6': 'MNO', '7': 'PQRS', '8': 'TUV', '9': 'WXYZ', '0': '+' };

interface Line {
  who: 'ivr' | 'key' | 'sys';
  text: string;
}

export default function IvrView({ reload, notify, onCaseCreated, goQueue }: { reload: () => Promise<void>; notify: Notify; onCaseCreated: (id: string) => void; goQueue: () => void }) {
  const [lang, setLang] = useState<Lang>('hi');
  const [caller, setCaller] = useState<Caller>(CALLERS[0]);
  const [step, setStep] = useState<Step>('idle');
  const [caption, setCaption] = useState('');
  const [log, setLog] = useState<Line[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [answers, setAnswers] = useState({ livingAlone: false, fingerprintFailed: false, housebound: false, pensionStopped: true });
  const [result, setResult] = useState<{ sms: string; rank: number; case: Case; payload: unknown } | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const logEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<Health>('/api/health').then(setHealth).catch(() => {});
    return () => {
      window.speechSynthesis?.cancel();
      audioRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: 'nearest' });
  }, [log]);

  const speak = useCallback(
    async (text: string) => {
      setCaption(text);
      setLog((l) => [...l, { who: 'ivr', text }]);
      window.speechSynthesis?.cancel();
      audioRef.current?.pause();
      if (muted) return;
      setSpeaking(true);
      if (health?.tts === 'polly') {
        try {
          const r = await api<{ audio: string }>('/api/tts', { method: 'POST', body: { text, lang } });
          const a = new Audio(`data:audio/mpeg;base64,${r.audio}`);
          audioRef.current = a;
          a.onended = () => setSpeaking(false);
          await a.play();
          return;
        } catch {
          /* fall back to browser speech */
        }
      }
      if (!('speechSynthesis' in window)) return setSpeaking(false);
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      const v = window.speechSynthesis.getVoices().find((x) => x.lang.replace('_', '-').startsWith(u.lang)) ?? window.speechSynthesis.getVoices().find((x) => x.lang.startsWith(lang));
      if (v) u.voice = v;
      u.rate = 0.95;
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
    },
    [lang, muted, health],
  );

  const prompt = (key: string, vars: Record<string, string> = {}) => {
    const p = P[lang][key];
    return typeof p === 'function' ? p(vars) : p;
  };

  const vars = { name: caller.name, district: caller.districtName, pin: caller.wardPin.split('').join(' ') };

  const startCall = () => {
    setLog([{ who: 'sys', text: `${caller.name} dials Praman Saathi from a keypad phone (${caller.phone})` }]);
    setResult(null);
    setAnswers({ livingAlone: false, fingerprintFailed: false, housebound: false, pensionStopped: true });
    setStep('menu');
    void speak(prompt('menu'));
  };

  const endCall = () => {
    window.speechSynthesis?.cancel();
    audioRef.current?.pause();
    setSpeaking(false);
    setStep('idle');
    setCaption('');
    setLog((l) => [...l, { who: 'sys', text: 'Call ended' }]);
  };

  const submit = async (option: 2 | 4, a = answers) => {
    const payload = {
      option,
      lang,
      name: caller.name,
      age: caller.age,
      district: caller.district,
      wardPin: caller.wardPin,
      widow: caller.widow,
      callbackPhone: caller.phone,
      ...a,
    };
    try {
      const r = await api<{ case: Case; rank: number; sms: string }>('/api/ivr', { method: 'POST', body: payload });
      setResult({ ...r, payload });
      setStep('done');
      void speak(prompt('done', { ref: r.case.id.split('').join(' ') }));
      setLog((l) => [...l, { who: 'sys', text: `Case ${r.case.id} created → rank #${r.rank} in the Rescue Queue · SMS sent` }]);
      onCaseCreated(r.case.id);
      await reload();
    } catch (e) {
      notify('err', (e as Error).message);
    }
  };

  const press = async (k: string) => {
    setPressed(k);
    window.setTimeout(() => setPressed(null), 140);
    if (step === 'idle' || step === 'done') return;
    setLog((l) => [...l, { who: 'key', text: k }]);

    if (k === '#') return void speak(caption || prompt('menu'));
    if (k === '*') {
      setStep('menu');
      return void speak(prompt('menu'));
    }

    const yes = k === '1';
    const yn = k === '1' || k === '2';
    switch (step) {
      case 'menu':
      case 'help':
        if (k === '1' && step === 'menu') {
          setStep('help');
          return void speak(prompt('help'));
        }
        if (k === '2') {
          setStep('alone');
          return void speak(prompt('alone'));
        }
        if (k === '3' && step === 'menu') {
          const r = await api<{ case: (Case & { status: string }) | null }>(`/api/ivr/status?phone=${encodeURIComponent(caller.phone)}`);
          if (!r.case) return void speak(prompt('statusNone'));
          return void speak(prompt('status', { name: caller.name, status: STATUS_WORDS[lang][r.case.status] ?? r.case.status }));
        }
        if (k === '4' && step === 'menu') {
          setStep('callbackConsent');
          return void speak(prompt('callbackConsent', vars));
        }
        return void speak(prompt('invalid'));
      case 'alone':
        if (!yn) return void speak(prompt('invalid'));
        setAnswers((a) => ({ ...a, livingAlone: yes }));
        setStep('finger');
        return void speak(prompt('finger'));
      case 'finger':
        if (!yn) return void speak(prompt('invalid'));
        setAnswers((a) => ({ ...a, fingerprintFailed: yes }));
        setStep('travel');
        return void speak(prompt('travel'));
      case 'travel':
        if (!yn) return void speak(prompt('invalid'));
        setAnswers((a) => ({ ...a, housebound: yes }));
        setStep('stopped');
        return void speak(prompt('stopped'));
      case 'stopped':
        if (!yn) return void speak(prompt('invalid'));
        setAnswers((a) => ({ ...a, pensionStopped: yes }));
        setStep('consent');
        return void speak(prompt('consent', vars));
      case 'consent':
        if (k !== '1') {
          setStep('menu');
          return void speak(prompt('menu'));
        }
        return void submit(2);
      case 'callbackConsent':
        if (k !== '1') {
          setStep('menu');
          return void speak(prompt('menu'));
        }
        return void submit(4, { livingAlone: false, fingerprintFailed: false, housebound: false, pensionStopped: true });
    }
  };

  // physical keyboard works too
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
      if (KEYS.includes(e.key)) void press(e.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const inCall = step !== 'idle';

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-6">
      <div className="mb-5">
        <h1 className="text-[24px] leading-tight">Praman Saathi · keypad phone line</h1>
        <p className="mt-1 max-w-2xl text-[13.5px] text-muted">
          Most people stuck in winter queues have no smartphone. They call one number, answer four yes/no questions on the keypad in Hindi or English, and land in the same Rescue Queue as everyone else.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* the phone */}
        <div className="mx-auto w-[300px]">
          <div className="rounded-[44px] bg-gradient-to-b from-slate-800 to-slate-900 p-5 pb-6 shadow-xl ring-1 ring-black/10">
            <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-slate-700" />
            <div className="relative h-[190px] overflow-hidden rounded-xl bg-[#B8D4C8] p-3 font-mono text-[#123B32] shadow-inner">
              <div className="flex items-center justify-between text-[10.5px] font-semibold">
                <span>{inCall ? 'PRAMAN SAATHI' : 'Airtel ▮▮▮▯'}</span>
                <span>{inCall ? (speaking ? '◉ LIVE' : '00:' + String(Math.min(59, log.length * 3)).padStart(2, '0')) : '12:41'}</span>
              </div>
              <AnimatePresence mode="wait">
                <motion.div key={caption || step} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="mt-2 h-[118px] overflow-y-auto text-[12px] leading-snug" lang={lang}>
                  {inCall ? caption : (
                    <>
                      <div className="text-[13px] font-semibold">{caller.name}</div>
                      <div className="mt-1 text-[11px]">Press the green key to call Praman Saathi</div>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
              <div className="absolute bottom-2 left-3 right-3 flex h-5 items-end gap-[3px]">
                {Array.from({ length: 22 }, (_, i) => (
                  <motion.span
                    key={i}
                    className="w-[6px] rounded-sm bg-[#123B32]/70"
                    animate={speaking ? { height: [3, 6 + ((i * 7) % 14), 3] } : { height: 3 }}
                    transition={speaking ? { duration: 0.5 + (i % 5) * 0.08, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
                  />
                ))}
              </div>
            </div>

            <div className="mt-4 flex justify-between px-2">
              <motion.button whileTap={{ scale: 0.9 }} onClick={startCall} disabled={inCall && step !== 'done'} className="flex h-11 w-20 items-center justify-center rounded-2xl bg-emerald-500 text-white disabled:opacity-40" aria-label="Call">
                <Phone className="size-5" />
              </motion.button>
              <motion.button whileTap={{ scale: 0.9 }} onClick={endCall} disabled={!inCall} className="flex h-11 w-20 items-center justify-center rounded-2xl bg-red-500 text-white disabled:opacity-40" aria-label="End call">
                <PhoneOff className="size-5" />
              </motion.button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {KEYS.map((k) => (
                <motion.button
                  key={k}
                  onClick={() => press(k)}
                  animate={pressed === k ? { scale: 0.88, backgroundColor: '#475569' } : { scale: 1, backgroundColor: '#334155' }}
                  transition={{ type: 'spring', stiffness: 700, damping: 22 }}
                  className="flex h-12 flex-col items-center justify-center rounded-2xl text-white"
                  aria-label={`Key ${k}`}
                >
                  <span className="font-mono text-[19px] font-semibold leading-none">{k}</span>
                  <span className="mt-0.5 text-[8.5px] tracking-widest text-slate-400">{SUB[k] ?? ''}</span>
                </motion.button>
              ))}
            </div>
          </div>
          <p className="mt-3 text-center text-[11.5px] text-muted">Simulated keypad phone. Your keyboard's number keys work too.</p>
        </div>

        {/* controls + transcript */}
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-4">
            <div>
              <div className="mb-1 text-[12px] font-semibold text-muted">Caller</div>
              <select
                value={caller.key}
                disabled={inCall && step !== 'done'}
                onChange={(e) => setCaller(CALLERS.find((c) => c.key === e.target.value)!)}
                className="h-9 w-full max-w-[420px] rounded-lg border border-line bg-white px-2.5 text-[13.5px]"
              >
                {CALLERS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}, {c.age} · {c.districtName} — {c.note}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="mb-1 text-[12px] font-semibold text-muted">Language</div>
              <Segmented value={lang} onChange={setLang} options={[{ value: 'hi', label: 'हिन्दी' }, { value: 'en', label: 'English' }]} />
            </div>
            <div className="ml-auto text-right">
              <button onClick={() => setMuted((m) => !m)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold text-muted hover:bg-slate-100">
                {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />} {muted ? 'Voice off' : 'Voice on'}
              </button>
              <div className="text-[11px] text-muted">{health?.tts === 'polly' ? 'Voice: Amazon Polly (Kajal)' : 'Voice: browser speech (Polly on AWS)'}</div>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-white">
            <div className="border-b border-line px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wide text-muted">Call transcript</div>
            <div className="max-h-[300px] space-y-2 overflow-y-auto p-4">
              {log.length === 0 && <div className="text-[13px] text-muted">Pick a caller and press the green key. Try: 2 → 1 → 1 → 1 → 1 → 1.</div>}
              {log.map((l, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={cx('text-[13px]', l.who === 'key' && 'text-right')}>
                  {l.who === 'ivr' && (
                    <span lang={lang} className="inline-block max-w-[90%] rounded-xl rounded-tl-sm bg-ivr-soft px-3 py-2 text-ink">
                      {l.text}
                    </span>
                  )}
                  {l.who === 'key' && <span className="num inline-flex size-8 items-center justify-center rounded-lg bg-ink font-semibold text-white">{l.text}</span>}
                  {l.who === 'sys' && <span className="text-[12px] font-semibold text-muted">— {l.text}</span>}
                </motion.div>
              ))}
              <div ref={logEnd} />
            </div>
          </div>

          <AnimatePresence>
            {result && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
                <div className="flex items-start gap-3 rounded-xl border border-teal-200 bg-ivr-soft p-4">
                  <MessageSquare className="mt-0.5 size-5 shrink-0 text-ivr" />
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-ivr">SMS to {caller.phone} (simulated)</div>
                    <p lang={lang} className="mt-0.5 text-[13.5px] text-ink">
                      {result.sms}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-4">
                  <div className="text-[13.5px]">
                    <span className="font-semibold">{result.case.name}</span> is now <span className="num font-semibold text-crit">#{result.rank}</span> in the Rescue Queue.
                  </div>
                  <Button className="ml-auto" onClick={goQueue}>
                    See the queue
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
