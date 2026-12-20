import { motion } from 'framer-motion';
import { CheckCircle2, CircleDot, CircleX, ShieldAlert, ShieldCheck, UserCog } from 'lucide-react';
import type { AuditEntry, Case, Factor, Score, ScorePart } from '../api';
import { langName, useI18n, type TKey } from '../i18n';
import { partLabel, privacyIssue } from '../utils/text';
import { cx } from './ui';

const PART_COLOR: Record<string, string> = {
  cold: 'bg-weather',
  heat: 'bg-high',
  rain: 'bg-weather',
  age: 'bg-teal',
  fp_failed: 'bg-crit',
  not_tried: 'bg-crit/60',
  housebound: 'bg-saffron',
  alone: 'bg-[#7C3AED]',
  widow: 'bg-[#BE185D]',
  keypad: 'bg-muted',
  no_phone: 'bg-muted',
  with_help: 'bg-saffron/60',
  days: 'bg-ink',
  waiting: 'bg-ink/60',
  failed_visits: 'bg-crit/80',
  deadline: 'bg-ink/80',
  review: 'bg-[#0369A1]',
};

const FACTORS: { f: Factor; label: TKey; hint: TKey; cls: string }[] = [
  { f: 'need', label: 'fac.need', hint: 'fac.needHint', cls: 'bg-saffron' },
  { f: 'time', label: 'fac.time', hint: 'fac.timeHint', cls: 'bg-ink' },
  { f: 'travel', label: 'fac.travel', hint: 'fac.travelHint', cls: 'bg-weather' },
];
const factorOf = (p: ScorePart): Factor => p.f ?? (['cold', 'heat', 'rain'].includes(p.key) ? 'travel' : ['days', 'waiting', 'failed_visits', 'deadline'].includes(p.key) ? 'time' : 'need');

