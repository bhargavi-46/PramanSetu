// Afternoon warmth rounds: group doorstep visits by ward pin code, order the stops with a
// nearest-neighbour route from the head post office, and time them so the whole round
// fits between 11:30 and 14:30 IST, the warmest (or in the South, the driest) hours.

export const STOPS_PER_BATCH = 6;
const START_MIN = 11 * 60 + 30;
const END_MIN = 14 * 60 + 30;
const VISIT_MIN = 18; // a doorstep DLC takes about 10-20 minutes
const SPEED_KMH = 18; // two-wheeler in town traffic
const ROAD_FACTOR = 1.35; // roads are longer than straight lines

export function km([lat1, lon1], [lat2, lon2]) {
  const R = 6371;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a)) * ROAD_FACTOR;
}

export function clock(min) {
  const m = Math.round(min / 5) * 5;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

// Nearest-neighbour order from the hub. Fine for up to 6 stops in one ward.
export function orderStops(hub, stops) {
  const left = [...stops];
  const out = [];
  let at = hub;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) if (km(at, left[i].location) < km(at, left[best].location)) best = i;
    const [s] = left.splice(best, 1);
    out.push(s);
    at = s.location;
  }
  return out;
}

// Times every stop and measures the round against separate trips from the hub.
export function planRoute(hub, ordered) {
  let t = START_MIN;
  let at = hub;
  let routeKm = 0;
  let separateKm = 0;
  const timed = ordered.map((s) => {
    const leg = km(at, s.location);
    routeKm += leg;
    separateKm += 2 * km(hub, s.location);
    t += (leg / SPEED_KMH) * 60;
    const slot = clock(t);
    t += VISIT_MIN;
    at = s.location;
    return { ...s, slot };
  });
  routeKm += ordered.length ? km(at, hub) : 0;
  t += ordered.length ? (km(at, hub) / SPEED_KMH) * 60 : 0;
  const r1 = (x) => Math.round(x * 10) / 10;
  return {
    stops: timed,
    routeKm: r1(routeKm),
    separateKm: r1(separateKm),
    savedKm: r1(Math.max(0, separateKm - routeKm)),
    durationMin: Math.round(t - START_MIN),
    endsAt: clock(t),
    withinWindow: t <= END_MIN,
  };
}

const ACTIVE = new Set(['dispatched', 'scheduled', 'verified']);

// cases: enriched cases (with .score). claims: [{id, agent, claimedAt}]
export function buildBatches(cases, districts, claims) {
  const dmap = Object.fromEntries(districts.map((d) => [d.id, d]));
  const claimMap = Object.fromEntries(claims.map((c) => [c.id, c]));
  const doorstep = cases.filter((c) => c.assignedChannel === 'doorstep' && ACTIVE.has(c.status) && c.location);

  const locked = new Map();
  const open = new Map();
  for (const c of doorstep) {
    if (c.batchId) {
      if (!locked.has(c.batchId)) locked.set(c.batchId, []);
      locked.get(c.batchId).push(c);
    } else if (c.status === 'dispatched') {
      const key = `${c.district}|${c.wardPin}`;
      if (!open.has(key)) open.set(key, []);
      open.get(key).push(c);
    }
  }

  const hubOf = (district) => {
    const d = dmap[district];
    return d?.hub ?? (d ? [d.lat, d.lon] : list0(district));
  };
  const list0 = (district) => doorstep.find((c) => c.district === district)?.location ?? [0, 0];
  const make = (id, district, pin, list, claim) => {
    const hub = hubOf(district);
    // Claimed rounds keep their order (by slot); open ones are routed fresh.
    const ordered = claim ? [...list].sort((a, b) => (a.slot ?? '').localeCompare(b.slot ?? '')) : orderStops(hub, list);
    const plan = planRoute(hub, ordered.map(stop));
    if (claim) plan.stops = plan.stops.map((s, i) => ({ ...s, slot: ordered[i].slot ?? s.slot }));
    return {
      id,
      district,
      wardPin: pin,
      hub,
      window: '11:30–14:30',
      claimedBy: claim?.agent ?? null,
      claimedAt: claim?.claimedAt ?? null,
      ...plan,
    };
  };

  const batches = [];
  for (const [id, list] of locked) {
    batches.push(make(id, list[0].district, list[0].wardPin, list, claimMap[id] ?? { agent: 'Authorized agent' }));
  }

  const used = new Set(locked.keys());
  for (const [key, list] of open) {
    const [district, pin] = key.split('|');
    const code = dmap[district]?.code ?? district.slice(0, 3).toUpperCase();
    list.sort((a, b) => b.score.total - a.score.total);
    let letter = 0;
    for (let i = 0; i < list.length; i += STOPS_PER_BATCH) {
      let id;
      do id = `${code}-${pin}-${String.fromCharCode(65 + letter++)}`;
      while (used.has(id));
      used.add(id);
      batches.push(make(id, district, pin, list.slice(i, i + STOPS_PER_BATCH), null));
    }
  }

  const urgency = (b) => Math.max(...b.stops.map((s) => s.score));
  return batches.sort((a, b) => Number(!!b.claimedBy) - Number(!!a.claimedBy) || urgency(b) - urgency(a));
}

function stop(c) {
  return {
    caseId: c.id,
    name: c.name,
    age: c.age,
    lang: c.lang,
    slot: c.slot ?? null,
    status: c.status,
    score: c.score.total,
    band: c.score.band,
    biometricStatus: c.biometricStatus,
    location: c.location,
    priorityRetry: !!c.priorityRetry,
  };
}
