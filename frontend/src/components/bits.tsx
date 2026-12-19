import { motion } from 'framer-motion';
import { CheckCircle2, CircleDot, CircleX, ShieldAlert, ShieldCheck, UserCog } from 'lucide-react';
import type { AuditEntry, Case, Score } from '../api';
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
  days: 'bg-ink',
  review: 'bg-[#0369A1]',
};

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
  const { tx } = useI18n();
  return (
    <div className="space-y-2">
      <ScoreStack score={score} height={12} />
      <ul className="grid gap-1.5 pt-1 sm:grid-cols-2">
        {[...score.parts].sort((a, b) => b.pts - a.pts).map((p) => (
          <li key={p.key} className="flex items-center gap-2 text-[0.85rem]">
            <span className={cx('h-2.5 w-2.5 shrink-0 rounded-sm', PART_COLOR[p.key])} />
            <span className="min-w-0 flex-1 text-ink">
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
const visitDone = (c: Case) => c.history.some((h) => h.event === 'code_matched') && (c.status === 'verified' || c.certificate === 'rejected');
const STAGES: { key: TKey; done: (c: Case) => boolean; doorstepOnly?: boolean }[] = [
  { key: 'stage.referred', done: () => true },
  { key: 'stage.triage', done: (c) => c.assignedChannel !== 'pending' },
  { key: 'stage.claimed', done: (c) => !!c.batchId || c.status === 'verified', doorstepOnly: true },
  { key: 'stage.code', done: visitDone, doorstepOnly: true },
  { key: 'stage.verified', done: (c) => c.status === 'verified' || c.certificate === 'rejected' },
  { key: 'stage.accepted', done: (c) => c.certificate === 'accepted' },
];

export function StageRail({ c }: { c: Case }) {
  const { t } = useI18n();
  const doorstep = c.assignedChannel === 'doorstep' || c.assignedChannel === 'pending';
  const stages = STAGES.filter((s) => doorstep || !s.doorstepOnly);
  const rejected = c.certificate === 'rejected';
  return (
    <ol className="flex items-start gap-0.5" aria-label={t('d.outcome')}>
      {stages.map((s, i) => {
        const last = i === stages.length - 1;
        const failed = last && rejected;
        const done = s.done(c);
        const label = failed ? t('stage.rejected') : last && c.status === 'verified' && !done ? t('cert.pending') : t(s.key);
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
