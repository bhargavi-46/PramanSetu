import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, BadgeCheck, CalendarCheck, CircleX, FileCheck2, Inbox, Users, UserRoundCheck, Scale, CloudRain, Download, Fingerprint, Gauge, Handshake, HeartHandshake, Hourglass, IndianRupee, Landmark, Phone, Plane, RefreshCw, Route, ScanFace, Search, ShieldCheck, Snowflake, Sun, ThermometerSnowflake, Timer, TriangleAlert, Truck } from 'lucide-react';
import { api, type Hazard } from '../api';
import { useI18n } from '../i18n';
import { useApp } from '../state';
import { DEMO_ROSTER, ESCALATE_AFTER_H, STOPS_PER_ROUND, headline } from '../utils/risk';
import type { Case, Stats } from '../api';
import { casesCsv, downloadFile } from '../utils/text';
import { Button, Card, CountUp, SectionTitle, cx } from '../components/ui';
import { useGuide } from '../components/guide/GuideProvider';

const HAZ_ICON: Record<Hazard, typeof Sun> = { cold: Snowflake, heat: Sun, rain: CloudRain, calm: Sun };
const HAZ_CLS: Record<Hazard, string> = { cold: 'text-weather bg-weather-soft', heat: 'text-high bg-high-soft', rain: 'text-weather bg-weather-soft', calm: 'text-ok bg-ok-soft' };

/** Seniors waiting for a doorstep visit beyond the postman slots each district has today. */
export function capacityGap(cases: Case[]) {
  const waiting = cases.filter((c) => c.assignedChannel === 'doorstep' && (c.status === 'dispatched' || c.status === 'scheduled'));
  const slots = Object.values(DEMO_ROSTER).reduce((a, b) => a + b, 0) * STOPS_PER_ROUND;
  const gap = Object.entries(DEMO_ROSTER).reduce((s, [d, n]) => s + Math.max(0, waiting.filter((c) => c.district === d).length - n * STOPS_PER_ROUND), 0);
  return { waiting: waiting.length, slots, gap };
}

/** Operational outcomes from recorded events, not assumptions. */
function OutcomeMetrics() {
  const { stats, cases } = useApp();
  const { t } = useI18n();
  if (!stats) return null;
  const s: Stats = stats;
  const cap = capacityGap(cases);
  const dash = (v: number | null, unit = '') => (v === null || v === undefined ? '—' : `${v}${unit}`);
  const tiles = [
    { icon: BadgeCheck, tone: 'bg-ok-soft text-ok', v: dash(s.firstAttemptRate, '%'), label: t('m.first'), sub: t('m.firstSub', { n: s.firstAttemptOf, missed: s.missedVisits }) },
    { icon: Fingerprint, tone: 'bg-weather-soft text-weather', v: dash(s.fallbackRate, '%'), label: t('m.fallback'), sub: t('m.fallbackSub', { a: s.fallbackSaved, b: s.fallbackOf }) },
    { icon: Timer, tone: 'bg-teal-soft text-teal', v: s.avgHoursToAccepted === null ? '—' : t('cap.hours', { n: s.avgHoursToAccepted }), label: t('m.hours'), sub: t('m.hoursSub', { n: s.pensionsRestored }) },
    { icon: Truck, tone: cap.gap ? 'bg-crit-soft text-crit' : 'bg-ok-soft text-ok', v: String(cap.gap), label: t('m.gap'), sub: t('m.gapSub', { w: cap.waiting, s: cap.slots }) },
    { icon: HeartHandshake, tone: 'bg-saffron-soft text-saffron', v: `${s.wellnessOpen} / ${s.wellnessResolved}`, label: t('m.wellness'), sub: t('m.wellnessSub') },
  ];
  return (
    <Card className="p-4" data-saathi="metrics">
      <SectionTitle aside={<span className="rounded-full bg-ok-soft px-2 py-0.5 text-[0.64rem] font-bold uppercase tracking-wide text-ok">{t('m.measured')}</span>}>{t('m.title')}</SectionTitle>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-2xl bg-canvas p-3">
            <div className="flex items-center gap-2">
              <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-xl', x.tone)}><x.icon size={16} /></span>
              <span className="num text-2xl font-semibold">{x.v}</span>
            </div>
            <div className="mt-1.5 text-[0.8rem] font-semibold leading-tight">{x.label}</div>
            <div className="mt-0.5 text-[0.7rem] leading-snug text-muted">{x.sub}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// Per senior who no longer has to go to the bank (stated on screen in ov.saved.note).
const QUEUE_HOURS = 2.5;
const TRIP_KM = 12;
const FARE_RS = 180;

function BeforeAfter() {
  const { t } = useI18n();
  const [pos, setPos] = useState(52);
  const Panel = ({ after }: { after?: boolean }) => (
    <div className={cx('absolute inset-0 flex flex-col justify-between p-5 sm:p-7', after ? 'bg-gradient-to-br from-[#FFF4DC] via-[#FCE3B0] to-[#F6C77A] text-ink' : 'bg-gradient-to-br from-[#1F2B36] via-[#2E3D4B] to-[#4A5A68] text-white')}>
      <div className={cx('flex items-center justify-between', after && 'flex-row-reverse')}>
        <span className={cx('rounded-full px-3 py-1 text-[0.72rem] font-bold uppercase tracking-wider', after ? 'bg-teal text-white' : 'bg-white/15')}>{after ? t('ov.after') : t('ov.before')}</span>
        <span className="num text-3xl font-semibold sm:text-4xl">{after ? t('ov.after.time') : t('ov.before.time')}</span>
      </div>
      <ul className={cx('space-y-2 text-[0.92rem] sm:text-base', after && 'ml-auto text-right')}>
        {([1, 2, 3, 4] as const).map((n) => (
          <li key={n} className={cx('flex items-center gap-2', after && 'flex-row-reverse')}>
            {after ? <BadgeCheck size={18} className="shrink-0 text-teal" /> : <TriangleAlert size={18} className="shrink-0 text-[#FCA5A5]" />}
            {t(`ov.${after ? 'after' : 'before'}.${n}`)}
          </li>
        ))}
      </ul>
      {!after && (
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ background: 'radial-gradient(ellipse at 30% 20%, rgba(255,255,255,.35), transparent 60%)' }} />
      )}
    </div>
  );
  return (
    <div className="relative h-72 select-none overflow-hidden rounded-3xl shadow-xl sm:h-80">
      <Panel after />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <Panel />
      </div>
      <div className="pointer-events-none absolute inset-y-0 w-1 bg-white shadow-[0_0_12px_rgba(0,0,0,.4)]" style={{ left: `calc(${pos}% - 2px)` }}>
        <div className="absolute top-1/2 left-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-lg">⇆</div>
      </div>
      <input type="range" min={4} max={96} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label={t('ov.drag')} className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
    </div>
  );
}

