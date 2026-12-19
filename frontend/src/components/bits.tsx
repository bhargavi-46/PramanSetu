import { motion } from 'framer-motion';
import { CheckCircle2, CircleDot, ShieldAlert, ShieldCheck } from 'lucide-react';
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
};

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
            <span className="min-w-0 flex-1 text-ink">{partLabel(tx, p)}</span>
            <span className="num font-semibold text-muted">+{p.pts}</span>
          </li>
        ))}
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

const STAGES: { key: TKey; done: (c: Case) => boolean }[] = [
  { key: 'stage.referred', done: () => true },
  { key: 'stage.triage', done: (c) => c.assignedChannel !== 'pending' },
  { key: 'stage.claimed', done: (c) => !!c.batchId || c.history.some((h) => h.event === 'claimed') },
  { key: 'stage.code', done: (c) => c.history.some((h) => h.event === 'code_matched') },
  { key: 'stage.verified', done: (c) => c.status === 'verified' },
];

export function StageRail({ c }: { c: Case }) {
  const { t } = useI18n();
  const stages = c.assignedChannel === 'doorstep' || c.assignedChannel === 'pending' ? STAGES : [STAGES[0], STAGES[1], STAGES[4]];
  return (
    <ol className="flex items-start gap-1">
      {stages.map((s, i) => {
        const done = s.done(c);
        return (
          <li key={s.key} className="flex flex-1 flex-col items-center gap-1 text-center">
            <div className="flex w-full items-center">
              <div className={cx('h-0.5 flex-1', i === 0 ? 'opacity-0' : done ? 'bg-ok' : 'bg-line')} />
              {done ? <CheckCircle2 size={20} className="shrink-0 text-ok" /> : <CircleDot size={20} className="shrink-0 text-line-strong" />}
              <div className={cx('h-0.5 flex-1', i === stages.length - 1 ? 'opacity-0' : stages[i + 1].done(c) ? 'bg-ok' : 'bg-line')} />
            </div>
            <span className={cx('text-[0.7rem] font-semibold leading-tight', done ? 'text-ink' : 'text-muted')}>{t(s.key)}</span>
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
          <span className={cx('absolute -left-[1.42rem] top-1 h-3 w-3 rounded-full border-2 border-card', h.event === 'code_failed' ? 'bg-crit' : h.event === 'verified' || h.event === 'confirmed' ? 'bg-ok' : 'bg-teal')} />
          <div className={cx('text-[0.86rem] font-medium', h.event === 'code_failed' ? 'text-crit' : 'text-ink')}>{describe(h)}</div>
          <div className="text-[0.74rem] text-muted">
            <span className="num">{time(h.at)}</span> · {tx(`role.${h.role}`)}
            {h.actor ? ` (${h.actor})` : ''} · {langName(h.lang)}
          </div>
        </li>
      ))}
    </ol>
  );
}
