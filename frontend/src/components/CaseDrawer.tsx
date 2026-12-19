import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Bot, CheckCircle2, FileText, MessageCircle, ShieldCheck, Sparkles, Ticket } from 'lucide-react';
import { api, isAiBriefing, type Briefing, type Case, type Channel } from '../api';
import { langName, translate, useI18n, type Lang, type TKey } from '../i18n';
import { useApp } from '../state';
import { simulatedScore } from '../utils/risk';
import { templateBriefing, whatsappUrl, type TemplateBriefing } from '../utils/text';
import { AuditTimeline, PrivacyHint, ScoreBreakdown, StageRail } from './bits';
import { BandPill, Button, CloseButton, StatusChip, Toggle, cx, inputCls } from './ui';

const CHANNELS: Exclude<Channel, 'pending'>[] = ['doorstep', 'face', 'midday'];

/** Translator pair bound to a fixed language (used for the officer's English view). */
export function translatorFor(lang: Lang) {
  const t = (k: TKey, p?: Record<string, string | number>) => translate(lang, k, p);
  const tx = (k: string, p?: Record<string, string | number>) => translate(lang, k as TKey, p);
  return { t, tx };
}

export function shareTextFor(c: Case, lang: Lang) {
  const { t, tx } = translatorFor(lang);
  const b = templateBriefing(t, tx, c);
  if (c.assignedChannel === 'doorstep' && c.safetyCode) {
    return t('wa.visit', {
      name: c.name,
      window: c.slot ? `${c.slot} (11:30–14:30)` : '11:30–14:30',
      code: c.safetyCode,
      checklist: b.checklist.slice(0, 3).join('; '),
      helpline: 'Elderline 14567',
    });
  }
  const ch = c.assignedChannel === 'pending' ? c.recommendation.channel : c.assignedChannel;
  return t('wa.home', {
    name: c.name,
    channel: tx(`channel.${ch}`),
    steps: [1, 2, 3, 4].map((n) => `${n}. ${tx(`hv.${ch}.${n}`)}`).join('\n'),
    checklist: b.checklist.slice(0, 3).join('; '),
  });
}

