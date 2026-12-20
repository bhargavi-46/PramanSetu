import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import { BadgeCheck, CheckCircle2, CloudOff, Gauge, HeartHandshake, Hourglass, Info, KeyRound, ListChecks, Map as MapIcon, PlayCircle, RefreshCw, Columns2, Truck, UserCheck, Users, XCircle } from 'lucide-react';
import { api, type Batch, type LatLon, type Stop } from '../api';
import { useI18n } from '../i18n';
import { useApp } from '../state';
import { BandPill, Button, Card, Modal, Segmented, StatusChip, Toggle, cx, inputCls } from '../components/ui';
import { whatsappUrl } from '../utils/text';
import { DEMO_ROSTER, ESCALATE_AFTER_H, STOPS_PER_ROUND, hoursWaiting, isOverdue } from '../utils/risk';
import { translatorFor } from '../components/CaseDrawer';
import { saathiEvent } from '../components/guide/GuideProvider';

type Mode = 'map' | 'list' | 'split';
const BAND_HEX = { critical: '#B42318', high: '#B54708', routine: '#15803D' } as const;
const MISSED = ['dry_finger', 'face_mismatch', 'not_home', 'low_light'] as const;

const kmBetween = (a: LatLon, b: LatLon) => {
  const R = 6371, toR = Math.PI / 180;
  const dLa = (b[0] - a[0]) * toR, dLo = (b[1] - a[1]) * toR;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h)) * 1.35;
};

