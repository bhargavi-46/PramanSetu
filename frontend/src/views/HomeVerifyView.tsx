import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { api, type Briefing, type Role, type Score } from '../api';
import type { Notify } from '../App';
import { BandText, Button, CHANNEL_SHORT, cx, Field, inputCls } from '../components/ui';

interface Answers {
  name: string;
  age: string;
  district: string;
  phoneType: string;
  biometricStatus: string;
  mobility: string;
  livingAlone: boolean;
  pensionStopped: boolean;
  widow: boolean;
}
const START: Answers = { name: '', age: '', district: 'lucknow', phoneType: '', biometricStatus: '', mobility: '', livingAlone: false, pensionStopped: true, widow: false };

type Rec = { channel: 'IPPB Doorstep' | 'Caregiver Face Auth' | 'Midday Bank Slot'; reasons: string[] };

const NEXT_STEPS: Record<Rec['channel'], string[]> = {
  'Caregiver Face Auth': [
    'On the family Android phone, install UIDAI\'s AadhaarFaceRD app and the official Jeevan Pramaan face app (use only the links on jeevanpramaan.gov.in).',
    'Sit your parent near a window in daylight, glasses off, face the camera.',
    'Enter the pension details on screen yourself. Never read an OTP to anyone who calls you.',
    'Keep the Pramaan ID the app shows; the bank updates the pension automatically.',
  ],
  'IPPB Doorstep': [
    'We add your parent to the Rescue Queue; the coordinator books an authorized IPPB agent.',
    'The agent comes between 11:30 and 14:30 and generates the certificate on their own device.',
    'Keep the Aadhaar card, pension passbook and PPO number on paper ready.',
    'Warm their hands in lukewarm water before the scan.',
  ],
  'Midday Bank Slot': [
    'Go between 12:00 and 15:00, the warmest part of the day, never at opening time.',
    'Carry the Aadhaar card, pension passbook and PPO number on paper.',
    'If the fingerprint fails, ask for iris or face authentication on the spot.',
    'Wear gloves on the way; warm the hands before scanning.',
  ],
};