type Evidence = 'confirmed' | 'pending' | 'unresolved' | 'estimate' | 'demo' | 'live';
const EVIDENCE_CLS: Record<Evidence, string> = {
  confirmed: 'bg-ok-soft text-ok',
  pending: 'bg-saffron-soft text-saffron',
  unresolved: 'bg-crit-soft text-crit',
  estimate: 'bg-ink/5 text-muted',
  demo: 'bg-weather-soft text-weather',
  live: 'bg-teal-soft text-teal',
};

/** Says how much to trust a number: confirmed, waiting, unresolved or only an estimate. */
export function EvidenceTag({ kind }: { kind: Exclude<Evidence, 'live'> }) {
  const { t } = useI18n();
  return <span className={cx('rounded-full px-2 py-0.5 text-[0.64rem] font-bold uppercase tracking-wide', EVIDENCE_CLS[kind])}>{t(`label.${kind}`)}</span>;
}

/** The judge's first question: IPPB already visits homes, so why PramanSetu? */
function WhyNeeded() {
  const { t } = useI18n();
  return (
    <Card className="grid gap-4 border-teal/25 bg-teal-soft/40 p-4 sm:p-5 md:grid-cols-[0.9fr_1.4fr]">
      <div>
        <div className="text-[0.72rem] font-bold uppercase tracking-wide text-teal">{t('why.kicker')}</div>
        <h2 className="mt-1 text-xl leading-snug">{t('why.q')}</h2>
      </div>
      <div className="space-y-2 text-[0.92rem]">
        <p>{t('why.a')}</p>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {(['why.1', 'why.2', 'why.3', 'why.4'] as const).map((k) => (
            <li key={k} className="flex gap-2 text-[0.86rem]"><BadgeCheck size={16} className="mt-0.5 shrink-0 text-teal" />{t(k)}</li>
          ))}
        </ul>
        <p className="text-[0.78rem] text-muted">{t('why.not')}</p>
      </div>
    </Card>
  );
}

