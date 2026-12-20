import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, CloudSun, HeartHandshake, PhoneCall, Radio, RefreshCw, RotateCcw, Search, Snowflake, Sun, TriangleAlert } from 'lucide-react';
import { api } from '../api';
import { useI18n, type TKey } from '../i18n';
import { useApp } from '../state';
import { simulatedScore } from '../utils/risk';
import { partLabel } from '../utils/text';
import { DISTRICT_IDS } from '../data/callers';
import { ScoreStack } from '../components/bits';
import { CertChip } from '../components/CaseDrawer';
import { BandPill, Button, Card, ChannelText, Segmented, StatusChip, cx, inputCls } from '../components/ui';

type Tab = 'all' | 'critical' | 'triage' | 'doorstep' | 'verified';

const PRESETS: { v: number | null; label: TKey; icon: typeof Sun; cls: string }[] = [
  { v: null, label: 'q.whatif.liveShort', icon: Radio, cls: 'text-ok' },
  { v: 2, label: 'q.whatif.cold', icon: Snowflake, cls: 'text-weather' },
  { v: 22, label: 'q.whatif.normal', icon: CloudSun, cls: 'text-ok' },
  { v: 44, label: 'q.whatif.heat', icon: Sun, cls: 'text-high' },
];

function WhatIf() {
  const { whatIf, setWhatIf } = useApp();
  const { t } = useI18n();
  const v = whatIf ?? 22;
  const tone = v < 10 ? 'text-weather' : v > 38 ? 'text-high' : 'text-ok';
  return (
    <Card data-saathi="whatif" className={cx('p-4 transition', whatIf !== null && 'ring-2 ring-saffron/50')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CloudSun size={19} className="text-saffron" />
          <h3 className="text-base">{t('q.whatif')}</h3>
          <span className={cx('num text-xl font-semibold', tone)}>{whatIf === null ? '—' : `${v}°C`}</span>
        </div>
        {whatIf !== null && (
          <Button size="sm" variant="outline" onClick={() => setWhatIf(null)}>
            <RotateCcw size={14} /> {t('q.whatif.live')}
          </Button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t('q.whatif')}>
        {PRESETS.map((p) => {
          const on = whatIf === p.v;
          return (
            <button
              key={String(p.v)}
              onClick={() => setWhatIf(p.v)}
              aria-pressed={on}
              className={cx('inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[0.78rem] font-semibold transition', on ? 'border-ink bg-ink text-white' : 'border-line bg-card text-ink hover:border-line-strong')}
            >
              <p.icon size={13} className={on ? '' : p.cls} />
              {p.v === null ? t('q.whatif.liveShort') : <><span className="num">{p.v}°C</span> {t(p.label)}</>}
            </button>
          );
        })}
      </div>
      <input
        type="range"
        min={2}
        max={44}
        value={v}
        onChange={(e) => setWhatIf(Number(e.target.value))}
        aria-label={t('q.whatif')}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full accent-saffron"
        style={{ background: 'linear-gradient(90deg,#1D4ED8 0%,#93C5FD 18%,#15803D 45%,#15803D 80%,#F59E0B 88%,#B54708 100%)' }}
      />
      <div className="mt-1 flex justify-between text-[0.72rem] font-semibold">
        <span className="flex items-center gap-1 text-weather"><Snowflake size={12} /> 2°C · {t('q.whatif.cold')}</span>
        <span className="text-ok">22°C · {t('q.whatif.normal')}</span>
        <span className="flex items-center gap-1 text-high">{t('q.whatif.heat')} · 44°C <Sun size={12} /></span>
      </div>
      {whatIf !== null && <p className="mt-2 text-[0.8rem] text-muted">{t('q.whatif.note', { t: whatIf })}</p>}
    </Card>
  );
}

/** Winter wellness referrals: needs a postman found at the door, handed to volunteers / ASHA / blanket drives. */
function WellnessReferrals() {
  const { cases, role, run, openCase, requestRole } = useApp();
  const { t, tx, time } = useI18n();
  const open = cases.filter((c) => c.wellness?.status === 'open');
  const resolved = cases.filter((c) => c.wellness?.status === 'resolved').length;
  return (
    <Card className="p-4" data-saathi="referrals">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base"><HeartHandshake size={18} className="text-saffron" /> {t('w.listTitle')}</h3>
        <span className="text-[0.76rem] text-muted">{t('w.counts', { open: open.length, done: resolved })}</span>
      </div>
      <p className="mb-3 text-[0.8rem] text-muted">{t('w.listLead')}</p>
      {open.length === 0 ? (
        <div className="rounded-xl bg-ok-soft px-3 py-2 text-[0.84rem] font-medium text-ok">{t('w.none')}</div>
      ) : (
        <div className="grid gap-2 md:grid-cols-2">
          {open.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-saffron/30 bg-saffron-soft/50 p-3">
              <button onClick={() => openCase(c.id)} className="min-w-0 flex-1 text-left">
                <div className="truncate font-semibold">{c.name} · <span className="num">{c.age}</span></div>
                <div className="text-[0.76rem] text-muted">{tx(`district.${c.district}`)} · <span className="num">{c.wardPin}</span> · {time(c.wellness!.at)}</div>
                <div className="mt-1 flex flex-wrap gap-1 text-[0.72rem] font-semibold">
                  {c.wellness!.warm === false && <span className="rounded-full bg-card px-2 py-0.5">{t('w.needWarm')}</span>}
                  {c.wellness!.meds === false && <span className="rounded-full bg-card px-2 py-0.5">{t('w.needMeds')}</span>}
                </div>
              </button>
              <Button size="sm" variant="ok" onClick={() => (role === 'agent' ? requestRole('volunteer') : run(() => api(`/api/cases/${c.id}`, { method: 'PATCH', json: { action: 'wellnessResolve' } }), t('w.resolved')))}>
                <CheckCircle2 size={15} /> {t('w.resolve')}
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function RescueQueue() {
  const { cases, whatIf, openCase, role, run, highlightId, setHighlightId, districts, requestRole } = useApp();
  const { t, tx } = useI18n();
  const [tab, setTab] = useState<Tab>('all');
  const [district, setDistrict] = useState('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!highlightId) return;
    const h = setTimeout(() => setHighlightId(null), 6000);
    return () => clearTimeout(h);
  }, [highlightId, setHighlightId]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return cases
      .map((c) => ({ c, s: simulatedScore(c, whatIf) }))
      .filter(({ c, s }) => {
        if (tab === 'all' && c.status === 'verified') return false;
        if (tab === 'critical' && (s.band !== 'critical' || c.status === 'verified')) return false;
        if (tab === 'triage' && c.assignedChannel !== 'pending') return false;
        if (tab === 'doorstep' && (c.assignedChannel !== 'doorstep' || c.status === 'verified')) return false;
        if (tab === 'verified' && c.status !== 'verified') return false;
        if (district !== 'all' && c.district !== district) return false;
        if (needle && !`${c.name} ${c.id} ${c.wardPin}`.toLowerCase().includes(needle)) return false;
        return true;
      })
      .sort((a, b) => b.s.total - a.s.total || a.c.createdAt.localeCompare(b.c.createdAt));
  }, [cases, whatIf, tab, district, q]);

  const asCoordinator = (fn: () => void) => (role === 'coordinator' ? fn() : requestRole('coordinator'));

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-3xl">{t('q.title')}</h1>
          <p className="mt-1 text-muted">{t('q.lead')}</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => asCoordinator(() => run(() => api('/api/districts/refresh', { method: 'POST' }), t('q.weatherDone', { n: districts.length })))}>
            <RefreshCw size={14} /> {t('ov.liveWeather')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => asCoordinator(() => run(() => api('/api/reset', { method: 'POST' }), t('q.resetDone')))}>
            <RotateCcw size={14} /> {t('q.reset')}
          </Button>
        </div>
      </div>

      <WhatIf />
      <WellnessReferrals />

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          size="sm"
          options={(['all', 'critical', 'triage', 'doorstep', 'verified'] as Tab[]).map((v) => ({ value: v, label: t(`q.tab.${v}`) }))}
        />
        <select className={`${inputCls} !w-auto !py-1.5 text-[0.84rem]`} value={district} onChange={(e) => setDistrict(e.target.value)}>
          <option value="all">{t('q.allDistricts')}</option>
          {DISTRICT_IDS.map((d) => (
            <option key={d} value={d}>{tx(`district.${d}`)}</option>
          ))}
        </select>
        <label className="relative min-w-[12rem] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className={`${inputCls} !py-1.5 pl-9 text-[0.84rem]`} placeholder={t('q.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[1.4fr_1.1fr_1.6fr_1fr] gap-4 border-b border-line bg-canvas px-4 py-2.5 text-[0.72rem] font-bold uppercase tracking-wide text-muted md:grid">
          <span>{t('q.col.senior')}</span>
          <span>{t('q.col.urgency')}</span>
          <span>{t('q.col.reasons')}</span>
          <span>{t('q.col.path')}</span>
        </div>
        {rows.length === 0 && <div className="p-8 text-center text-muted">{t('q.empty')}</div>}
        <motion.ul layout>
          <AnimatePresence initial={false}>
            {rows.map(({ c, s }, i) => (
              <motion.li
                key={c.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ layout: { type: 'spring', stiffness: 300, damping: 32 } }}
                className={cx('border-b border-line last:border-0', highlightId === c.id && 'bg-saffron-soft')}
              >
                <button onClick={() => openCase(c.id)} className="grid w-full gap-x-4 gap-y-2 px-4 py-3 text-left transition hover:bg-teal-soft/40 md:grid-cols-[1.4fr_1.1fr_1.6fr_1fr] md:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="num w-6 shrink-0 text-[0.8rem] text-muted">{i + 1}</span>
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{c.name}</div>
                      <div className="truncate text-[0.76rem] text-muted">
                        {t('common.age', { n: c.age })} · {tx(`district.${c.district}`)} · <span className="num">{c.id}</span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <BandPill band={s.band} score={s.total} pulse />
                    <ScoreStack score={s} height={7} />
                  </div>
                  <div className="text-[0.8rem] text-ink">
                    {[...s.parts].sort((a, b) => b.pts - a.pts).slice(0, 2).map((p) => (
                      <div key={p.key} className="truncate">• {partLabel(tx, p)}</div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[0.8rem]">
                    <StatusChip status={c.status} />
                    <CertChip c={c} />
                    <ChannelText channel={c.assignedChannel} />
                    {c.priorityRetry && <span className="rounded-full bg-crit-soft px-2 py-0.5 text-[0.7rem] font-bold text-crit">{t('q.retry')}</span>}
                    {c.escalated && <TriangleAlert size={14} className="text-crit" aria-label={t('q.escalated')} />}
                    {c.wantsVolunteerCallback && <PhoneCall size={14} className="text-teal" aria-label={t('q.callback')} />}
                  </div>
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
      </Card>
    </div>
  );
}
