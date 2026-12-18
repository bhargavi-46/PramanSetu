// Runs every morning at 05:00 IST on an EventBridge schedule (see template.yaml).
// Pulls tonight's minimum temperature for each district from Open-Meteo (free, no key)
// and stores it, so every urgency score reflects the real cold wave.
import { store } from './store.mjs';

export async function refreshDistricts() {
  await store.ensureSeeded();
  const districts = await store.listDistricts();
  const results = await Promise.all(
    districts.map(async (d) => {
      try {
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${d.lat}&longitude=${d.lon}` +
          `&daily=temperature_2m_min&timezone=Asia%2FKolkata&forecast_days=2`;
        const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        const mins = j?.daily?.temperature_2m_min ?? [];
        // The colder of today and tomorrow night decides the risk.
        const t = Math.min(...mins.filter((x) => typeof x === 'number'));
        if (!Number.isFinite(t)) throw new Error('no temperature in response');
        const updated = { ...d, minTempC: Math.round(t * 10) / 10, source: 'open-meteo', updatedAt: new Date().toISOString() };
        await store.putDistrict(updated);
        return { id: d.id, ok: true, minTempC: updated.minTempC };
      } catch (e) {
        return { id: d.id, ok: false, error: String(e.message ?? e), minTempC: d.minTempC };
      }
    }),
  );
  return results;
}

export async function handler() {
  const results = await refreshDistricts();
  console.log(JSON.stringify({ msg: 'cold-wave refresh', results }));
  return { results };
}
