import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, BadgeCheck, Bot, CheckCircle2, ChevronDown, CircleX, Copy, FileText, HeartHandshake, Landmark, Link2, MessageCircle, ShieldCheck, Sparkles, Ticket, UserCog } from 'lucide-react';
import { api, isAiBriefing, type Briefing, type Case, type Channel, type ReviewReason } from '../api';
import { langName, translate, useI18n, type Lang, type TKey } from '../i18n';
import { useApp } from '../state';
import { simulatedScore } from '../utils/risk';
import { copyText, templateBriefing, whatsappUrl, type TemplateBriefing } from '../utils/text';
import { AuditTimeline, PrivacyHint, ScoreBreakdown, StageRail } from './bits';
import { BandPill, Button, CloseButton, StatusChip, Toggle, cx, inputCls } from './ui';

const CHANNELS: Exclude<Channel, 'pending'>[] = ['doorstep', 'face', 'midday'];
const DELTAS = [-20, -10, 10, 20];
const REASONS: ReviewReason[] = ['field_report', 'medical', 'family_help', 'already_done', 'duplicate', 'other'];
const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

type Patch = (body: Record<string, unknown>, ok?: string) => unknown;

/** Certificate state after the visit: waiting for, accepted by or rejected by the pension office. */
export function CertChip({ c }: { c: Case }) {
  const { t } = useI18n();
  if (!c.certificate) return null;
  const cls = c.certificate === 'accepted' ? 'bg-ok-soft text-ok' : c.certificate === 'rejected' ? 'bg-crit-soft text-crit' : 'bg-saffron-soft text-saffron';
  const Icon = c.certificate === 'accepted' ? BadgeCheck : c.certificate === 'rejected' ? CircleX : Landmark;
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.72rem] font-bold', cls)}>
      <Icon size={12} /> {t(`cert.${c.certificate}`)}
    </span>
  );
}

/** The pension office's answer: only "accepted" counts as a restored pension. */
function OutcomePanel({ c, patch }: { c: Case; patch: Patch }) {
  const { t, time } = useI18n();
  const { role } = useApp();
  if (c.certificate === 'accepted') {
    const paid = c.payment?.status === 'restored';
    const still = c.payment?.status === 'still_stopped';
    return (
      <section className="space-y-2.5 rounded-2xl border border-ok/25 bg-ok-soft/60 p-4">
        <div className="flex items-center gap-3 text-ok">
          <BadgeCheck size={24} className="shrink-0" />
          <div>
            <div className="font-bold">{t('cert.accepted')}</div>
            {c.acceptedAt && <div className="num text-[0.78rem] opacity-80">{time(c.acceptedAt)}</div>}
          </div>
        </div>
        {/* Payment is a separate step: an accepted certificate is not money in the account. */}
        <div className={cx('rounded-xl border p-3 text-[0.86rem]', paid ? 'border-ok/30 bg-card text-ok' : still ? 'border-crit/30 bg-crit-soft text-crit' : 'border-line bg-card text-ink')}>
          <div className="flex items-center gap-2 font-bold">
            <Landmark size={16} /> {t(paid ? 'pay.restored' : still ? 'pay.still' : 'pay.pending')}
            {c.payment?.at && <span className="num ml-auto text-[0.75rem] font-medium opacity-80">{time(c.payment.at)}</span>}
          </div>
          {still && <p className="mt-1 text-[0.8rem]">{t('pay.stillNext')}</p>}
          {!paid && role === 'coordinator' && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="ok" onClick={() => patch({ action: 'payment', status: 'restored' }, t('pay.restored'))}>
                <BadgeCheck size={15} /> {t('pay.markRestored')}
              </Button>
              {!still && (
                <Button size="sm" variant="outline" className="text-crit" onClick={() => patch({ action: 'payment', status: 'still_stopped' }, t('pay.still'))}>
                  <CircleX size={15} /> {t('pay.markStill')}
                </Button>
              )}
            </div>
          )}
          {!paid && role !== 'coordinator' && <p className="mt-1 text-[0.78rem] text-muted">{t('pay.hint')}</p>}
        </div>
      </section>
    );
  }
  if (c.status !== 'verified') return null;
  return (
    <section className="space-y-2.5 rounded-2xl border border-saffron/30 bg-saffron-soft/50 p-4">
      <div className="flex items-center gap-2">
        <Landmark size={18} className="text-saffron" />
        <h3 className="text-base">{t('d.outcome')}</h3>
        <span className="ml-auto"><CertChip c={c} /></span>
      </div>
      <p className="text-[0.84rem] text-muted">{t('d.outcomeHint')}</p>
      {role === 'coordinator' && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ok" onClick={() => patch({ action: 'outcome', result: 'accepted' }, t('audit.accepted'))}>
            <BadgeCheck size={15} /> {t('d.accept')}
          </Button>
          <Button size="sm" variant="outline" className="text-crit" onClick={() => patch({ action: 'outcome', result: 'rejected' }, t('audit.rejected'))}>
            <CircleX size={15} /> {t('d.reject')}
          </Button>
        </div>
      )}
    </section>
  );
}

