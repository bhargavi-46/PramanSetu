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

export async function refreshDistricts() {
  await store.ensureSeeded();
  const districts = await store.listDistricts();
  return Promise.all(
    districts.map(async (d) => {
      const started = Date.now();
      try {
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${d.lat}&longitude=${d.lon}` +
          `&daily=temperature_2m_min,temperature_2m_max,precipitation_sum&timezone=Asia%2FKolkata&forecast_days=2`;
        const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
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
          source: 'open-meteo',
          updatedAt: new Date().toISOString(),
        };
        await store.putDistrict(updated);
        return { id: d.id, ok: true, minTempC: updated.minTempC, maxTempC: updated.maxTempC, rainMm: updated.rainMm, hazard: weatherRisk(updated).hazard, ms: Date.now() - started };
      } catch (e) {
        return { id: d.id, ok: false, error: String(e.message ?? e), minTempC: d.minTempC, maxTempC: d.maxTempC, rainMm: d.rainMm };
      }
    }),
  );
}

export async function handler() {
  const results = await refreshDistricts();
  console.log(JSON.stringify({ msg: 'weather refresh', results }));
  return { results };
}