const stopIcon = (n: number, color: string, done: boolean) =>
  L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="ps-stop" style="--c:${done ? '#15803D' : color}">${done ? '✓' : n}</div>` });
const hubIcon = L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], html: '<div class="ps-hub">🏤</div>' });
const postmanIcon = L.divIcon({ className: '', iconSize: [36, 36], iconAnchor: [18, 18], html: '<div class="ps-postman">🛵</div>' });
const pulseIcon = (color: string) => L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9], html: `<div class="ps-marker pulse" style="--c:${color}"><span></span></div>` });

function FitTo({ points }: { points: LatLon[] }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

/** Postman animation along the route: returns current position and how many stops are reached. */
function useDispatchSim(path: LatLon[], resetKey: string) {
  const [progress, setProgress] = useState<number | null>(null);
  const raf = useRef(0);
  const legs = useMemo(() => {
    const out: number[] = [0];
    for (let i = 1; i < path.length; i++) out.push(out[i - 1] + kmBetween(path[i - 1], path[i]));
    return out;
  }, [path]);
  const total = legs.at(-1) ?? 0;
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    setProgress(null);
  }, [resetKey]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const start = () => {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const dur = 2600 * Math.max(1, path.length - 1);
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      setProgress(p);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  let pos: LatLon | null = null;
  let reached = 0;
  if (progress !== null && path.length > 1) {
    const d = progress * total;
    let i = 1;
    while (i < legs.length - 1 && legs[i] < d) i++;
    const f = legs[i] === legs[i - 1] ? 1 : (d - legs[i - 1]) / (legs[i] - legs[i - 1]);
    pos = [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f];
    reached = legs.filter((l, k) => k > 0 && l <= d + 1e-9).length;
  }
  return { start, progress, pos, reached, km: progress === null ? 0 : progress * total };
}

function VerifyDialog({ stop, onClose }: { stop: Stop | null; onClose: () => void }) {
  const { run, offline, queueVisit, notify } = useApp();
  const { t, tx } = useI18n();
  const [code, setCode] = useState('');
  const [missed, setMissed] = useState(false);
  // Winter wellness check: two quick questions while the postman is already at the door.
  const [warm, setWarm] = useState<boolean | null>(null);
  const [meds, setMeds] = useState<boolean | null>(null);
  useEffect(() => {
    setCode('');
    setMissed(false);
    setWarm(null);
    setMeds(null);
  }, [stop?.caseId]);
  if (!stop) return null;

  const wellness = { warm, meds };
  const needsHelp = warm === false || meds === false;
  const verify = async () => {
    if (offline) {
      queueVisit({ caseId: stop.caseId, name: stop.name, safetyCode: code, at: new Date().toISOString(), wellness });
      notify(t('rt.savedOffline'), 'info');
      return onClose();
    }
    const r = await run(() => api(`/api/cases/${stop.caseId}`, { method: 'PATCH', json: { action: 'verify', safetyCode: code, wellness } }), t('rt.matched', { name: stop.name }));
    if (r) {
      saathiEvent({ kind: 'celebrate', name: stop.name });
      if (needsHelp) notify(t('w.created', { name: stop.name }), 'info');
      onClose();
    } else setCode('');
  };
  const yesNo = (label: string, v: boolean | null, set: (b: boolean) => void) => (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[0.84rem]">{label}</span>
      <div className="inline-flex shrink-0 rounded-xl border border-line bg-card p-0.5" role="radiogroup" aria-label={label}>
        {[true, false].map((b) => (
          <button key={String(b)} role="radio" aria-checked={v === b} onClick={() => set(b)} className={cx('rounded-lg px-3 py-1 text-[0.8rem] font-semibold', v === b ? (b ? 'bg-ok text-white' : 'bg-crit text-white') : 'text-muted')}>
            {b ? t('common.yes') : t('common.no')}
          </button>
        ))}
      </div>
    </div>
  );
  const markMissed = async (reason: (typeof MISSED)[number]) => {
    const r = await run(() => api<{ plan: 'next_day' | 'iris_face' }>(`/api/cases/${stop.caseId}`, { method: 'PATCH', json: { action: 'missed', reason } }));
    if (r) {
      const plan = tx(`plan.${r.plan}`);
      notify(t('rt.missedDone', { plan }));
      const sms = translatorFor(stop.lang).t('rt.retrySms', { name: stop.name, plan: translatorFor(stop.lang).tx(`plan.${r.plan}`) });
      window.open(whatsappUrl(sms), '_blank', 'noopener');
      onClose();
    }
  };

  return (
    <Modal open onClose={onClose} label={t('rt.markDone')}>
      <div className="space-y-4 p-6">
        <div>
          <div className="text-[0.78rem] font-semibold text-muted">{t('rt.arrived', { name: stop.name })}</div>
          <h2 className="text-xl">{stop.name} · <span className="num">{stop.slot}</span></h2>
        </div>
        {!missed ? (
          <>
            <label className="block">
              <span className="mb-1.5 flex items-center gap-1.5 text-[0.86rem] font-semibold"><KeyRound size={16} className="text-saffron" /> {t('rt.enterCode')}</span>
              <input autoFocus inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={`${inputCls} num text-center text-3xl tracking-[0.6em]`} />
            </label>
            <p className="text-[0.78rem] text-muted">{t('rt.codeHint')}</p>
            <div className="space-y-2 rounded-2xl border border-line bg-canvas p-3" data-saathi="wellness">
              <div className="flex items-center gap-1.5 text-[0.84rem] font-semibold"><HeartHandshake size={16} className="text-saffron" /> {t('w.check')}</div>
              {yesNo(t('w.q.warm'), warm, setWarm)}
              {yesNo(t('w.q.meds'), meds, setMeds)}
              {needsHelp && <div className="rounded-xl bg-saffron-soft px-3 py-1.5 text-[0.78rem] font-medium">{t('w.willRefer')}</div>}
            </div>
            {offline && <div className="flex items-center gap-1.5 rounded-xl bg-weather-soft px-3 py-2 text-[0.82rem] text-weather"><CloudOff size={15} /> {t('rt.offlineOn')}</div>}
            <div className="flex flex-wrap gap-2">
              <Button variant="ok" className="flex-1" disabled={code.length !== 4} onClick={verify}>
                <BadgeCheck size={17} /> {t('rt.verifyBtn')}
              </Button>
              <Button variant="outline" onClick={() => setMissed(true)} disabled={offline}>
                <XCircle size={16} /> {t('rt.missed')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="font-semibold">{t('rt.missedTitle')}</div>
            <div className="grid grid-cols-2 gap-2">
              {MISSED.map((m) => (
                <Button key={m} variant="outline" onClick={() => markMissed(m)}>
                  {tx(`missed.${m}`)}
                </Button>
              ))}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setMissed(false)}>{t('common.back')}</Button>
          </>
        )}
      </div>
    </Modal>
  );
}

function BatchCard({ b, selected, onSelect }: { b: Batch; selected: boolean; onSelect: () => void }) {
  const { role, agentName, run, requestRole } = useApp();
  const { t, tx, num } = useI18n();
  const done = b.stops.filter((s) => s.status === 'verified').length;
  const claim = () => {
    if (role !== 'agent') return requestRole('agent');
    run(() => api(`/api/batches/${b.id}/claim`, { method: 'POST', json: { agent: agentName } }), t('rt.claimed', { agent: agentName }));
  };
  return (
    <div onClick={onSelect} className={cx('cursor-pointer rounded-2xl border bg-card p-3.5 transition', selected ? 'border-teal ring-2 ring-teal/20' : 'border-line hover:border-line-strong')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="num whitespace-nowrap text-[0.82rem] font-semibold text-teal">{b.id}</div>
          <div className="font-semibold">{tx(`district.${b.district}`)} · <span className="num">{b.wardPin}</span></div>
        </div>
        <span className={cx('max-w-[8.5rem] shrink-0 truncate rounded-full px-2 py-0.5 text-[0.7rem] font-bold', b.claimedBy ? 'bg-ok-soft text-ok' : 'bg-saffron-soft text-saffron')} title={b.claimedBy ?? undefined}>
          {b.claimedBy ? t('rt.claimed', { agent: b.claimedBy }) : t('rt.unclaimed')}
        </span>
      </div>
      <div className="mt-2 space-y-0.5 text-[0.78rem] text-muted">
        <div>{b.stops.length === 1 ? t('rt.home1') : t('rt.homes', { n: b.stops.length })} · {t('rt.verifiedOf', { a: done, b: b.stops.length })}</div>
        <div className="num">{b.savedKm >= 0.1 ? t('rt.km', { route: num(b.routeKm, 1), saved: num(b.savedKm, 1) }) : t('rt.kmOnly', { route: num(b.routeKm, 1) })}</div>
        <div className={cx('num', !b.withinWindow && 'text-crit')}>{t('rt.duration', { min: b.durationMin, end: b.endsAt })} · {b.window}</div>
      </div>
      {!b.claimedBy && (
        <Button size="sm" className="mt-2.5 w-full" onClick={(e) => { e.stopPropagation(); claim(); }}>
          <UserCheck size={15} /> {t('rt.claim')}
        </Button>
      )}
    </div>
  );
}

/** Real service capacity: who is waiting, how many visits today's agents can make, and who
 * is past the escalation deadline. Nothing here is a booking until an agent claims a round. */
function CapacityPanel() {
  const { cases, districts, openCase } = useApp();
  const { t, tx } = useI18n();
  const now = Date.now();
  const waiting = cases.filter((c) => c.assignedChannel === 'doorstep' && (c.status === 'dispatched' || c.status === 'scheduled'));
  const rows = districts
    .map((d) => {
      const w = waiting.filter((c) => c.district === d.id).length;
      const cap = (DEMO_ROSTER[d.id] ?? 0) * STOPS_PER_ROUND;
      return { id: d.id, w, cap, short: Math.max(0, w - cap) };
    })
    .filter((r) => r.w > 0);
  const agents = Object.values(DEMO_ROSTER).reduce((a, b) => a + b, 0);
  const capacity = agents * STOPS_PER_ROUND;
  const short = rows.reduce((s, r) => s + r.short, 0);
  const unclaimed = waiting.filter((c) => c.status === 'dispatched' && !c.batchId);
  const oldest = unclaimed.reduce((m, c) => Math.max(m, hoursWaiting(c, now)), 0);
  const overdue = unclaimed.filter((c) => isOverdue(c, now));
  const stat = (Icon: typeof Users, label: string, value: string, tone: string) => (
    <div className="flex items-center gap-2.5 rounded-xl bg-canvas p-2.5">
      <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', tone)}><Icon size={17} /></span>
      <div className="min-w-0">
        <div className="num text-lg font-semibold leading-tight">{value}</div>
        <div className="text-[0.72rem] font-medium leading-tight text-muted">{label}</div>
      </div>
    </div>
  );
  return (
    <Card className="p-4" data-saathi="capacity">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base"><Gauge size={18} className="text-teal" /> {t('cap.title')}</h3>
        <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[0.66rem] font-bold uppercase tracking-wide text-muted">{t('cap.roster')}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {stat(Users, t('cap.agents'), String(agents), 'bg-teal-soft text-teal')}
        {stat(Truck, t('cap.slots'), String(capacity), 'bg-weather-soft text-weather')}
        {stat(UserCheck, t('cap.waiting'), String(waiting.length), 'bg-saffron-soft text-saffron')}
        {stat(Hourglass, t('cap.oldest'), t('cap.hours', { n: Math.round(oldest) }), oldest > ESCALATE_AFTER_H ? 'bg-crit-soft text-crit' : 'bg-ink/5 text-muted')}
        {stat(XCircle, t('cap.overdue'), String(overdue.length), overdue.length ? 'bg-crit-soft text-crit' : 'bg-ok-soft text-ok')}
      </div>
      <div className="mt-3 grid gap-x-5 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-2 text-[0.78rem]">
            <span className="w-24 shrink-0 truncate font-semibold">{tx(`district.${r.id}`)}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-line/70" role="img" aria-label={`${r.w} / ${r.cap}`}>
              <div className={cx('h-full rounded-full', r.short ? 'bg-crit' : 'bg-teal')} style={{ width: `${Math.min(100, (r.w / Math.max(1, r.cap)) * 100)}%` }} />
            </div>
            <span className="num w-10 shrink-0 text-right text-muted">{r.w}/{r.cap}</span>
          </div>
        ))}
      </div>
      <div className={cx('mt-3 rounded-xl px-3 py-2 text-[0.82rem] font-medium', short ? 'bg-crit-soft text-crit' : 'bg-ok-soft text-ok')}>
        {short ? t('cap.short', { n: short }) : t('cap.ok')}
      </div>
      {overdue.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {overdue.map((c) => (
            <button key={c.id} onClick={() => openCase(c.id)} className="rounded-full border border-crit/30 bg-card px-2.5 py-1 text-[0.76rem] font-semibold text-crit hover:bg-crit-soft">
              {c.name} · <span className="num">{t('cap.hours', { n: Math.round(hoursWaiting(c, now)) })}</span>
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 flex items-start gap-1.5 text-[0.74rem] text-muted">
        <Info size={13} className="mt-0.5 shrink-0" />
        <span>{t('cap.rule', { n: STOPS_PER_ROUND, h: ESCALATE_AFTER_H })}. {t('cap.honest')}</span>
      </p>
    </Card>
  );
}

export default function DoorstepRoutes() {
  const { batches, cases, role, offline, setOffline, pendingVisits, syncVisits, notify, requestRole, agentName } = useApp();
  const { t, tx } = useI18n();
  const [mode, setMode] = useState<Mode>(() => (window.innerWidth < 1024 ? 'map' : 'split'));
  const [sel, setSel] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<Stop | null>(null);
  const batch = batches.find((b) => b.id === sel) ?? batches[0] ?? null;
  useEffect(() => {
    if (!sel && batches[0]) setSel(batches[0].id);
  }, [batches, sel]);

  const path = useMemo<LatLon[]>(() => (batch ? [batch.hub, ...batch.stops.map((s) => s.location)] : []), [batch]);
  const sim = useDispatchSim(path, batch?.id ?? '');
  const arrived = sim.reached > 0 && batch ? batch.stops[sim.reached - 1] : null;
  const others = cases.filter((c) => c.assignedChannel === 'doorstep' && c.status === 'dispatched' && c.location && c.district === batch?.district && !batch?.stops.some((s) => s.caseId === c.id));

  const canAct = role === 'agent' && !!batch?.claimedBy;
  const sync = async () => {
    const n = await syncVisits();
    notify(t('rt.synced', { n }));
  };

  const list = batch && (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-base"><span className="num text-teal">{batch.id}</span> · {tx(`district.${batch.district}`)}</h3>
        <span className="num text-[0.78rem] text-muted">{batch.window}</span>
      </div>
      <ol className="space-y-2">
        {batch.stops.map((s, i) => {
          const pending = pendingVisits.some((p) => p.caseId === s.caseId);
          return (
            <li key={s.caseId} className={cx('flex items-center gap-3 rounded-xl border p-2.5', arrived?.caseId === s.caseId ? 'border-saffron bg-saffron-soft' : 'border-line')}>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[0.78rem] font-bold text-white" style={{ background: s.status === 'verified' ? '#15803D' : BAND_HEX[s.band] }}>
                {s.status === 'verified' ? '✓' : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{s.name} <span className="font-normal text-muted">· {s.age}</span></div>
                <div className="flex flex-wrap items-center gap-1.5 text-[0.74rem]">
                  <span className="num font-semibold">{s.slot}</span>
                  <BandPill band={s.band} score={s.score} />
                  {s.priorityRetry && <span className="font-bold text-crit">{t('q.retry')}</span>}
                </div>
              </div>
              {s.status === 'verified' ? (
                <StatusChip status="verified" />
              ) : pending ? (
                <span className="rounded-full bg-weather-soft px-2 py-0.5 text-[0.7rem] font-bold text-weather">{t('rt.pending', { n: 1 })}</span>
              ) : canAct ? (
                <Button size="sm" variant="ok" onClick={() => setVerifying(s)}>
                  <CheckCircle2 size={14} /> <span className="hidden sm:inline">{t('rt.markDone')}</span>
                </Button>
              ) : null}
            </li>
          );
        })}
      </ol>
    </Card>
  );

  const map = batch && (
    <div className="relative h-[460px] overflow-hidden rounded-2xl border border-line lg:h-[560px]">
      <MapContainer center={batch.hub} zoom={13} scrollWheelZoom className="isolate h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitTo points={path} />
        <Polyline positions={path} pathOptions={{ color: '#0D5C55', weight: 4, opacity: 0.85, dashArray: '8 8' }} />
        <Marker position={batch.hub} icon={hubIcon}>
          <Popup>{t('rt.hub')}</Popup>
        </Marker>
        {batch.stops.map((s, i) => (
          <Marker key={s.caseId} position={s.location} icon={stopIcon(i + 1, BAND_HEX[s.band], s.status === 'verified')}>
            <Popup>
              <div className="space-y-0.5 text-[0.82rem]">
                <div className="font-bold">{i + 1}. {s.name}, {s.age}</div>
                <div className="num">{s.slot}</div>
                <div>{tx(`band.${s.band}`)} · {s.score} · {tx(`bio.${s.biometricStatus}`)}</div>
              </div>
            </Popup>
          </Marker>
        ))}
        {others.map((c) => (
          <Marker key={c.id} position={c.location!} icon={pulseIcon(BAND_HEX[c.score.band])}>
            <Popup>
              <div className="text-[0.82rem]"><b>{c.name}</b>, {c.age} · {tx(`band.${c.score.band}`)} {c.score.total}</div>
            </Popup>
          </Marker>
        ))}
        {sim.pos && <Marker position={sim.pos} icon={postmanIcon} />}
      </MapContainer>
      <div className="pointer-events-none absolute inset-x-3 top-3 z-[500] flex justify-between gap-2">
        <div className="pointer-events-auto ml-10 max-w-[60%] rounded-xl bg-card/95 px-3 py-2 text-[0.76rem] shadow-md">
          <div className="num font-semibold">
            {batch.savedKm >= 0.1 ? t('rt.km', { route: batch.routeKm.toFixed(1), saved: batch.savedKm.toFixed(1) }) : t('rt.kmOnly', { route: batch.routeKm.toFixed(1) })}
          </div>
          <div className="num text-muted">{t('rt.duration', { min: batch.durationMin, end: batch.endsAt })}</div>
        </div>
        <span data-saathi="dispatch" className="pointer-events-auto rounded-xl">
          <Button size="sm" variant="saffron" className="shadow-md" onClick={sim.start} disabled={sim.progress !== null && sim.progress < 1}>
            <PlayCircle size={16} /> <span className="hidden sm:inline">{t('rt.simulate')}</span>
          </Button>
        </span>
      </div>
      <AnimatePresence>
        {sim.progress !== null && (
          <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-x-3 bottom-3 z-[500] rounded-xl bg-ink/90 px-3 py-2.5 text-[0.82rem] text-white shadow-lg">
            <div className="flex items-center gap-2 font-semibold">
              <Truck size={16} className="text-[#F5B041]" />
              {sim.progress < 1 ? (arrived ? t('rt.arrived', { name: arrived.name }) : t('rt.simRunning')) : t('rt.simDone')}
            </div>
            <div className="num mt-0.5 opacity-80">{t('rt.simStats', { done: sim.reached, total: batch.stops.length, km: sim.km.toFixed(1) })}</div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-[#F5B041]" style={{ width: `${sim.progress * 100}%` }} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-3xl">{t('rt.title')}</h1>
          <p className="mt-1 text-muted">{t('rt.lead')}</p>
        </div>
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'map', label: <span className="inline-flex items-center gap-1"><MapIcon size={14} /> {t('rt.map')}</span> },
            { value: 'list', label: <span className="inline-flex items-center gap-1"><ListChecks size={14} /> {t('rt.list')}</span> },
            { value: 'split', label: <span className="inline-flex items-center gap-1"><Columns2 size={14} /> {t('rt.split')}</span> },
          ]}
        />
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-3">
        {role === 'agent' ? (
          <span className="text-[0.84rem]">{t('rt.claimAs')} <b>{agentName}</b></span>
        ) : (
          <button className="text-left text-[0.84rem] text-muted underline-offset-2 hover:underline" onClick={() => requestRole('agent')}>{t('rt.agentOnly')}</button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Toggle checked={offline} onChange={setOffline} label={<span className="inline-flex items-center gap-1"><CloudOff size={15} /> {t('rt.offline')}</span>} />
          {pendingVisits.length > 0 && (
            <Button size="sm" variant="primary" disabled={offline} onClick={sync}>
              <RefreshCw size={14} /> {t('rt.sync')} ({pendingVisits.length})
            </Button>
          )}
        </div>
      </Card>

      <CapacityPanel />

      {batches.length === 0 ? (
        <Card className="p-8 text-center text-muted">{t('rt.none')}</Card>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-3 overflow-x-auto pb-1">
            {batches.map((b) => (
              <div key={b.id} className="w-[17rem] shrink-0">
                <BatchCard b={b} selected={b.id === batch?.id} onSelect={() => setSel(b.id)} />
              </div>
            ))}
          </div>
          <div className={cx('grid gap-4', mode === 'split' && 'lg:grid-cols-[1.5fr_1fr]')}>
            {mode !== 'list' && map}
            {mode !== 'map' && list}
          </div>
        </div>
      )}
      <VerifyDialog stop={verifying} onClose={() => setVerifying(null)} />
    </div>
  );
}

