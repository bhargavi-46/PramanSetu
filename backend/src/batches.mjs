// Afternoon warmth rounds: group doorstep visits by ward pin code into batches an
// authorized agent can finish between 11:30 and 14:30 IST, most urgent first.

export const STOPS_PER_BATCH = 6;
const SLOT_START_MIN = 11 * 60 + 30;
const SLOT_LEN_MIN = 30;

export function slotLabel(i) {
  const m = SLOT_START_MIN + i * SLOT_LEN_MIN;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

const ACTIVE = new Set(['Dispatched', 'Scheduled', 'Verified', 'Retry']);

// cases: enriched cases (with .score). claims: [{id, agent, claimedAt}]
export function buildBatches(cases, districts, claims) {
  const dmap = Object.fromEntries(districts.map((d) => [d.id, d]));
  const claimMap = Object.fromEntries(claims.map((c) => [c.id, c]));
  const doorstep = cases.filter((c) => c.assignedChannel === 'IPPB Doorstep' && ACTIVE.has(c.status));

  // Cases already locked into a claimed batch keep their batch and slot.
  const locked = new Map();
  const open = new Map();
  for (const c of doorstep) {
    if (c.batchId) {
      if (!locked.has(c.batchId)) locked.set(c.batchId, []);
      locked.get(c.batchId).push(c);
    } else if (c.status === 'Dispatched') {
      const key = `${c.district}|${c.wardPin}`;
      if (!open.has(key)) open.set(key, []);
      open.get(key).push(c);
    }
  }

  const batches = [];
  for (const [id, list] of locked) {
    const first = list[0];
    batches.push({
      id,
      district: first.district,
      districtName: dmap[first.district]?.name ?? first.district,
      wardPin: first.wardPin,
      window: '11:30–14:30 IST',
      claimedBy: claimMap[id]?.agent ?? 'Authorized agent',
      claimedAt: claimMap[id]?.claimedAt,
      stops: list
        .sort((a, b) => (a.slot ?? '').localeCompare(b.slot ?? ''))
        .map(stop),
    });
  }

  const usedIds = new Set(locked.keys());
  for (const [key, list] of open) {
    const [district, pin] = key.split('|');
    const code = dmap[district]?.code ?? district.slice(0, 3).toUpperCase();
    list.sort((a, b) => b.score.total - a.score.total);
    let letter = 0;
    for (let i = 0; i < list.length; i += STOPS_PER_BATCH) {
      let id;
      do id = `${code}-${pin}-${String.fromCharCode(65 + letter++)}`;
      while (usedIds.has(id));
      usedIds.add(id);
      batches.push({
        id,
        district,
        districtName: dmap[district]?.name ?? district,
        wardPin: pin,
        window: '11:30–14:30 IST',
        claimedBy: null,
        stops: list.slice(i, i + STOPS_PER_BATCH).map((c, j) => ({ ...stop(c), slot: slotLabel(j) })),
      });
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
    slot: c.slot ?? null,
    status: c.status,
    score: c.score.total,
    band: c.score.band,
    biometricStatus: c.biometricStatus,
  };
}
