import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, ChevronDown, Clock3, HeartHandshake, Inbox, Scale, ScanFace, Siren, Truck, UserPlus, Users } from 'lucide-react';
import { api, type Plan, type PlanDecision, type PlanPerson } from '../api';
import { useI18n, type TKey } from '../i18n';
import { useApp } from '../state';
import { DISTRICT_IDS } from '../data/callers';
import { FactorBars } from '../components/bits';
import { Card, CountUp, Segmented, cx, inputCls } from '../components/ui';
import { partLabel } from '../utils/text';

const DEC_CLS: Record<PlanDecision, string> = {
  allocated: 'bg-teal text-white',
  escalated: 'bg-crit text-white',
  waiting: 'bg-saffron-soft text-saffron',
  alternative: 'bg-ok-soft text-ok',
};
const BAR: { k: 'allocated' | 'escalated' | 'waiting' | 'face' | 'midday' | 'volunteer'; cls: string }[] = [
  { k: 'allocated', cls: 'bg-teal' },
  { k: 'escalated', cls: 'bg-crit' },
  { k: 'waiting', cls: 'bg-saffron' },
  { k: 'face', cls: 'bg-ok' },
  { k: 'midday', cls: 'bg-ok/60' },
  { k: 'volunteer', cls: 'bg-weather' },
];

type Filter = 'all' | PlanDecision;
const PAGE = 25;

