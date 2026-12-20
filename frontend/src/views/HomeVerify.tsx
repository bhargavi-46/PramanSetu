import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2, HeartHandshake, MessageCircle, RotateCcw, Sparkles } from 'lucide-react';
import { api, isAiBriefing, type Biometric, type Briefing, type Channel, type Mobility, type PensionStatus, type PhoneType, type Score } from '../api';
import { useI18n } from '../i18n';
import { useApp } from '../state';
import { DISTRICT_IDS, DISTRICT_PINS } from '../data/callers';
import { templateBriefing, whatsappUrl } from '../utils/text';
import { PrivacyHint } from '../components/bits';
import { Button, Card, Check, Field, cx, inputCls } from '../components/ui';

type Rec = { channel: Exclude<Channel, 'pending'>; reasons: string[] };

function Choice<T extends string>({ value, options, onChange, prefix }: { value: T; options: T[]; onChange: (v: T) => void; prefix: string }) {
  const { tx } = useI18n();
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <button key={o} type="button" onClick={() => onChange(o)} aria-pressed={value === o} className={cx('rounded-2xl border-2 p-4 text-left text-[0.98rem] font-semibold transition', value === o ? 'border-teal bg-teal-soft text-teal' : 'border-line bg-card hover:border-line-strong')}>
          {tx(`${prefix}.${o}`)}
        </button>
      ))}
    </div>
  );
}