function BriefingView({ c }: { c: Case }) {
  const { lang, t } = useI18n();
  const { run } = useApp();
  const [ai, setAi] = useState<Briefing | null>(null);
  const [busy, setBusy] = useState(false);
  const [english, setEnglish] = useState(false);
  useEffect(() => {
    setAi(null);
    setEnglish(false);
  }, [c.id, lang]);

  const showLang: Lang = english ? 'en' : lang;
  const tpl: TemplateBriefing = useMemo(() => {
    const tr = translatorFor(showLang);
    return templateBriefing(tr.t, tr.tx, c);
  }, [c, showLang]);

  const generate = async () => {
    setBusy(true);
    const r = await run(() => api<{ briefing: Briefing }>(`/api/cases/${c.id}/briefing`, { method: 'POST', json: { lang } }));
    if (r) setAi(r.briefing);
    setBusy(false);
  };

  const fromAi = isAiBriefing(ai) ? ai : null;
  const shown = fromAi && !english
    ? { summary: fromAi.urgencySummary, checklist: fromAi.checklist, tips: fromAi.tips, script: fromAi.script }
    : fromAi && english
      ? { ...tpl, script: fromAi.scriptEnglish ?? tpl.script }
      : tpl;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.74rem] font-semibold', fromAi ? 'bg-teal-soft text-teal' : 'bg-ink/5 text-muted')}>
          {fromAi ? <Sparkles size={13} /> : <FileText size={13} />}
          {fromAi ? t(`d.source.${fromAi.source}`, { model: fromAi.model }) : t('d.source.template')}
        </span>
        <div className="flex items-center gap-3">
          {lang !== 'en' && <Toggle checked={english} onChange={setEnglish} label={<span className="text-[0.8rem]">{t('d.officerEnglish')}</span>} />}
          {!fromAi && (
            <Button size="sm" variant="outline" onClick={generate} disabled={busy}>
              <Bot size={15} /> {t('d.genBriefing')}
            </Button>
          )}
        </div>
      </div>
      {ai?.source === 'template' && <div className="text-[0.78rem] text-muted">{t('st.ai.template')}</div>}
      <p className="text-[0.9rem] font-medium" lang={showLang}>{shown.summary}</p>
      <div className="grid gap-3 sm:grid-cols-2" lang={showLang}>
        <div>
          <div className="mb-1 text-[0.74rem] font-bold uppercase tracking-wide text-muted">{t('d.checklist')}</div>
          <ul className="space-y-1 text-[0.85rem]">
            {shown.checklist.map((x) => (
              <li key={x} className="flex gap-1.5"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-teal" />{x}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="mb-1 text-[0.74rem] font-bold uppercase tracking-wide text-muted">{t('d.tips')}</div>
          <ul className="space-y-1 text-[0.85rem]">
            {shown.tips.map((x) => (
              <li key={x} className="flex gap-1.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-saffron" />{x}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="rounded-xl border border-saffron/30 bg-saffron-soft p-3" lang={showLang}>
        <div className="mb-1 text-[0.74rem] font-bold uppercase tracking-wide text-saffron">{t('d.script')}</div>
        <p className="text-[0.88rem] italic">“{shown.script}”</p>
      </div>
    </div>
  );
}

export function CaseDrawer() {
  const { openCaseId, openCase, cases, role, run, openPass, whatIf, passCaseId, loginFor } = useApp();
  const { t, tx, lang, time } = useI18n();
  const c = cases.find((x) => x.id === openCaseId) ?? null;
  const [note, setNote] = useState('');
  useEffect(() => setNote(c?.notes ?? ''), [c?.id, c?.notes]);
  useEffect(() => {
    if (!openCaseId || passCaseId || loginFor) return; // a modal on top handles Escape itself
    const h = (e: KeyboardEvent) => e.key === 'Escape' && openCase(null);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [openCaseId, passCaseId, loginFor, openCase]);

  const patch = (body: Record<string, unknown>, ok?: string) => c && run(() => api(`/api/cases/${c.id}`, { method: 'PATCH', json: body }), ok);
  const score = c ? simulatedScore(c, whatIf) : null;

  return (
    <AnimatePresence>
      {c && score && (
        <motion.div className="fixed inset-0 z-[1000] bg-ink/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => openCase(null)}>
          <motion.aside
            role="dialog"
            aria-label={c.name}
            onClick={(e) => e.stopPropagation()}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            className="absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col overflow-y-auto bg-canvas shadow-2xl"
          >
            <div className="sticky top-0 z-10 border-b border-line bg-card/95 px-5 py-4 backdrop-blur">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="num text-[0.75rem] text-muted">{c.id} · {tx(`district.${c.district}`)} · {c.wardPin}</div>
                  <h2 className="text-2xl">{c.name}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.85rem]">
                    <span className="text-muted">{t('common.age', { n: c.age })}</span>
                    <BandPill band={score.band} score={score.total} pulse />
                    <StatusChip status={c.status} />
                    {c.priorityRetry && <span className="rounded-full bg-crit-soft px-2 py-0.5 text-[0.72rem] font-bold text-crit">{t('q.retry')}</span>}
                  </div>
                </div>
                <CloseButton onClick={() => openCase(null)} />
              </div>
              <div className="mt-4">
                <StageRail c={c} />
              </div>
            </div>

            <div className="space-y-4 p-5">
              <section className="paper p-4">
                <h3 className="mb-3 text-base">{t('d.why')}</h3>
                <ScoreBreakdown score={score} />
              </section>

              <section className="paper grid grid-cols-2 gap-x-4 gap-y-2.5 p-4 text-[0.86rem] sm:grid-cols-3">
                {[
                  [t('d.category'), tx(`cat.${c.category}`)],
                  [t('d.phone'), tx(`phone.${c.phoneType}`)],
                  [t('d.biometrics'), tx(`bio.${c.biometricStatus}`)],
                  [t('d.mobility'), tx(`mob.${c.mobility}`)],
                  [t('d.household'), c.livingAlone ? t('d.alone') : t('d.withFamily')],
                  [t('d.language'), langName(c.lang)],
                  [t('d.intake'), tx(`intake.${c.intakeChannel}`)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div className="text-[0.72rem] font-semibold text-muted">{k}</div>
                    <div className="font-medium">{v}</div>
                  </div>
                ))}
              </section>

              <section className="paper space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base">{t('d.recommended')}</h3>
                  <span className="rounded-full bg-teal-soft px-2.5 py-1 text-[0.78rem] font-bold text-teal">{tx(`channel.${c.recommendation.channel}`)}</span>
                </div>
                <ul className="space-y-1 text-[0.86rem]">
                  {c.recommendation.reasons.map((r) => (
                    <li key={r} className="flex gap-1.5"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-teal" />{tx(`reason.${r}`)}</li>
                  ))}
                </ul>
                {role === 'coordinator' && c.status !== 'verified' && (
                  <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                    <span className="w-full text-[0.76rem] font-semibold text-muted">{t('d.dispatch')}</span>
                    {CHANNELS.map((ch) => (
                      <Button
                        key={ch}
                        size="sm"
                        variant={ch === c.recommendation.channel ? 'primary' : 'outline'}
                        disabled={c.assignedChannel === ch}
                        onClick={() => patch({ action: 'assign', channel: ch }, tx(`channel.${ch}`))}
                      >
                        {tx(`channel.${ch}`)}
                        {ch === c.recommendation.channel && <span className="text-[0.7rem] opacity-80">· {t('d.recommendedTag')}</span>}
                      </Button>
                    ))}
                    {(c.assignedChannel === 'face' || c.assignedChannel === 'midday') && (
                      <Button size="sm" variant="ok" onClick={() => patch({ action: 'confirm' }, t('status.verified'))}>
                        <CheckCircle2 size={15} /> {t('d.confirm')}
                      </Button>
                    )}
                  </div>
                )}
                {c.assignedChannel === 'doorstep' && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl bg-saffron-soft/60 p-3 text-[0.84rem]">
                    <ShieldCheck size={17} className="text-saffron" />
                    <span className="flex-1">{c.slot && c.batchId ? t('d.slot', { slot: c.slot, batch: c.batchId }) : t('d.codeHidden')}</span>
                    {role === 'coordinator' && (
                      <Button size="sm" variant="saffron" onClick={() => openPass(c.id)}>
                        <Ticket size={15} /> {t('d.openPass')}
                      </Button>
                    )}
                  </div>
                )}
                {(role === 'coordinator' || c.assignedChannel !== 'doorstep') && c.assignedChannel !== 'pending' && (
                  <a href={whatsappUrl(shareTextFor(c, c.lang))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[0.85rem] font-semibold text-[#128C7E] hover:underline">
                    <MessageCircle size={16} /> {t('d.share')} ({langName(c.lang)})
                  </a>
                )}
              </section>

              <section className="paper p-4">
                <h3 className="mb-3 text-base">{t('d.briefing')}</h3>
                <BriefingView c={c} />
              </section>

              <section className="paper space-y-2 p-4">
                <h3 className="text-base">{t('d.notes')}</h3>
                <textarea className={inputCls} rows={2} maxLength={500} value={note} placeholder={t('d.notesPh')} onChange={(e) => setNote(e.target.value)} />
                <PrivacyHint text={note} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={note === c.notes} onClick={() => patch({ action: 'note', text: note }, t('audit.note'))}>
                    {t('d.saveNote')}
                  </Button>
                  {!c.escalated && role !== 'agent' && c.status !== 'verified' && (
                    <Button size="sm" variant="ghost" className="text-crit" onClick={() => patch({ action: 'escalate' }, t('audit.escalated'))}>
                      <AlertTriangle size={15} /> {t('d.escalate')}
                    </Button>
                  )}
                </div>
              </section>

              <section className="paper p-4">
                <h3 className="mb-3 text-base">{t('audit.title')}</h3>
                <AuditTimeline history={c.history} />
                <div className="mt-3 text-[0.72rem] text-muted">{time(c.createdAt)} · {langName(lang)}</div>
              </section>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