const HOW = [
  { icon: Search, n: 1, tone: 'bg-weather-soft text-weather' },
  { icon: Gauge, n: 2, tone: 'bg-crit-soft text-crit' },
  { icon: ShieldCheck, n: 3, tone: 'bg-saffron-soft text-saffron' },
  { icon: Landmark, n: 4, tone: 'bg-ok-soft text-ok' },
] as const;

/** The coordination story in four steps: find, prioritise, coordinate, follow up. */
function HowItWorks() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="how-title">
      <h2 id="how-title" className="mb-3 text-lg text-ink">{t('ov.how')}</h2>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {HOW.map(({ icon: Icon, n, tone }, i) => (
          <motion.li
            key={n}
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ delay: i * 0.08 }}
            className="relative flex gap-3 rounded-2xl border border-line bg-card/90 p-4 shadow-[0_1px_2px_rgb(16_32_38/0.04)]"
          >
            <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', tone)}><Icon size={21} /></span>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="num text-[0.72rem] font-bold text-muted">0{n}</span>
                <span className="font-display text-[1.02rem] font-semibold text-ink">{t(`how.${n}.t`)}</span>
              </div>
              <p className="mt-0.5 text-[0.84rem] leading-snug text-muted">{t(`how.${n}.d`)}</p>
            </div>
            {i < HOW.length - 1 && <ArrowRight size={16} className="absolute top-1/2 -right-3 z-10 hidden -translate-y-1/2 rounded-full bg-canvas text-line-strong xl:block" aria-hidden />}
          </motion.li>
        ))}
      </ol>
    </section>
  );
}

function Kpi({ icon: Icon, label, value, suffix, tone, digits, evidence }: { icon: typeof Sun; label: string; value: number | null; suffix?: string; tone: string; digits?: number; evidence?: Exclude<Evidence, 'live'> }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-line bg-card p-3.5 transition-shadow hover:shadow-md">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className={cx('inline-grid h-8 w-8 place-items-center rounded-xl', tone)}>
          <Icon size={17} />
        </div>
        {evidence && <EvidenceTag kind={evidence} />}
      </div>
      <div className="text-2xl font-semibold text-ink">
        {value === null ? '—' : <CountUp value={value} digits={digits} />}
        {suffix && value !== null && <span className="ml-1 text-[0.8rem] font-medium text-muted">{suffix}</span>}
      </div>
      <div className="text-[0.76rem] font-medium text-muted">{label}</div>
    </div>
  );
}