export function HomeVerify() {
  const { health, run, role, requestRole } = useApp();
  const { t, tx, lang } = useI18n();
  const [step, setStep] = useState(1);
  const [f, setF] = useState({
    phoneType: 'family' as PhoneType,
    biometricStatus: 'failed' as Biometric,
    mobility: 'with_help' as Mobility,
    name: '',
    age: 84,
    district: 'hyderabad',
    livingAlone: false,
    widow: false,
    pensionStatus: 'stopped' as PensionStatus,
  });
  const [res, setRes] = useState<{ recommendation: Rec; score: Score; briefing: Briefing } | null>(null);
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [asked, setAsked] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const check = async () => {
    setBusy(true);
    const r = await run(() => api<{ recommendation: Rec; score: Score; briefing: Briefing }>('/api/homecheck', { method: 'POST', json: { ...f, ai: health?.ai !== undefined && health.ai !== 'template', lang } }));
    setBusy(false);
    if (r) setRes(r);
  };
  const restart = () => {
    setRes(null);
    setStep(1);
    setAsked(false);
    setConsent(false);
  };
  const askHelp = async () => {
    if (role === 'agent') return requestRole('volunteer');
    const r = await run(
      () => api('/api/cases', { method: 'POST', json: { ...f, name: f.name.trim() || t('hv.yourParent'), wardPin: DISTRICT_PINS[f.district][0], lang, consentConfirmed: consent } }),
      t('hv.asked'),
    );
    if (r) setAsked(true);
  };

  const who = f.name.trim() || t('hv.yourParent');
  const ch = res?.recommendation.channel;
  const tpl = res && templateBriefing(t, tx, { name: who, age: f.age, category: f.widow ? 'family' : 'state', schemeRequiresNonRemarriage: f.widow, biometricStatus: f.biometricStatus, score: res.score });
  const ai = isAiBriefing(res?.briefing) ? res.briefing : null;
  const steps = ch ? [1, 2, 3, 4].map((n) => tx(`hv.${ch}.${n}`)) : [];
  const shareText = ch && tpl ? t('wa.home', { name: who, channel: tx(`channel.${ch}`), steps: steps.map((s, i) => `${i + 1}. ${s}`).join('\n'), checklist: (ai?.checklist ?? tpl.checklist).slice(0, 3).join('; ') }) : '';

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 lg:p-6">
      <div>
        <h1 className="text-3xl">{t('hv.title')}</h1>
        <p className="mt-1 text-muted">{t('hv.lead')}</p>
      </div>

      <AnimatePresence mode="wait">
        {!res ? (
          <motion.div key={`q${step}`} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
            <Card data-saathi="homeverify" className="space-y-5 p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <div className="flex flex-1 gap-1.5">
                  {[1, 2, 3, 4].map((n) => <div key={n} className={cx('h-1.5 flex-1 rounded-full', n <= step ? 'bg-teal' : 'bg-line')} />)}
                </div>
                <span className="text-[0.78rem] font-semibold text-muted">{t('hv.step', { n: step })}</span>
              </div>
              <h2 className="text-2xl">{t(`hv.q${step}` as 'hv.q1')}</h2>
              {step === 1 && <Choice value={f.phoneType} options={['own', 'family', 'keypad', 'none']} prefix="phone" onChange={(v) => set('phoneType', v)} />}
              {step === 2 && <Choice value={f.biometricStatus} options={['worked', 'failed', 'not_tried', 'face_failed']} prefix="bio" onChange={(v) => set('biometricStatus', v)} />}
              {step === 3 && <Choice value={f.mobility} options={['can_travel', 'with_help', 'housebound']} prefix="mob" onChange={(v) => set('mobility', v)} />}
              {step === 4 && (
                <div className="space-y-4">
                  <div>
                    <div className="mb-1.5 text-[0.9rem] font-semibold">{t('hv.pension')}</div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(['active', 'delayed', 'stopped', 'unknown'] as PensionStatus[]).map((o) => (
                        <button key={o} type="button" onClick={() => set('pensionStatus', o)} aria-pressed={f.pensionStatus === o} className={cx('rounded-xl border-2 px-3 py-2.5 text-left text-[0.9rem] font-semibold transition', f.pensionStatus === o ? 'border-teal bg-teal-soft text-teal' : 'border-line bg-card hover:border-line-strong')}>
                          {t(`ps.${o}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={`${t('hv.name')} (${t('common.optional')})`} hint={<PrivacyHint text={f.name} />}>
                      <input className={inputCls} maxLength={40} value={f.name} onChange={(e) => set('name', e.target.value)} />
                    </Field>
                    <Field label={t('r.age')}>
                      <input className={`${inputCls} num`} type="number" min={50} max={115} value={f.age} onChange={(e) => set('age', Number(e.target.value))} />
                    </Field>
                    <Field label={t('r.district')}>
                      <select className={inputCls} value={f.district} onChange={(e) => set('district', e.target.value)}>
                        {DISTRICT_IDS.map((d) => <option key={d} value={d}>{tx(`district.${d}`)}</option>)}
                      </select>
                    </Field>
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <Check checked={f.livingAlone} onChange={(v) => set('livingAlone', v)} label={t('r.alone')} />
                    <Check checked={f.widow} onChange={(v) => set('widow', v)} label={t('r.widow')} />
                  </div>
                </div>
              )}
              <div className="flex justify-between">
                <Button variant="outline" disabled={step === 1} onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> {t('common.back')}</Button>
                {step < 4 ? (
                  <Button onClick={() => setStep(step + 1)}>{t('common.next')} <ArrowRight size={16} /></Button>
                ) : (
                  <Button variant="saffron" onClick={check} disabled={busy}><Sparkles size={16} /> {t('common.next')}</Button>
                )}
              </div>
            </Card>
          </motion.div>
        ) : (
          <motion.div key="result" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <Card data-saathi="homeverify" className="overflow-hidden">
              <div className="bg-teal p-5 text-white">
                <div className="text-[0.85rem] opacity-90">{t('hv.result', { name: who })}</div>
                <div className="font-display text-3xl font-semibold">{tx(`channel.${ch}`)}</div>
              </div>
              <div className="grid gap-5 p-5 md:grid-cols-2">
                <div>
                  <p className="mb-3 rounded-xl bg-saffron-soft/60 p-3 text-[0.86rem] text-ink">
                    <span className="font-semibold">{t(`ps.${f.pensionStatus}`)}.</span> {t(`ps.${f.pensionStatus}.note`)}
                    {f.pensionStatus !== 'active' && <span className="mt-1 block text-[0.8rem] text-muted">{t('ps.other')}</span>}
                  </p>
                  <ul className="space-y-1.5 text-[0.9rem]">
                    {res.recommendation.reasons.map((r) => <li key={r} className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-teal" />{tx(`reason.${r}`)}</li>)}
                  </ul>
                  <h3 className="mb-2 mt-5 text-base">{t('hv.steps')}</h3>
                  <ol className="space-y-2">
                    {steps.map((s, i) => (
                      <li key={s} className="flex gap-3 text-[0.9rem]">
                        <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-saffron-soft text-[0.78rem] font-bold text-saffron">{i + 1}</span>
                        {s}
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="space-y-4">
                  <div>
                    <h3 className="mb-2 text-base">{t('d.checklist')}</h3>
                    <ul className="space-y-1 text-[0.86rem]">
                      {(ai?.checklist ?? tpl!.checklist).map((x) => <li key={x} className="flex gap-1.5"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-teal" />{x}</li>)}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-saffron/30 bg-saffron-soft p-3">
                    <div className="mb-1 flex items-center justify-between gap-2 text-[0.74rem] font-bold uppercase tracking-wide text-saffron">
                      {ch === 'doorstep' ? t('hv.personal') : t('d.tips')}
                      <span className="font-medium normal-case text-muted">{ai ? t(`d.source.${ai.source}`, { model: ai.model }) : t('d.source.template')}</span>
                    </div>
                    {/* The arrival script is spoken by the postman, so it only fits a doorstep visit. */}
                    {ch === 'doorstep' ? (
                      <p className="text-[0.88rem] italic">“{ai?.script ?? tpl!.script}”</p>
                    ) : (
                      <ul className="space-y-1 text-[0.86rem]">
                        {(ai?.tips ?? tpl!.tips).map((x) => <li key={x} className="flex gap-1.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-saffron" />{x}</li>)}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </Card>
            <Card className="flex flex-wrap items-center gap-3 p-4">
              <a href={whatsappUrl(shareText)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#128C7E] px-4 py-2.5 text-[0.88rem] font-semibold text-white">
                <MessageCircle size={17} /> {t('d.share')}
              </a>
              <Button variant="outline" onClick={restart}><RotateCcw size={16} /> {t('hv.restart')}</Button>
              <div className="flex w-full flex-wrap items-center gap-3 border-t border-line pt-3">
                {asked ? (
                  <span className="flex items-center gap-1.5 font-semibold text-ok"><CheckCircle2 size={17} /> {t('hv.asked')}</span>
                ) : (
                  <>
                    <Check checked={consent} onChange={setConsent} label={t('r.consent')} />
                    <Button variant="saffron" disabled={!consent} onClick={askHelp}><HeartHandshake size={16} /> {t('hv.ask')}</Button>
                  </>
                )}
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
