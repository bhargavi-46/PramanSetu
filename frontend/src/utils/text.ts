import type { Case, ScorePart, Stats } from '../api';
import type { Lang, Params, TKey } from '../i18n';

type T = (key: TKey, params?: Params) => string;
type TX = (key: string, params?: Params) => string;

// ---------- privacy guardrail (mirrors the backend, which has the final say) ----------
const SENSITIVE: [RegExp, TKey][] = [
  [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, 'err.PRIVACY_AADHAAR'],
  [/(otp|pin|ओटीपी|पिन|ఓటీపీ|పిన్|ஓடிபி|ಒಟಿಪಿ|ওটিপি)\D{0,12}\d{4,6}\b/i, 'err.PRIVACY_OTP'],
  [/\b\d{9,18}\b/, 'err.PRIVACY_ACCOUNT'],
];
export function privacyIssue(text: string): TKey | null {
  for (const [re, key] of SENSITIVE) if (re.test(text)) return key;
  return null;
}

// ---------- score parts ----------
export function partLabel(tx: TX, p: ScorePart) {
  const v = p.v === undefined ? '' : p.key === 'cold' || p.key === 'heat' ? p.v.toFixed(1) : String(Math.round(p.v));
  return tx(`part.${p.key}`, { v });
}

// ---------- template briefing, composed from translations ----------
export interface TemplateBriefing {
  summary: string;
  checklist: string[];
  tips: string[];
  script: string;
}

export function templateBriefing(t: T, tx: TX, c: Pick<Case, 'name' | 'age' | 'category' | 'schemeRequiresNonRemarriage' | 'biometricStatus' | 'score'>): TemplateBriefing {
  const top = [...c.score.parts].sort((a, b) => b.pts - a.pts).slice(0, 3);
  const checklist = [t('b.check.ppo'), t('b.check.passbook'), t('b.check.aadhaar'), t('b.check.mobile')];
  if (c.schemeRequiresNonRemarriage) checklist.push(t('b.check.nonremarriage'));
  if (c.category === 'state' || c.category === 'epfo') checklist.push(t('b.check.reemploy'));
  const hazard = c.score.parts.find((p) => p.key === 'cold' || p.key === 'heat' || p.key === 'rain')?.key;
  const tips = [hazard === 'heat' ? t('b.tip.heat') : hazard === 'rain' ? t('b.tip.rain') : t('b.tip.cold')];
  if (c.biometricStatus === 'failed' || c.biometricStatus === 'not_tried') tips.push(t('b.tip.moist'), t('b.tip.fingers'), t('b.tip.iris'));
  return {
    summary: t('b.summary', {
      name: c.name,
      age: c.age,
      band: tx(`band.${c.score.band}`),
      score: c.score.total,
      reasons: top.map((p) => partLabel(tx, p)).join('; '),
    }),
    checklist,
    tips,
    script: t('b.script', { name: c.name }),
  };
}

// ---------- sharing ----------
export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function downloadFile(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function casesCsv(cases: Case[], tx: TX, lang: Lang, m?: Stats & { capacityGap: number }) {
  const head = ['case_id', 'name', 'age', 'district', 'ward_pin', 'language', 'score', 'band', 'channel', 'status', 'slot', 'created_at', 'verified_at', 'certificate', 'accepted_at', 'missed_visits', 'wellness'];
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = cases.map((c) =>
    [c.id, c.name, c.age, tx(`district.${c.district}`), c.wardPin, c.lang, c.score.total, tx(`band.${c.score.band}`), tx(`channel.${c.assignedChannel}`), tx(`status.${c.status}`), c.slot ?? '', c.createdAt, c.verifiedAt ?? '', c.certificate ?? '', c.acceptedAt ?? '', c.history.filter((h) => h.event === 'missed').length, c.wellness?.status ?? ''].map(esc).join(','),
  );
  // BOM so Excel opens Indian scripts correctly
  const pct = (v: number | null) => (v === null ? 'n/a' : `${v}%`);
  const summary = m
    ? [
        `# first_attempt_completion_rate,${pct(m.firstAttemptRate)},of ${m.firstAttemptOf} completed`,
        `# biometric_fallback_rate,${pct(m.fallbackRate)},${m.fallbackSaved} of ${m.fallbackOf} with failed fingerprints completed`,
        `# avg_hours_request_to_accepted,${m.avgHoursToAccepted ?? 'n/a'}`,
        `# unserved_capacity_gap_today,${m.capacityGap}`,
        `# wellness_referrals_open,${m.wellnessOpen}`,
        `# wellness_referrals_resolved,${m.wellnessResolved}`,
      ].join('\n') + '\n'
    : '';
  return `\uFEFF# PramanSetu report (${lang}) ${new Date().toISOString()}\n${summary}${head.join(',')}\n${rows.join('\n')}\n`;
}