export function Overview() {
  const { cases, districts, stats, role, run, go, requestRole } = useApp();
  const guide = useGuide();
  const { t, tx, num, lang, time } = useI18n();

  const avoided = cases.filter((c) => c.assignedChannel === 'doorstep' || c.assignedChannel === 'face').length;
  const live = districts.filter((d) => d.source === 'open-meteo').length;
  const newest = districts.map((d) => d.updatedAt).sort().at(-1);

  const funnel = useMemo(
    () => [
      { name: t('funnel.total'), v: cases.length },
      { name: t('stage.triage'), v: cases.filter((c) => c.assignedChannel !== 'pending').length },
      { name: t('kpi.queued'), v: cases.filter((c) => c.assignedChannel === 'doorstep' || c.assignedChannel === 'face').length },
      { name: t('stage.verified'), v: cases.filter((c) => c.status === 'verified').length },
      { name: t('stage.accepted'), v: cases.filter((c) => c.certificate === 'accepted').length },
    ],
    [cases, t],
  );
  const districtRisk = useMemo(
    () =>
      districts
        .map((d) => {
          const mine = cases.filter((c) => c.district === d.id && c.status !== 'verified');
          const h = headline(d);
          return {
            name: tx(`district.${d.id}`),
            avg: mine.length ? Math.round(mine.reduce((s, c) => s + c.score.total, 0) / mine.length) : 0,
            hazard: d.risk.hazard,
            reading: h.value,
            open: mine.length,
          };
        })
        .sort((a, b) => b.avg - a.avg),
    [districts, cases, tx],
  );

  const refreshWeather = () => {
    if (role !== 'coordinator') return requestRole('coordinator');
    run(() => api<{ results: { ok: boolean }[] }>('/api/districts/refresh', { method: 'POST' }), t('q.weatherDone', { n: districts.length }));
  };

  return (
    <div className="space-y-6 p-4 lg:p-6">
      {/* hero */}
      <section className="grid items-center gap-6 xl:grid-cols-[1.05fr_1fr]">
        <div className="space-y-4" data-saathi="hero">
          <div className="inline-flex items-center gap-2 rounded-full border border-saffron/30 bg-saffron-soft px-3 py-1 text-[0.76rem] font-bold text-saffron">
            <ThermometerSnowflake size={14} /> {t('ov.kicker')}
          </div>
          <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-gradient-to-br from-ink via-teal-deep to-teal bg-clip-text text-[1.75rem] leading-[1.12] text-transparent [overflow-wrap:anywhere] sm:text-[2.7rem] sm:leading-[1.08]">
            {t('ov.title')}
          </motion.h1>
          <p className="max-w-xl text-[1rem] text-muted">{t('ov.lead')}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" variant="saffron" onClick={guide.startTour}>
              <Plane size={19} /> {t('ov.demo')}
            </Button>
            <Button size="lg" variant="outline" onClick={() => go('planner')}>
              <Scale size={17} /> {t('ov.openPlanner')}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[0.76rem]">
            <span className="inline-flex items-center gap-1 font-semibold text-muted"><Handshake size={14} /> {t('ov.with')}:</span>
            {([['with.ippb', Truck], ['with.jp', ScanFace], ['with.elder', Phone]] as const).map(([k, Icon]) => (
              <span key={k} className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-2.5 py-1 font-medium text-ink">
                <Icon size={13} className="text-teal" /> {t(k)}
              </span>
            ))}
          </div>
        </div>
        <div data-saathi="slider">
          <BeforeAfter />
          <div className="mt-1.5 text-center text-[0.74rem] text-muted">{t('ov.drag')}</div>
        </div>
      </section>

      <WhyNeeded />

      <HowItWorks />

      {/* pulse */}
      <Card className="p-4 sm:p-5">
        <SectionTitle
          aside={
            <div className="flex flex-wrap items-center gap-2">
              <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.72rem] font-bold', live ? 'bg-ok-soft text-ok' : 'bg-ink/5 text-muted')}>
                <span className={cx('h-2 w-2 rounded-full', live ? 'bg-ok' : 'bg-muted')} />
                {live ? t('ov.pulse.live') : t('ov.pulse.seed')}
                {newest && live > 0 && <span className="num font-medium">· {time(newest)}</span>}
              </span>
              <Button size="sm" variant="outline" onClick={refreshWeather}>
                <RefreshCw size={14} /> {t('ov.liveWeather')}
              </Button>
            </div>
          }
        >
          {t('ov.pulse')}
        </SectionTitle>
        <div data-saathi="dashboard" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <Kpi icon={Inbox} tone="bg-teal-soft text-teal" label={t('kpi.requests')} value={stats?.requests ?? 0} />
          <Kpi icon={Users} tone="bg-saffron-soft text-saffron" label={t('kpi.waiting')} value={stats?.waiting ?? 0} />
          <Kpi icon={UserRoundCheck} tone="bg-weather-soft text-weather" label={t('kpi.agents')} value={Object.values(DEMO_ROSTER).reduce((a, b) => a + b, 0)} evidence="demo" />
          <Kpi icon={CalendarCheck} tone="bg-teal-soft text-teal" label={t('kpi.appointments')} value={stats?.appointments ?? 0} />
          <Kpi icon={Hourglass} tone="bg-crit-soft text-crit" label={t('kpi.overdue', { h: ESCALATE_AFTER_H })} value={stats?.overdue ?? 0} evidence="unresolved" />
          <Kpi icon={FileCheck2} tone="bg-saffron-soft text-saffron" label={t('kpi.generated')} value={stats?.certificatesSubmitted ?? 0} evidence="pending" />
          <Kpi icon={BadgeCheck} tone="bg-ok-soft text-ok" label={t('kpi.accepted')} value={stats?.certificatesAccepted ?? 0} evidence="confirmed" />
          <Kpi icon={Landmark} tone="bg-ok-soft text-ok" label={t('kpi.restored')} value={stats?.pensionsRestored ?? 0} evidence="confirmed" />
          <Kpi icon={CircleX} tone="bg-crit-soft text-crit" label={t('kpi.failedVisits')} value={stats?.missedVisits ?? 0} />
          <Kpi icon={Timer} tone="bg-ink/5 text-muted" label={t('kpi.hours')} value={avoided * QUEUE_HOURS} digits={1} suffix="h" evidence="estimate" />
        </div>
        <p className="mt-2 text-[0.74rem] text-muted">{t('ov.fictional')}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {districts.map((d) => {
            const h = headline(d);
            const Icon = HAZ_ICON[h.hazard];
            return (
              <div key={d.id} className="rounded-xl border border-line bg-canvas p-2.5">
                <div className="truncate text-[0.8rem] font-semibold">{tx(`district.${d.id}`)}</div>
                <div className="flex items-center justify-between gap-1">
                  <span className="num text-[1.05rem] font-semibold">{h.value}</span>
                  <span className={cx('grid h-6 w-6 place-items-center rounded-lg', HAZ_CLS[h.hazard])} title={tx(`hazard.${h.hazard}`)}>
                    <Icon size={14} />
                  </span>
                </div>
                <div className="text-[0.68rem] text-muted">{tx(`hazard.${h.hazard}`)}</div>
              </div>
            );
          })}
        </div>
      </Card>

      <OutcomeMetrics />

      {/* analytics */}
      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="p-4">
          <SectionTitle>{t('ov.funnel')}</SectionTitle>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={funnel} layout="vertical" margin={{ left: 4, right: 28, top: 4, bottom: 4 }}>
                <CartesianGrid horizontal={false} stroke="#E7E0D5" strokeDasharray="2 4" />
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={112} tick={{ fontSize: 12, fill: '#4B5B63' }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'rgba(15,94,89,.06)' }} formatter={(v) => [num(Number(v)), '']} separator="" />
                <Bar dataKey="v" fill="#0D5C55" radius={[0, 4, 4, 0]} barSize={22} label={{ position: 'right', fontSize: 12, fill: '#102026' }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <SectionTitle>{t('ov.districtRisk')}</SectionTitle>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={districtRisk} margin={{ left: -18, right: 4, top: 8, bottom: 4 }}>
                <CartesianGrid vertical={false} stroke="#E7E0D5" strokeDasharray="2 4" />
                <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: '#4B5B63' }} interval={0} angle={-25} textAnchor="end" height={48} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#4B5B63' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(15,94,89,.06)' }}
                  content={({ active, payload }) => {
                    const p = active && payload?.[0]?.payload as (typeof districtRisk)[number] | undefined;
                    if (!p) return null;
                    return (
                      <div className="rounded-xl border border-line bg-card px-3 py-2 text-[0.8rem] shadow-lg">
                        <div className="font-bold">{p.name}</div>
                        <div>{t('ov.avgScore')}: <span className="num font-semibold">{p.avg}</span></div>
                        <div>{tx(`hazard.${p.hazard}`)}: <span className="num font-semibold">{p.reading}</span></div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="avg" radius={[4, 4, 0, 0]} barSize={24}>
                  {districtRisk.map((d) => (
                    <Cell key={d.name} fill={d.avg >= 65 ? '#B42318' : d.avg >= 40 ? '#B54708' : '#15803D'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-3 text-[0.72rem] text-muted">
            {(['critical', 'high', 'routine'] as const).map((b) => (
              <span key={b} className="inline-flex items-center gap-1">
                <span className={cx('h-2.5 w-2.5 rounded-sm', b === 'critical' ? 'bg-crit' : b === 'high' ? 'bg-high' : 'bg-ok')} />
                {tx(`band.${b}`)}
              </span>
            ))}
            <span>· {t('ov.avgScore')}</span>
          </div>
        </Card>

        <Card className="flex flex-col p-4">
          <SectionTitle aside={<EvidenceTag kind="estimate" />}>{t('ov.saved')}</SectionTitle>
          <div className="grid flex-1 gap-3">
            {[
              { icon: Timer, v: avoided * QUEUE_HOURS, d: 1, label: t('ov.saved.hours'), cls: 'text-teal' },
              { icon: Route, v: avoided * TRIP_KM, d: 0, label: t('ov.saved.km'), cls: 'text-weather' },
              { icon: IndianRupee, v: avoided * FARE_RS, d: 0, label: t('ov.saved.money'), cls: 'text-saffron', pre: '₹' },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-3 rounded-2xl bg-canvas p-3">
                <s.icon size={22} className={s.cls} />
                <div>
                  <div className="text-2xl font-semibold">
                    {s.pre}
                    <CountUp value={s.v} digits={s.d} />
                  </div>
                  <div className="text-[0.78rem] text-muted">{s.label}</div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[0.72rem] text-muted">{t('ov.saved.note')}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => (role === 'coordinator' ? downloadFile(`pramansetu-report-${lang}.csv`, casesCsv(cases, tx, lang, stats ? { ...stats, capacityGap: capacityGap(cases).gap } : undefined), 'text/csv;charset=utf-8') : requestRole('coordinator'))}>
            <Download size={15} /> {t('ov.export')}
          </Button>
        </Card>
      </section>
    </div>
  );
}
