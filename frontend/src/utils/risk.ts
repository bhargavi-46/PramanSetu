import type { Band, Case, District, Hazard, Score, ScorePart } from '../api';

// Mirrors backend/src/scoring.mjs weatherRisk() so the What-If slider can re-rank the queue
// instantly in the browser. Keep the two in step.
export function weatherForTemp(t: number): { hazard: Hazard; pts: number } {
  if (t <= 4) return { hazard: 'cold', pts: 25 };
  if (t <= 7) return { hazard: 'cold', pts: 18 };
  if (t < 10) return { hazard: 'cold', pts: 10 };
  if (t >= 44) return { hazard: 'heat', pts: 25 };
  if (t >= 41) return { hazard: 'heat', pts: 18 };
  if (t > 38) return { hazard: 'heat', pts: 10 };
  return { hazard: 'calm', pts: 0 };
}

export const bandFor = (total: number): Band => (total >= 65 ? 'critical' : total >= 40 ? 'high' : 'routine');

/** The case's score with every district's weather replaced by a simulated temperature. */
export function simulatedScore(c: Case, temp: number | null): Score {
  if (temp === null) return c.score;
  const w = weatherForTemp(temp);
  const parts: ScorePart[] = c.score.parts.filter((p) => !['cold', 'heat', 'rain'].includes(p.key));
  if (w.pts > 0) parts.unshift({ key: w.hazard as ScorePart['key'], pts: w.pts, v: temp });
  const cut = c.score.review && c.score.review.delta < 0 ? c.score.review.delta : 0;
  const total = Math.max(0, Math.min(100, parts.reduce((s, p) => s + p.pts, 0) + cut));
  return { ...c.score, parts, total, band: bandFor(total), weatherPts: w.pts };
}

export const HAZARD_COLOR: Record<Hazard, string> = {
  cold: 'var(--color-weather)',
  heat: 'var(--color-high)',
  rain: 'var(--color-weather)',
  calm: 'var(--color-ok)',
};

/** The reading that matters for a district: min temp for cold, max for heat, rain for rain. */
export function headline(d: District): { hazard: Hazard; value: string } {
  const h = d.risk.hazard;
  if (h === 'heat') return { hazard: h, value: `${d.maxTempC.toFixed(1)}°C` };
  if (h === 'rain') return { hazard: h, value: `${d.rainMm.toFixed(0)} mm` };
  return { hazard: h, value: `${d.minTempC.toFixed(1)}°C` };
}

export const BAND_COLOR: Record<Band, string> = {
  critical: 'var(--color-crit)',
  high: 'var(--color-high)',
  routine: 'var(--color-ok)',
};

// Seniors' helpline: Elderline, the Government of India's national helpline for senior citizens.
export const HELPLINE = 'Elderline 14567';
// Escalation deadline for an unclaimed doorstep request (mirrors the server).
export const ESCALATE_AFTER_H = 48;
export const STOPS_PER_ROUND = 6;
// Demo roster: authorised doorstep agents on duty per district today.
export const DEMO_ROSTER: Record<string, number> = { lucknow: 1, kanpur: 1, patna: 1, hyderabad: 1, warangal: 1, vijayawada: 1, chennai: 1 };
export const hoursWaiting = (c: Case, now = Date.now()) => (c.assignedAt ? (now - Date.parse(c.assignedAt)) / 3600_000 : 0);
export const isOverdue = (c: Case, now = Date.now()) =>
  c.assignedChannel === 'doorstep' && c.status === 'dispatched' && !c.batchId && hoursWaiting(c, now) > ESCALATE_AFTER_H;

export function badgeFor(agent: string, district: string) {
  let h = 7;
  for (const ch of agent + district) h = (h * 31 + ch.charCodeAt(0)) % 9000;
  return `IPPB-${district.slice(0, 3).toUpperCase()}-${1000 + h}`;
}