/** The three factors behind a priority, as three small bars with their totals. */
export function FactorBars({ score, compact }: { score: Pick<Score, 'parts'>; compact?: boolean }) {
  const { t } = useI18n();
  const totals = { need: 0, time: 0, travel: 0 } as Record<Factor, number>;
  for (const p of score.parts) if (p.key !== 'review') totals[factorOf(p)] += p.pts;
  return (
    <div className={cx('grid gap-1', compact ? 'grid-cols-3' : 'sm:grid-cols-3 gap-2')}>
      {FACTORS.map((x) => (
        <div key={x.f} className="min-w-0" title={t(x.hint)}>
          <div className={cx('flex items-baseline justify-between gap-1 font-semibold', compact ? 'text-[0.66rem]' : 'text-[0.78rem]')}>
            <span className="truncate text-muted">{t(x.label)}</span>
            <span className="num text-ink">{totals[x.f]}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line/70">
            <div className={cx('h-full rounded-full', x.cls)} style={{ width: `${Math.min(100, (totals[x.f] / 60) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

/** Horizontal stacked bar: every point of the urgency score, colour-coded. */
export function ScoreStack({ score, height = 10 }: { score: Score; height?: number }) {
  const { tx } = useI18n();
  return (
    <div className="flex w-full overflow-hidden rounded-full bg-line/60" style={{ height }} role="img" aria-label={score.parts.map((p) => `${partLabel(tx, p)} +${p.pts}`).join(', ')}>
      {score.parts.map((p) => (
        <motion.div key={p.key} layout className={cx('h-full', PART_COLOR[p.key])} initial={false} animate={{ width: `${p.pts}%` }} transition={{ type: 'spring', stiffness: 160, damping: 24 }} title={`${partLabel(tx, p)} +${p.pts}`} />
      ))}
    </div>
  );
}

export function ScoreBreakdown({ score }: { score: Score }) {
  const { tx, t } = useI18n();
  return (
    <div className="space-y-2">
      <FactorBars score={score} />
      <ScoreStack score={score} height={10} />
      <ul className="grid gap-1.5 pt-1 sm:grid-cols-2">
        {[...score.parts].sort((a, b) => FACTORS.findIndex((x) => x.f === factorOf(a)) - FACTORS.findIndex((x) => x.f === factorOf(b)) || b.pts - a.pts).map((p) => (
          <li key={p.key} className="flex items-center gap-2 text-[0.85rem]">
            <span className={cx('h-2.5 w-2.5 shrink-0 rounded-sm', PART_COLOR[p.key])} />
            <span className="min-w-0 flex-1 text-ink">
              {p.key !== 'review' && <span className="mr-1 rounded bg-ink/5 px-1 text-[0.66rem] font-bold uppercase text-muted">{t(`fac.${factorOf(p)}` as TKey)}</span>}
              {partLabel(tx, p)}
              {p.key === 'review' && score.review && <span className="text-muted"> · {tx(`rvr.${score.review.reason}`)}</span>}
            </span>
            <span className="num font-semibold text-muted">+{p.pts}</span>
          </li>
        ))}
        {score.review && score.review.delta < 0 && (
          <li className="flex items-center gap-2 text-[0.85rem]">
            <UserCog size={11} className="shrink-0 text-[#0369A1]" />
            <span className="min-w-0 flex-1 text-ink">
              {tx('part.review')} <span className="text-muted">· {tx(`rvr.${score.review.reason}`)}</span>
            </span>
            <span className="num font-semibold text-crit">{signed(score.review.delta)}</span>
          </li>
        )}
      </ul>
    </div>
  );
}

/** Live privacy guardrail shown under any free-text field. */
export function PrivacyHint({ text }: { text: string }) {
  const { t } = useI18n();
  if (!text.trim()) return null;
  const issue = privacyIssue(text);
  return issue ? (
    <div className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-crit-soft px-2.5 py-1.5 text-[0.8rem] font-medium text-crit">
      <ShieldAlert size={15} className="mt-0.5 shrink-0" /> {t(issue)}
    </div>
  ) : (
    <div className="mt-1.5 flex items-center gap-1.5 text-[0.8rem] font-medium text-ok">
      <ShieldCheck size={15} /> {t('privacy.ok')}
    </div>
  );
}

// The honest case lifecycle. A visit is not a certificate, and a certificate is not a
// restored pension: the last step is done only when the pension office accepts it.
// Request received → Reviewed → Service assigned → Appointment confirmed → Verification completed
// → Certificate generated → Certificate accepted. Pension payment is tracked on its own, after this.
const generated = (c: Case) => c.status === 'verified' || c.certificate === 'rejected';
const STAGES: { key: TKey; done: (c: Case) => boolean; doorstepOnly?: boolean }[] = [
  { key: 'stage.referred', done: () => true },
  { key: 'stage.reviewed', done: (c) => c.assignedChannel !== 'pending' || c.history.some((h) => h.event === 'reviewed') },
  { key: 'stage.triage', done: (c) => c.assignedChannel !== 'pending' },
  { key: 'stage.claimed', done: (c) => !!c.batchId || generated(c), doorstepOnly: true },
  { key: 'stage.code', done: generated },
  { key: 'stage.verified', done: generated },
  { key: 'stage.accepted', done: (c) => c.certificate === 'accepted' },
];

/** The latest failed visit, if the case is still open after it (fingerprint failed, not home...). */
export function failedVisit(c: Case) {
  if (generated(c)) return null;
  const last = [...c.history].reverse().find((h) => h.event === 'missed' || h.event === 'claimed' || h.event === 'assigned');
  return last?.event === 'missed' ? last : null;
}

export function StageRail({ c }: { c: Case }) {
  const { t, tx } = useI18n();
  const doorstep = c.assignedChannel === 'doorstep' || c.assignedChannel === 'pending';
  const stages = STAGES.filter((s) => doorstep || !s.doorstepOnly);
  const rejected = c.certificate === 'rejected';
  const fv = failedVisit(c);
  return (
    <div className="space-y-2">
    <ol className="flex items-start gap-0.5" aria-label={t('d.outcome')}>
      {stages.map((s, i) => {
        const last = i === stages.length - 1;
        const failed = (last && rejected) || (s.key === 'stage.code' && !!fv);
        const done = s.done(c);
        const label = last && rejected ? t('stage.rejected') : s.key === 'stage.code' && fv ? t('stage.vfailed') : last && c.status === 'verified' && !done ? t('cert.pending') : t(s.key);
        return (
          <li key={s.key} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center" aria-current={!done && (i === 0 || stages[i - 1].done(c)) ? 'step' : undefined}>
            <div className="flex w-full items-center">
              <div className={cx('h-0.5 flex-1', i === 0 ? 'opacity-0' : done || failed ? 'bg-ok' : 'bg-line')} />
              {failed ? (
                <CircleX size={20} className="shrink-0 text-crit" />
              ) : done ? (
                <CheckCircle2 size={20} className="shrink-0 text-ok" />
              ) : (
                <CircleDot size={20} className={cx('shrink-0', i > 0 && stages[i - 1].done(c) ? 'animate-pulse text-saffron' : 'text-line-strong')} />
              )}
              <div className={cx('h-0.5 flex-1', last ? 'opacity-0' : stages[i + 1].done(c) ? 'bg-ok' : 'bg-line')} />
            </div>
            <span className={cx('text-[0.68rem] font-semibold leading-tight [overflow-wrap:anywhere]', failed ? 'text-crit' : done ? 'text-ink' : 'text-muted')}>{label}</span>
          </li>
        );
      })}
    </ol>
      {fv && (
        <p className="rounded-lg bg-crit-soft px-2.5 py-1.5 text-[0.78rem] font-medium text-crit">
          {tx(`missed.${fv.params?.reason}`)} · {t('stage.next', { plan: tx(`plan.${fv.params?.plan}`) })}
        </p>
      )}
      {c.certificate === 'accepted' && (
        <p className={cx('inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[0.76rem] font-semibold', c.payment?.status === 'restored' ? 'bg-ok-soft text-ok' : c.payment?.status === 'still_stopped' ? 'bg-crit-soft text-crit' : 'bg-ink/5 text-muted')}>
          {t('pay.label')}: {t(c.payment?.status === 'restored' ? 'pay.restored' : c.payment?.status === 'still_stopped' ? 'pay.still' : 'pay.pending')}
        </p>
      )}
    </div>
  );
}

export function AuditTimeline({ history }: { history: AuditEntry[] }) {
  const { t, tx, time } = useI18n();
  const describe = (h: AuditEntry) => {
    const p = h.params ?? {};
    switch (h.event) {
      case 'assigned':
      case 'confirmed':
        return tx(`audit.${h.event}`, { channel: tx(`channel.${p.channel}`) });
      case 'missed':
        return tx('audit.missed', { reason: tx(`missed.${p.reason}`), plan: tx(`plan.${p.plan}`) });
      case 'reviewed':
        return tx('audit.reviewed', { delta: p.delta ? signed(Number(p.delta)) : '0', reason: tx(`rvr.${p.reason}`) });
      case 'verified':
        return p.offlineAt ? `${t('audit.verified')} — ${t('audit.offline', { time: time(String(p.offlineAt)) })}` : t('audit.verified');
      default:
        return tx(`audit.${h.event}`, p);
    }
  };
  return (
    <ol className="relative space-y-3 border-l-2 border-line pl-4">
      {[...history].reverse().map((h, i) => (
        <li key={`${h.at}-${i}`} className="relative">
          <span className={cx('absolute -left-[1.42rem] top-1 h-3 w-3 rounded-full border-2 border-card', h.event === 'code_failed' || h.event === 'rejected' ? 'bg-crit' : h.event === 'accepted' ? 'bg-ok ring-2 ring-ok/30' : h.event === 'verified' || h.event === 'confirmed' ? 'bg-ok' : h.event === 'visit_cancelled' || h.event === 'reviewed' ? 'bg-high' : 'bg-teal')} />
          <div className={cx('text-[0.86rem] font-medium', h.event === 'code_failed' || h.event === 'rejected' ? 'text-crit' : 'text-ink')}>{describe(h)}</div>
          <div className="text-[0.74rem] text-muted">
            <span className="num">{time(h.at)}</span> · {tx(`role.${h.role}`)}
            {h.actor ? ` (${h.actor})` : ''} · {langName(h.lang)}
          </div>
        </li>
      ))}
    </ol>
  );
}