export function Planner() {
  const { t, tx, time } = useI18n();
  const { run } = useApp();
  const [district, setDistrict] = useState('lucknow');
  const [agents, setAgents] = useState(5);
  const [perAgent, setPerAgent] = useState(6);
  const [requests, setRequests] = useState(200);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      run(() => api<Plan>('/api/planner', { method: 'POST', json: { district, agents, perAgent, requests } })).then((p) => p && setPlan(p));
    }, 250);
    return () => clearTimeout(id);
  }, [district, agents, perAgent, requests, run]);
  useEffect(() => setShown(PAGE), [filter, plan]);

  const rows = useMemo(() => (plan ? plan.people.filter((p) => filter === 'all' || p.decision === filter) : []), [plan, filter]);
  const s = plan?.summary;
  const barCounts = s ? { allocated: s.allocated, escalated: s.escalated, waiting: s.waiting, ...s.alternatives } : null;

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="flex items-center gap-2 text-3xl"><Scale size={26} className="text-teal" /> {t('pl.title')}</h1>
          <p className="mt-1 text-muted">{t('pl.lead')}</p>
        </div>
        <span className="rounded-full bg-weather-soft px-3 py-1 text-[0.72rem] font-bold uppercase tracking-wide text-weather">{t('label.simulated')}</span>
      </div>

      {/* controls */}
      <Card data-saathi="planner" className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-[0.85rem] font-semibold">
          <span>{t('r.district')}</span>
          <select className={inputCls} value={district} onChange={(e) => setDistrict(e.target.value)}>
            {DISTRICT_IDS.map((d) => <option key={d} value={d}>{tx(`district.${d}`)}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-[0.85rem] font-semibold">
          <span>{t('pl.requests')}</span>
          <select className={inputCls} value={requests} onChange={(e) => setRequests(Number(e.target.value))}>
            {[100, 200, 300].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-[0.85rem] font-semibold">
          <span className="flex justify-between">{t('pl.agents')} <span className="num text-teal">{agents}</span></span>
          <input type="range" min={1} max={12} value={agents} onChange={(e) => setAgents(Number(e.target.value))} className="w-full accent-[var(--color-teal)]" />
        </label>
        <label className="space-y-1 text-[0.85rem] font-semibold">
          <span className="flex justify-between">{t('pl.perAgent')} <span className="num text-teal">{perAgent}</span></span>
          <input type="range" min={3} max={8} value={perAgent} onChange={(e) => setPerAgent(Number(e.target.value))} className="w-full accent-[var(--color-teal)]" />
        </label>
        <p className="text-[0.76rem] text-muted sm:col-span-2 lg:col-span-4">
          {t('pl.fictional')}{' '}
          {plan?.weather && (
            <span className="font-semibold text-ink">
              {t('pl.weather', { district: tx(`district.${plan.district}`), min: plan.weather.minTempC.toFixed(1), hazard: tx(`hazard.${plan.weather.hazard}`) })}
              {' · '}
              {plan.weather.source === 'open-meteo' && plan.weather.updatedAt ? t('pl.weatherLive', { time: time(plan.weather.updatedAt) }) : t('pl.weatherSeed')}
            </span>
          )}
        </p>
      </Card>

      {s && barCounts && (
        <>
          {/* the 200, split by what happens to each */}
          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg">{t('pl.split', { n: s.requests, cap: s.capacity })}</h2>
              {s.cutoff !== null && <span className="text-[0.8rem] text-muted">{t('pl.cutoff', { n: s.cutoff })}</span>}
            </div>
            <div className="flex h-5 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={BAR.map((b) => `${t(`pl.bar.${b.k}`)} ${barCounts[b.k]}`).join(', ')}>
              {BAR.filter((b) => barCounts[b.k] > 0).map((b) => (
                <div key={b.k} className={cx('h-full first:rounded-l-full last:rounded-r-full', b.cls)} style={{ width: `${(barCounts[b.k] / s.requests) * 100}%` }} title={`${t(`pl.bar.${b.k}`)}: ${barCounts[b.k]}`} />
              ))}
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem]">
              {BAR.map((b) => (
                <li key={b.k} className="flex items-center gap-1.5">
                  <span className={cx('h-2.5 w-2.5 rounded-sm', b.cls)} /> {t(`pl.bar.${b.k}`)} <span className="num font-semibold">{barCounts[b.k]}</span>
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <Tile icon={Inbox} tone="bg-teal-soft text-teal" v={s.requests} label={t('pl.t.requests')} />
              <Tile icon={Truck} tone="bg-saffron-soft text-saffron" v={s.needDoorstep} label={t('pl.t.need')} sub={t('pl.t.needSub', { n: s.capacity })} />
              <Tile icon={CalendarClock} tone="bg-teal-soft text-teal" v={s.allocated} label={t('pl.t.allocated')} sub={t('pl.t.allocatedSub', { a: plan.agents, p: plan.perAgent })} />
              <Tile icon={ScanFace} tone="bg-ok-soft text-ok" v={s.alternatives.face + s.alternatives.midday + s.alternatives.volunteer} label={t('pl.t.alt')} sub={t('pl.t.altSub')} />
              <Tile icon={Clock3} tone="bg-saffron-soft text-saffron" v={s.waiting} label={t('pl.t.waiting')} sub={t('pl.t.waitingSub')} />
              <Tile icon={Siren} tone="bg-crit-soft text-crit" v={s.escalated} label={t('pl.t.escalated')} sub={t('pl.t.escalatedSub')} />
              <Tile icon={UserPlus} tone="bg-crit-soft text-crit" v={s.extraAgents} label={t('pl.t.extra')} sub={t('pl.t.extraSub', { p: plan.perAgent })} />
              <Tile icon={Users} tone="bg-weather-soft text-weather" v={plan.rounds.length} label={t('pl.t.rounds')} sub={t('pl.t.roundsSub')} />
            </div>
          </Card>

          {/* how it decides */}
          <Card className="p-4">
            <h2 className="mb-2 text-base">{t('pl.how')}</h2>
            <ol className="grid gap-2 text-[0.84rem] sm:grid-cols-2 lg:grid-cols-4">
              {([1, 2, 3, 4, 5, 6, 7] as const).map((n) => (
                <li key={n} className="flex gap-2 rounded-xl bg-canvas p-2.5">
                  <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal text-[0.75rem] font-bold text-white">{n}</span>
                  <span>{t(`pl.step${n}` as TKey)}</span>
                </li>
              ))}
            </ol>
          </Card>

          {/* rounds */}
          <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {plan.rounds.map((r) => (
              <div key={r.agent} className="rounded-2xl border border-line bg-card p-3">
                <div className="flex items-center gap-1.5 text-[0.85rem] font-bold"><Truck size={15} className="text-teal" /> {t('pl.agent', { n: r.agent })}</div>
                <div className="text-[0.78rem] text-muted">{t('pl.wards', { w: r.wards.join(', ') })}</div>
                <div className="num mt-1 text-[0.82rem] font-semibold">{t('pl.roundVisits', { n: r.visits })}</div>
              </div>
            ))}
          </div>

          {/* every person, every reason */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
              <Segmented
                size="sm"
                value={filter}
                onChange={setFilter}
                options={(['all', 'allocated', 'escalated', 'waiting', 'alternative'] as Filter[]).map((f) => ({
                  value: f,
                  label: `${t(`pl.f.${f}`)} ${f === 'all' ? plan.people.length : plan.people.filter((p) => p.decision === f).length}`,
                }))}
              />
              <span className="text-[0.76rem] text-muted">{t('pl.tapRow')}</span>
            </div>
            <ul className="divide-y divide-line">
              {rows.slice(0, shown).map((p) => (
                <Row key={p.id} p={p} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)} />
              ))}
            </ul>
            {rows.length > shown && (
              <button onClick={() => setShown(shown + PAGE)} className="w-full border-t border-line p-3 text-[0.86rem] font-semibold text-teal hover:bg-teal-soft/40">
                {t('pl.more', { n: rows.length - shown })}
              </button>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function Tile({ icon: Icon, tone, v, label, sub }: { icon: typeof Inbox; tone: string; v: number; label: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas p-3">
      <div className="flex items-center gap-2">
        <span className={cx('grid h-7 w-7 place-items-center rounded-lg', tone)}><Icon size={15} /></span>
        <CountUp value={v} className="text-xl font-semibold" />
      </div>
      <div className="mt-1 text-[0.8rem] font-semibold leading-tight">{label}</div>
      {sub && <div className="text-[0.7rem] text-muted">{sub}</div>}
    </div>
  );
}

function Row({ p, open, onToggle }: { p: PlanPerson; open: boolean; onToggle: () => void }) {
  const { t, tx } = useI18n();
  const detail =
    p.decision === 'allocated'
      ? t('pl.det.allocated', { a: p.agent ?? '', slot: p.slot ?? '' })
      : p.decision === 'waiting'
        ? t('pl.det.waiting', { n: p.position ?? '', d: p.etaDays ?? '' })
        : p.decision === 'escalated'
          ? t(`pl.esc.${p.escalation ?? 'waited'}`, { n: p.escalation === 'deadline' ? p.deadlineDays ?? '' : p.escalation === 'stopped_long' ? p.stoppedDays : p.waited })
          : t(`pl.need.${p.need}`);
  return (
    <li>
      <button onClick={onToggle} aria-expanded={open} className="grid w-full grid-cols-[2.2rem_1fr_auto] items-center gap-3 px-3 py-2.5 text-left hover:bg-canvas sm:grid-cols-[2.2rem_1.3fr_1fr_auto]">
        <span className="num text-[0.8rem] font-semibold text-muted">#{p.rank}</span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-1.5 text-[0.88rem] font-semibold">
            <span className="num">{p.id}</span>
            <span className="text-muted">· {t('pl.age', { n: p.age })} · {t('pl.ward', { n: p.ward })}</span>
          </span>
          <span className="mt-0.5 flex flex-wrap gap-1">
            <Chip>{tx(`mob.${p.mobility}`)}</Chip>
            <Chip>{tx(`phone.${p.phoneType}`)}</Chip>
            {(p.biometricStatus === 'failed' || p.biometricStatus === 'face_failed') && <Chip warn>{tx(`bio.${p.biometricStatus}`)}</Chip>}
            {p.livingAlone && <Chip>{t('part.alone')}</Chip>}
            {p.failedVisits > 0 && <Chip warn>{t('part.failed_visits', { v: p.failedVisits })}</Chip>}
            <Chip warn={p.pensionStatus === 'stopped'}>{tx(`ps.${p.pensionStatus}`)}</Chip>
          </span>
        </span>
        <span className="hidden sm:block"><FactorBars score={p.score} compact /></span>
        <span className="flex items-center gap-2">
          <span className="text-right">
            <span className={cx('inline-block rounded-full px-2 py-0.5 text-[0.7rem] font-bold', DEC_CLS[p.decision])}>{t(`pl.d.${p.decision}`)}</span>
            <span className="block max-w-[11rem] text-[0.7rem] leading-tight text-muted">{detail}</span>
          </span>
          <span className="num w-8 text-right text-lg font-semibold">{p.score.total}</span>
          <ChevronDown size={16} className={cx('text-muted transition', open && 'rotate-180')} />
        </span>
      </button>
      {open && (
        <div className="space-y-2 bg-canvas px-3 pb-3 pl-14 text-[0.84rem]">
          <div className="sm:hidden"><FactorBars score={p.score} compact /></div>
          <ul className="grid gap-1 sm:grid-cols-2">
            {[...p.score.parts].sort((a, b) => b.pts - a.pts).map((x) => (
              <li key={x.key} className="flex justify-between gap-2">
                <span><span className="mr-1 rounded bg-ink/5 px-1 text-[0.64rem] font-bold uppercase text-muted">{t(`fac.${x.f ?? 'need'}`)}</span>{partLabel(tx, x)}</span>
                <span className="num font-semibold text-muted">+{x.pts}</span>
              </li>
            ))}
          </ul>
          <p className="flex items-start gap-1.5 font-medium">
            {p.decision === 'escalated' ? <AlertTriangle size={15} className="mt-0.5 shrink-0 text-crit" /> : <HeartHandshake size={15} className="mt-0.5 shrink-0 text-teal" />}
            {t(`pl.next.${p.decision}`, { need: t(`pl.need.${p.need}`) })}
          </p>
        </div>
      )}
    </li>
  );
}

function Chip({ children, warn }: { children: React.ReactNode; warn?: boolean }) {
  return <span className={cx('rounded-md px-1.5 py-0.5 text-[0.68rem] font-medium', warn ? 'bg-crit-soft text-crit' : 'bg-ink/5 text-muted')}>{children}</span>;
}
