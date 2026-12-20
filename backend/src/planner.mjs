// District capacity planner: "200 requests, 5 agents, 30 visits today — who goes first?"
// Builds a simulated district of fictional seniors (deterministic, so the demo repeats),
// scores each one with the same three-factor engine as the live queue, and allocates
// today's doorstep visits. Everyone else gets a suitable alternative, a place in line,
// or an escalation. Nothing here is a real person.
import { recommendChannel, scoreCase, weatherRisk, DAY_MS } from './scoring.mjs';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pickW = (r, items) => {
  let x = r() * items.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of items) if ((x -= w) < 0) return v;
  return items[0][0];
};

export const ESCALATE_WAIT_DAYS = 2;

export function planDistrict({ district, agents = 5, perAgent = 6, requests = 200, seed = 2026, now = Date.now() }) {
  const r = rng(seed + (district?.id ?? '').length * 97);
  const wards = 8;
  const people = [];
  for (let i = 0; i < requests; i++) {
    const age = 60 + Math.floor(Math.pow(r(), 0.8) * 36);
    const mobility = pickW(r, [['housebound', 20], ['with_help', 38], ['can_travel', 42]]);
    const phoneType = pickW(r, [['none', 9], ['keypad', 41], ['family', 30], ['own', 20]]);
    const biometricStatus = pickW(r, [['failed', 30], ['not_tried', 25], ['worked', 37], ['face_failed', 8]]);
    const pensionStatus = pickW(r, [['stopped', 35], ['delayed', 12], ['active', 43], ['unknown', 10]]);
    const stoppedDays = pensionStatus === 'stopped' ? 1 + Math.floor(r() * 19) : pensionStatus === 'delayed' ? 1 + Math.floor(r() * 5) : 0;
    const waited = Math.floor(Math.pow(r(), 1.6) * 6);
    const failedVisits = pickW(r, [[0, 84], [1, 12], [2, 4]]);
    const p = {
      id: `R-${String(i + 1).padStart(3, '0')}`,
      age,
      mobility,
      phoneType,
      biometricStatus,
      livingAlone: r() < 0.24,
      widow: r() < 0.18,
      pensionStatus,
      pensionStoppedOn: stoppedDays ? new Date(now - stoppedDays * DAY_MS).toISOString().slice(0, 10) : null,
      deadlineDays: pensionStatus === 'active' ? 1 + Math.floor(r() * 20) : null,
      createdAt: new Date(now - waited * DAY_MS - 3600_000).toISOString(),
      status: 'new',
      history: Array.from({ length: failedVisits }, () => ({ event: 'missed' })),
      ward: 1 + Math.floor(r() * wards),
      waited,
      failedVisits,
      stoppedDays,
    };
    // Someone whose doorstep visit already failed still needs a doorstep follow-up.
    const rec = failedVisits ? { channel: 'doorstep', reasons: ['retry'] } : recommendChannel(p);
    const need = rec.channel === 'midday' && phoneType === 'none' ? 'volunteer' : rec.channel;
    const score = scoreCase(p, district, now);
    people.push({ ...p, need, reasons: rec.reasons, score });
  }

  const capacity = agents * perAgent;
  const door = people.filter((p) => p.need === 'doorstep').sort((a, b) => b.score.total - a.score.total || b.waited - a.waited || a.id.localeCompare(b.id));
  const allocated = door.slice(0, capacity);
  const rest = door.slice(capacity);

  // Rounds: keep each agent inside one or two neighbouring wards.
  const byWard = [...allocated].sort((a, b) => a.ward - b.ward || b.score.total - a.score.total);
  const rounds = Array.from({ length: agents }, (_, k) => ({ agent: k + 1, wards: [], visits: 0 }));
  byWard.forEach((p, idx) => {
    const k = Math.floor(idx / perAgent);
    p.decision = 'allocated';
    p.agent = k + 1;
    p.slot = `${String(11 + Math.floor((30 + (idx % perAgent) * 30) / 60)).padStart(2, '0')}:${String((30 + (idx % perAgent) * 30) % 60).padStart(2, '0')}`;
    if (!rounds[k].wards.includes(p.ward)) rounds[k].wards.push(p.ward);
    rounds[k].visits++;
  });

  rest.forEach((p, idx) => {
    // Past 48 hours in line, a deadline within 3 days, or no pension for 2 weeks: a person must act today.
    p.escalation = p.waited >= ESCALATE_WAIT_DAYS ? 'waited' : (p.deadlineDays ?? 99) <= 3 ? 'deadline' : p.stoppedDays >= 14 ? 'stopped_long' : null;
    p.decision = p.escalation ? 'escalated' : 'waiting';
    p.position = idx + 1;
    p.etaDays = Math.ceil((idx + 1) / Math.max(1, capacity));
  });
  for (const p of people) if (!p.decision) p.decision = 'alternative';

  const count = (f) => people.filter(f).length;
  const unserved = rest.length;
  const summary = {
    requests,
    capacity,
    needDoorstep: door.length,
    allocated: allocated.length,
    alternatives: { face: count((p) => p.need === 'face'), midday: count((p) => p.need === 'midday'), volunteer: count((p) => p.need === 'volunteer') },
    waiting: count((p) => p.decision === 'waiting'),
    escalated: count((p) => p.decision === 'escalated'),
    // Agents needed to clear today's unserved doorstep list tomorrow.
    extraAgents: Math.ceil(unserved / perAgent),
    cutoff: allocated.length ? allocated.reduce((m, p) => Math.min(m, p.score.total), 100) : null,
  };
  const order = { allocated: 0, escalated: 1, waiting: 2, alternative: 3 };
  const rows = people
    .sort((a, b) => order[a.decision] - order[b.decision] || b.score.total - a.score.total || a.id.localeCompare(b.id))
    .map((p, i) => ({
      id: p.id, rank: i + 1, age: p.age, mobility: p.mobility, phoneType: p.phoneType, biometricStatus: p.biometricStatus,
      livingAlone: p.livingAlone, pensionStatus: p.pensionStatus, deadlineDays: p.deadlineDays, stoppedDays: p.stoppedDays, escalation: p.escalation ?? null, waited: p.waited, failedVisits: p.failedVisits,
      ward: p.ward, need: p.need, reasons: p.reasons, decision: p.decision, agent: p.agent ?? null, slot: p.slot ?? null,
      position: p.position ?? null, etaDays: p.etaDays ?? null,
      score: { total: p.score.total, band: p.score.band, factors: p.score.factors, parts: p.score.parts },
    }));
  const w = weatherRisk(district);
  return {
    simulated: true,
    district: district?.id ?? null,
    weather: district ? { hazard: w.hazard, value: w.value, pts: w.pts, minTempC: district.minTempC, maxTempC: district.maxTempC, rainMm: district.rainMm, source: district.source ?? 'seed', updatedAt: district.updatedAt ?? null } : null,
    agents, perAgent, summary, rounds, people: rows,
  };
}