export default function HomeVerifyView({ role, notify, reload }: { role: Role; notify: Notify; reload: () => Promise<void> }) {
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>(START);
  const [res, setRes] = useState<{ recommendation: Rec; score: Score; briefing: Briefing } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [referred, setReferred] = useState(false);
  const [scriptShown, setScriptShown] = useState(false);
  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA((x) => ({ ...x, [k]: v }));

  const steps = [
    { title: 'Who are you checking for?', ok: a.age !== '' && Number(a.age) >= 50 },
    { title: 'Which phone is at home?', ok: !!a.phoneType },
    { title: 'Has the fingerprint worked?', ok: !!a.biometricStatus },
    { title: 'Can they travel?', ok: !!a.mobility },
  ];

  const run = async (ai = false) => {
    if (ai) setAiLoading(true);
    try {
      const r = await api<{ recommendation: Rec; score: Score; briefing: Briefing }>('/api/homecheck', { method: 'POST', body: { ...a, age: Number(a.age), ai } });
      setRes(r);
      if (ai) setScriptShown(true);
      else setStep(4);
    } catch (e) {
      notify('err', (e as Error).message);
    } finally {
      setAiLoading(false);
    }
  };

  const refer = async () => {
    try {
      await api('/api/cases', {
        method: 'POST',
        body: { ...a, name: a.name || 'Unnamed senior', age: Number(a.age), wardPin: { lucknow: '226010', kanpur: '208012', patna: '800001' }[a.district], consentConfirmed: true, category: a.widow ? 'Widow family pensioner' : 'State pensioner' },
      });
      setReferred(true);
      notify('ok', 'Added to the Rescue Queue');
      await reload();
    } catch (e) {
      notify('err', (e as Error).message);
    }
  };

  const choice = (k: 'phoneType' | 'biometricStatus' | 'mobility', opts: [string, string, string][]) => (
    <div className="grid gap-2">
      {opts.map(([v, l, d]) => (
        <button
          key={v}
          onClick={() => set(k, v)}
          className={cx('rounded-xl border p-4 text-left transition-colors', a[k] === v ? 'border-civic bg-civic-soft' : 'border-line bg-white hover:border-slate-300')}
        >
          <div className={cx('font-semibold', a[k] === v ? 'text-civic' : 'text-ink')}>{l}</div>
          <div className="text-[12.5px] text-muted">{d}</div>
        </button>
      ))}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 lg:px-6">
      <h1 className="text-[24px] leading-tight">Home-Verify check</h1>
      <p className="mt-1 text-[13.5px] text-muted">For a son or daughter: four questions to find the way your parent can give the life certificate without a 6 AM queue. Nothing is saved unless you ask for help.</p>

      <div className="mt-5 flex gap-1.5" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
            <motion.div className="h-full bg-civic" initial={false} animate={{ width: step >= i ? '100%' : '0%' }} transition={{ duration: 0.25 }} />
          </div>
        ))}
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-white p-6">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
            {step < 4 && <h2 className="mb-4 text-[19px]">{steps[step].title}</h2>}
            {step === 0 && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="First name (optional)">
                  <input className={inputCls} value={a.name} onChange={(e) => set('name', e.target.value)} placeholder="Papa" />
                </Field>
                <Field label="Age">
                  <input className={inputCls} inputMode="numeric" value={a.age} onChange={(e) => set('age', e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="82" />
                </Field>
                <Field label="District">
                  <select className={inputCls} value={a.district} onChange={(e) => set('district', e.target.value)}>
                    <option value="lucknow">Lucknow</option>
                    <option value="kanpur">Kanpur Nagar</option>
                    <option value="patna">Patna Sadar</option>
                  </select>
                </Field>
                <div className="flex flex-col justify-end gap-2 pb-1 text-[13.5px]">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" className="size-4 accent-civic" checked={a.livingAlone} onChange={(e) => set('livingAlone', e.target.checked)} /> Lives alone
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" className="size-4 accent-civic" checked={a.widow} onChange={(e) => set('widow', e.target.checked)} /> Widow on family pension
                  </label>
                </div>
              </div>
            )}
            {step === 1 &&
              choice('phoneType', [
                ['Family smartphone', 'My smartphone, at their home', 'I live with them or visit often'],
                ['Own smartphone', 'They have their own smartphone', 'Android, with a working camera'],
                ['Keypad', 'Only a keypad phone', 'No smartphone in the house'],
              ])}
            {step === 2 &&
              choice('biometricStatus', [
                ['Fingerprint failed', 'It failed at the bank', 'Worn or dry fingertips, common in winter'],
                ['Not tried', 'Not tried this year', ''],
                ['Worked before', 'It worked last year', ''],
                ['Face auth failed', 'Face authentication also failed', 'Tried on a phone and it did not match'],
              ])}
            {step === 3 &&
              choice('mobility', [
                ['Can travel', 'Yes, easily', ''],
                ['Can travel with help', 'Only with someone', 'Needs a hand, an auto, or a wheelchair'],
                ['Housebound', 'No, they cannot leave the house', ''],
              ])}
            {step === 4 && res && (
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">Best way for {a.name || 'your parent'}</div>
                <div className="mt-1 font-display text-[24px] font-semibold text-civic">{CHANNEL_SHORT[res.recommendation.channel]}</div>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[13.5px] text-muted">
                  {res.recommendation.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <div className="mt-3 text-[13px]">
                  Winter risk: <BandText band={res.score.band} score={res.score.total} />
                </div>

                <h3 className="mt-5 text-[15px]">What to do</h3>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13.5px] text-ink">
                  {NEXT_STEPS[res.recommendation.channel].map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>

                <div className="mt-5 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => run(true)} disabled={aiLoading}>
                    <Sparkles className={cx('size-4 text-civic', aiLoading && 'animate-pulse')} /> Personal script in Hindi + English
                  </Button>
                  {res.recommendation.channel !== 'Caregiver Face Auth' && role !== 'agent' && (
                    <Button onClick={refer} disabled={referred}>
                      {referred ? 'Added to the Rescue Queue' : 'Ask for help (add to queue)'}
                    </Button>
                  )}
                </div>

                {scriptShown && !aiLoading && (
                  <div className="mt-4 space-y-2 rounded-xl border border-line p-4 text-[13.5px]">
                    <div className="text-[11.5px] text-muted">{res.briefing.source === 'bedrock' ? `Amazon Bedrock · ${res.briefing.model}` : 'Rule-based template'}</div>
                    <p lang="hi">{res.briefing.bilingualScript.hi}</p>
                    <p className="text-muted">{res.briefing.bilingualScript.en}</p>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="mt-6 flex justify-between">
          <Button variant="ghost" onClick={() => (step === 0 ? null : setStep(step === 4 ? 3 : step - 1))} disabled={step === 0}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          {step < 3 && (
            <Button onClick={() => setStep(step + 1)} disabled={!steps[step].ok}>
              Next <ArrowRight className="size-4" />
            </Button>
          )}
          {step === 3 && (
            <Button onClick={() => run(false)} disabled={!steps[3].ok}>
              Show the best way <ArrowRight className="size-4" />
            </Button>
          )}
          {step === 4 && (
            <Button
              variant="secondary"
              onClick={() => {
                setA(START);
                setRes(null);
                setReferred(false);
                setScriptShown(false);
                setStep(0);
              }}
            >
              Start over
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
