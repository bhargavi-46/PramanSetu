// Transparent, deterministic urgency score (0-100) and channel recommendation.
// Every point carries a key the frontend translates, so a coordinator in any of the
// 7 languages can see *why* someone is at the top of the queue.

export const DAY_MS = 24 * 60 * 60 * 1000;

export function daysWithoutPension(c, now = Date.now()) {
  if (!c.pensionStoppedOn) return 0;
  const d = Math.floor((now - new Date(c.pensionStoppedOn + 'T00:00:00+05:30').getTime()) / DAY_MS);
  return Math.max(0, d);
}

// District weather risk engine: cold waves in the North, heatwaves and heavy rain in the
// South and on the coast. The worst hazard counts (they never stack).
export function weatherRisk(d) {
  if (!d) return { hazard: 'calm', pts: 0, value: null };
  const options = [];
  const min = d.minTempC;
  const max = d.maxTempC;
  const rain = d.rainMm ?? 0;
  if (typeof min === 'number') options.push({ hazard: 'cold', value: min, pts: min <= 4 ? 25 : min <= 7 ? 18 : min < 10 ? 10 : 0 });
  if (typeof max === 'number') options.push({ hazard: 'heat', value: max, pts: max >= 44 ? 25 : max >= 41 ? 18 : max > 38 ? 10 : 0 });
  options.push({ hazard: 'rain', value: rain, pts: rain >= 64.5 ? 20 : rain >= 35 ? 12 : rain >= 15 ? 6 : 0 });
  const worst = options.sort((a, b) => b.pts - a.pts)[0];
  return worst.pts > 0 ? worst : { hazard: 'calm', pts: 0, value: min ?? null };
}

export function bandFor(total) {
  return total >= 65 ? 'critical' : total >= 40 ? 'high' : 'routine';
}

// Three factors, each explained point by point:
//  need   - assistance needed: mobility, failed authentication, no smartphone, no family help
//  time   - time pressure: days without pension, days waiting, previous failed visits
//  travel - travel risk: tonight's cold, today's heat or heavy rain in the district
// Mobility outweighs age: a 65-year-old who cannot leave home needs more help than an
// 85-year-old who can do face authentication with family.
export const FACTOR_OF = {
  housebound: 'need', with_help: 'need', fp_failed: 'need', not_tried: 'need', alone: 'need', keypad: 'need', no_phone: 'need', widow: 'need', age: 'need', review: 'need',
  days: 'time', waiting: 'time', failed_visits: 'time', deadline: 'time',
  cold: 'travel', heat: 'travel', rain: 'travel',
};

export function scoreCase(c, district, now = Date.now()) {
  const parts = [];
  const add = (key, pts, v) => {
    if (pts > 0) parts.push(v === undefined ? { key, pts, f: FACTOR_OF[key] } : { key, pts, v, f: FACTOR_OF[key] });
  };

  const w = weatherRisk(district);
  if (w.pts > 0) add(w.hazard, w.pts, w.value);
  add('housebound', c.mobility === 'housebound' ? 18 : 0);
  add('with_help', c.mobility === 'with_help' ? 6 : 0);
  add('fp_failed', c.biometricStatus === 'failed' || c.biometricStatus === 'face_failed' ? 12 : 0);
  add('not_tried', c.biometricStatus === 'not_tried' ? 3 : 0);
  add('alone', c.livingAlone ? 10 : 0);
  add('keypad', c.phoneType === 'keypad' ? 6 : 0);
  add('no_phone', c.phoneType === 'none' ? 8 : 0);
  add('widow', c.widow ? 4 : 0);
  add('age', c.age >= 90 ? 8 : c.age >= 80 ? 5 : c.age >= 70 ? 2 : 0, c.age);
  const d = daysWithoutPension(c, now);
  add('days', Math.min(12, Math.round(d * 0.75)), d);
  const waited = c.createdAt && c.status !== 'verified' ? Math.floor((now - Date.parse(c.createdAt)) / DAY_MS) : 0;
  add('waiting', Math.min(8, waited * 2), waited);
  const failedVisits = c.history?.filter((h) => h.event === 'missed').length ?? c.failedVisits ?? 0;
  add('failed_visits', Math.min(12, failedVisits * 6), failedVisits);
  if (typeof c.deadlineDays === 'number') add('deadline', c.deadlineDays <= 3 ? 10 : c.deadlineDays <= 7 ? 5 : 0, c.deadlineDays);

  // A coordinator's recorded review moves the score up or down (shown with its reason).
  const review = c.review?.delta ? { delta: c.review.delta, reason: c.review.reason } : null;
  if (review && review.delta > 0) add('review', review.delta);
  const raw = parts.reduce((s, p) => s + p.pts, 0) + (review && review.delta < 0 ? review.delta : 0);
  const total = Math.max(0, Math.min(100, raw));
  const factors = { need: 0, time: 0, travel: 0 };
  for (const p of parts) if (p.key !== 'review') factors[p.f] += p.pts;
  return { total, band: bandFor(total), parts, factors, weatherPts: w.pts, daysWithoutPension: d, review };
}

// Which way out of the winter queue fits this person? Reasons are translation keys.
export function recommendChannel(c) {
  const smartphone = c.phoneType === 'own' || c.phoneType === 'family';
  const fp = c.biometricStatus === 'failed';

  if (c.mobility === 'housebound') {
    return { channel: 'doorstep', reasons: ['housebound', 'agent_home'] };
  }
  if (smartphone && c.biometricStatus !== 'face_failed') {
    return { channel: 'face', reasons: ['smartphone', 'face_no_fp', ...(fp ? ['face_avoids_fp'] : [])] };
  }
  if ((c.phoneType === 'keypad' || c.phoneType === 'none') && (c.age >= 80 || c.livingAlone)) {
    return { channel: 'doorstep', reasons: ['no_smartphone', c.livingAlone ? 'alone_nobody' : 'age80_morning'] };
  }
  return { channel: 'midday', reasons: ['can_travel', 'book_midday', ...(fp ? ['ask_iris'] : [])] };
}
