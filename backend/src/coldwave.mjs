// Runs every morning at 05:00 IST on an EventBridge schedule (see template.yaml), and on
// demand from the coordinator's "Live weather" button.
// Pulls today's and tomorrow's minimum and maximum temperature and rainfall for every
// district from Open-Meteo (free, no key), so each urgency score reflects the real
// cold wave in the North, or heat and heavy rain in the South.
import { store } from './store.mjs';
import { weatherRisk } from './scoring.mjs';

const pick = (arr, fn) => {
  const v = (arr ?? []).filter((x) => typeof x === 'number');
  return v.length ? fn(...v) : null;
};

// One request for all districts (Open-Meteo takes comma-separated coordinates), retried with a
// growing wait: shared cloud hosts are sometimes slowed or rate-limited, and 7 parallel calls
// from one IP made that worse.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fetchAll(districts, attempts = 3) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${districts.map((d) => d.lat).join(',')}` +
    `&longitude=${districts.map((d) => d.lon).join(',')}` +
    `&daily=temperature_2m_min,temperature_2m_max,precipitation_sum&timezone=Asia%2FKolkata&forecast_days=2`;
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': UA } });
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 120)}`), { final: r.status === 429 });
      const j = await r.json();
      const list = Array.isArray(j) ? j : [j];
      if (list.length !== districts.length) throw new Error(`expected ${districts.length} locations, got ${list.length}`);
      return list;
    } catch (e) {
      last = e;
      if (e.final) break; // a used-up daily limit will not recover in seconds
      if (i < attempts - 1) await sleep(2000 * 3 ** i);
    }
  }
  throw last;
}

// Backup source: MET Norway (no key; asks for an identifying User-Agent). Used when Open-Meteo
// refuses, as it does for shared cloud addresses once their free daily limit is used up.
const UA = 'PramanSetu/1.0 github.com/bhargavi-46/PramanSetu';
export async function metNo(d) {
  const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${d.lat.toFixed(4)}&lon=${d.lon.toFixed(4)}`, {
    signal: AbortSignal.timeout(15000),
    headers: { 'user-agent': UA },
  });
  if (!r.ok) throw new Error(`MET Norway HTTP ${r.status}`);
  const ts = (await r.json())?.properties?.timeseries ?? [];
  const now = Date.now();
  const next = ts.filter((x) => Date.parse(x.time) - now < 36 * 3600_000);
  const temps = next.map((x) => x.data?.instant?.details?.air_temperature).filter((v) => typeof v === 'number');
  const rain = ts
    .filter((x) => Date.parse(x.time) - now < 24 * 3600_000)
    .reduce((s, x) => s + (x.data?.next_1_hours?.details?.precipitation_amount ?? 0), 0);
  if (!temps.length) throw new Error('MET Norway: no temperature');
  // Same shape as an Open-Meteo answer, so the code below handles both.
  return { daily: { temperature_2m_min: [Math.min(...temps)], temperature_2m_max: [Math.max(...temps)], precipitation_sum: [rain] }, source: 'met-no' };
}

export async function refreshDistricts() {
  await store.ensureSeeded();
  const districts = await store.listDistricts();
  const started = Date.now();
  let list;
  try {
    if (process.env.WEATHER_PRIMARY === 'off') throw new Error('primary source switched off');
    list = await fetchAll(districts);
  } catch (e) {
    const first = String(e?.cause?.code ?? e?.message ?? e);
    list = [];
    for (const d of districts) {
      try {
        list.push(await metNo(d));
      } catch (e2) {
        list.push({ error: `${first}; ${String(e2?.message ?? e2)}` });
      }
    }
  }
  // One write at a time: the file store rewrites a single JSON file.
  const results = [];
  for (const [i, d] of districts.entries()) {
    results.push(
      await (async () => {
      try {
        const j = list[i];
        if (j?.error) throw new Error(j.error);
        const min = pick(j?.daily?.temperature_2m_min, Math.min);
        const max = pick(j?.daily?.temperature_2m_max, Math.max);
        const rain = pick(j?.daily?.precipitation_sum, Math.max) ?? 0;
        if (min === null || max === null) throw new Error('no temperature in response');
        const round = (x) => Math.round(x * 10) / 10;
        const updated = {
          ...d,
          minTempC: round(min),
          maxTempC: round(max),
          rainMm: round(rain),
          source: j.source ?? 'open-meteo',
          updatedAt: new Date().toISOString(),
        };
        await store.putDistrict(updated);
        return { id: d.id, ok: true, minTempC: updated.minTempC, maxTempC: updated.maxTempC, rainMm: updated.rainMm, hazard: weatherRisk(updated).hazard, ms: Date.now() - started };
      } catch (e) {
        return { id: d.id, ok: false, error: String(e.message ?? e), minTempC: d.minTempC, maxTempC: d.maxTempC, rainMm: d.rainMm };
      }
      })(),
    );
  }
  return results;
}

export async function handler() {
  const results = await refreshDistricts();
  console.log(JSON.stringify({ msg: 'weather refresh', results }));
  return { results };
}