/** Coordinator override of the rank, always with a recorded reason. */
function ReviewPriority({ c, patch }: { c: Case; patch: Patch }) {
  const { t, tx } = useI18n();
  const [open, setOpen] = useState(false);
  const [delta, setDelta] = useState<number | null>(null);
  const [reason, setReason] = useState<ReviewReason | ''>('');
  const [note, setNote] = useState('');
  useEffect(() => {
    setOpen(false);
    setDelta(null);
    setReason('');
    setNote('');
  }, [c.id]);
  const save = async () => {
    await patch({ action: 'review', delta, reason, note }, t('rv.save'));
    setOpen(false);
    setDelta(null);
    setReason('');
    setNote('');
  };
  return (
    <div className="mt-3 border-t border-line pt-3">
      <div className="flex flex-wrap items-center gap-2">
        {c.review && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-2.5 py-1 text-[0.76rem] font-semibold text-[#0369A1]">
            <UserCog size={13} /> {t('rv.current', { delta: signed(c.review.delta), reason: tx(`rvr.${c.review.reason}`) })}
          </span>
        )}
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[0.8rem] font-semibold text-teal hover:bg-teal-soft">
          <UserCog size={15} /> {t('rv.title')} <ChevronDown size={14} className={cx('transition-transform', open && 'rotate-180')} />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-2 space-y-2.5 rounded-xl bg-canvas p-3">
              <p className="text-[0.8rem] text-muted">{t('rv.hint')}</p>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('rv.title')}>
                {DELTAS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={delta === d}
                    onClick={() => setDelta(d)}
                    className={cx('num min-w-14 rounded-lg border px-3 py-1.5 text-[0.86rem] font-bold transition-colors', delta === d ? (d > 0 ? 'border-crit bg-crit text-white' : 'border-ok bg-ok text-white') : 'border-line bg-card hover:border-line-strong')}
                  >
                    {signed(d)}
                  </button>
                ))}
              </div>
              <label className="block text-[0.78rem] font-semibold text-muted">
                {t('rv.reason')}
                <select aria-label={t('rv.reason')} className={cx(inputCls, 'mt-1')} value={reason} onChange={(e) => setReason(e.target.value as ReviewReason)}>
                  <option value="" disabled>—</option>
                  {REASONS.map((r) => <option key={r} value={r}>{tx(`rvr.${r}`)}</option>)}
                </select>
              </label>
              <input className={inputCls} maxLength={200} value={note} placeholder={t('rv.note')} onChange={(e) => setNote(e.target.value)} />
              <PrivacyHint text={note} />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={delta === null || !reason} onClick={save}>{t('rv.save')}</Button>
                {c.review && <Button size="sm" variant="ghost" onClick={() => patch({ action: 'review', delta: 0 }, t('rv.clear'))}>{t('rv.clear')}</Button>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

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

export const trackUrl = (token: string) => `${window.location.origin}${window.location.pathname}?track=${encodeURIComponent(token)}`;

/** Read-only family link: milestones and cold-wave warnings, no login and no IDs. */
function FamilyLink({ c }: { c: Case }) {
  const { t } = useI18n();
  const { notify } = useApp();
  const url = trackUrl(c.trackToken!);
  const msg = translate(c.lang, 'd.familyMsg', { name: c.name.split(' ')[0], url });
  return (
    <section className="paper space-y-2 p-4">
      <h3 className="flex items-center gap-2 text-base"><Link2 size={17} className="text-teal" /> {t('d.family')}</h3>
      <p className="text-[0.8rem] text-muted">{t('d.familyHint')}</p>
      <div className="num truncate rounded-xl bg-canvas px-3 py-2 text-[0.78rem]">{url}</div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={async () => { await copyText(url); notify(t('d.familyCopied')); }}>
          <Copy size={14} /> {t('d.familyCopy')}
        </Button>
        <a href={whatsappUrl(msg)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-1.5 text-[0.8rem] font-semibold text-[#128C7E]">
          <MessageCircle size={14} /> {t('d.familyShare')}
        </a>
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[0.8rem] font-semibold text-teal hover:underline">
          {t('d.familyOpen')}
        </a>
      </div>
    </section>
  );
}

/** A winter need found at the door (no warm clothes / no 7-day medicines). */
function WellnessNote({ c, patch }: { c: Case; patch: Patch }) {
  const { t, time } = useI18n();
  const { role } = useApp();
  const w = c.wellness!;
  const open = w.status === 'open';
  return (
    <section className={cx('space-y-2 rounded-2xl border p-4', open ? 'border-saffron/40 bg-saffron-soft/60' : 'border-ok/30 bg-ok-soft/60')}>
      <h3 className="flex items-center gap-2 text-base"><HeartHandshake size={17} className={open ? 'text-saffron' : 'text-ok'} /> {t('w.title')}</h3>
      <div className="flex flex-wrap gap-1.5 text-[0.78rem] font-semibold">
        {w.warm === false && <span className="rounded-full bg-card px-2 py-0.5">{t('w.needWarm')}</span>}
        {w.meds === false && <span className="rounded-full bg-card px-2 py-0.5">{t('w.needMeds')}</span>}
      </div>
      <div className="text-[0.8rem]">{open ? t('w.openNote') : t('w.resolvedAt', { time: time(w.resolvedAt ?? w.at) })}</div>
      {open && role !== 'agent' && (
        <Button size="sm" variant="ok" onClick={() => patch({ action: 'wellnessResolve' }, t('w.resolved'))}>
          <CheckCircle2 size={15} /> {t('w.resolve')}
        </Button>
      )}
    </section>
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
                    <CertChip c={c} />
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
              <OutcomePanel c={c} patch={patch} />

              <section className="paper p-4">
                <h3 className="mb-3 text-base">{t('d.why')}</h3>
                <ScoreBreakdown score={score} />
                {role === 'coordinator' && c.status !== 'verified' && <ReviewPriority c={c} patch={patch} />}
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

              {c.trackToken && <FamilyLink c={c} />}
              {c.wellness && c.wellness.status !== 'ok' && <WellnessNote c={c} patch={patch} />}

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
