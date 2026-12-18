import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Cloud, Home, ListOrdered, Menu, Phone, Route, ThermometerSnowflake, UserPlus, X } from 'lucide-react';
import { api, ApiError, ROLE_LABEL, setApiRole, type Case, type District, type Role, type Stats } from './api';
import { Button, cx, Segmented, Toast } from './components/ui';
import QueueView from './views/QueueView';
import IvrView from './views/IvrView';
import RoutesView from './views/RoutesView';
import HomeVerifyView from './views/HomeVerifyView';
import AwsView from './views/AwsView';
import CaseDrawer from './components/CaseDrawer';
import RegisterModal from './components/RegisterModal';

export type View = 'queue' | 'ivr' | 'routes' | 'home' | 'aws';
export interface Data {
  cases: Case[];
  districts: District[];
  stats: Stats;
}
export type Notify = (kind: 'ok' | 'err', text: string) => void;

const NAV: { id: View; label: string; sub: string; icon: typeof ListOrdered }[] = [
  { id: 'queue', label: 'Rescue Queue', sub: 'Who needs help first', icon: ListOrdered },
  { id: 'ivr', label: 'Praman Saathi', sub: 'Keypad phone line', icon: Phone },
  { id: 'routes', label: 'Doorstep Routes', sub: 'Afternoon rounds', icon: Route },
  { id: 'home', label: 'Home-Verify', sub: 'For families', icon: Home },
  { id: 'aws', label: 'Runs on AWS', sub: 'Architecture & live status', icon: Cloud },
];

export default function App() {
  const [role, setRole] = useState<Role>('coordinator');
  const [view, setView] = useState<View>('queue');
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify: Notify = useCallback((kind, text) => {
    setToast({ kind, text });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const reload = useCallback(async () => {
    try {
      setData(await api<Data>('/api/cases'));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Cannot reach the PramanSetu API. Is the backend running?');
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const changeRole = (r: Role) => {
    setRole(r);
    setApiRole(r);
  };

  const go = (v: View) => {
    setView(v);
    setNavOpen(false);
  };

  const onIvrCase = (id: string) => {
    setHighlightId(id);
    window.setTimeout(() => setHighlightId(null), 6000);
  };

  const selected = data?.cases.find((c) => c.id === selectedId) ?? null;
  const current = NAV.find((n) => n.id === view)!;
  const coldest = data?.districts.slice().sort((a, b) => a.minTempC - b.minTempC)[0];

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" className="size-8" />
          <div>
            <div className="font-display text-[17px] font-semibold leading-tight">PramanSetu</div>
            <div className="text-[11.5px] text-muted leading-tight">Winter life-certificate rescue</div>
          </div>
        </div>
      </div>
      <ul className="flex-1 space-y-0.5 px-3">
        {NAV.map((n) => {
          const active = n.id === view;
          return (
            <li key={n.id}>
              <button
                onClick={() => go(n.id)}
                className={cx('relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors', active ? 'text-civic' : 'text-muted hover:bg-slate-50 hover:text-ink')}
              >
                {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg bg-civic-soft" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                <n.icon className="relative size-[18px] shrink-0" />
                <span className="relative">
                  <span className="block text-[13.5px] font-semibold">{n.label}</span>
                  <span className="block text-[11.5px] opacity-80">{n.sub}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {coldest && (
        <div className="m-3 rounded-lg border border-line p-3">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-muted">
            <ThermometerSnowflake className="size-4 text-civic" /> Coldest tonight
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="num text-[22px] font-semibold text-ink">{coldest.minTempC.toFixed(1)}°C</span>
            <span className="text-[12.5px] text-muted">{coldest.name}</span>
          </div>
          <div className="text-[11px] text-muted">{coldest.source === 'open-meteo' ? 'Live forecast · Open-Meteo' : 'Demo value · refresh for live data'}</div>
        </div>
      )}
    </nav>
  );

  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 border-r border-line bg-white lg:block">{sidebar}</aside>

      <AnimatePresence>
        {navOpen && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-ink/30 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setNavOpen(false)} />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-64 bg-white lg:hidden"
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ type: 'spring', stiffness: 420, damping: 40 }}
            >
              <button className="absolute right-3 top-4 p-1 text-muted" onClick={() => setNavOpen(false)} aria-label="Close menu">
                <X className="size-5" />
              </button>
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-white px-4 lg:px-6">
          <button className="p-1 text-muted lg:hidden" onClick={() => setNavOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 flex-1 truncate text-[13.5px] text-muted">
            <span className="hidden sm:inline">UP &amp; Bihar pilot · </span>
            <span className="font-semibold text-ink">{current.label}</span>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <span className="text-[12px] text-muted">Viewing as</span>
            <Segmented
              size="sm"
              value={role}
              onChange={changeRole}
              options={(['coordinator', 'volunteer', 'agent'] as Role[]).map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
            />
          </div>
          <select className="md:hidden h-8 rounded-lg border border-line bg-white px-2 text-[13px]" value={role} onChange={(e) => changeRole(e.target.value as Role)} aria-label="Role">
            {(['coordinator', 'volunteer', 'agent'] as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
          {role !== 'agent' && (
            <Button onClick={() => setRegisterOpen(true)} className="hidden sm:inline-flex">
              <UserPlus className="size-4" /> Refer a senior
            </Button>
          )}
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {loadError && (
            <div className="m-6 rounded-lg border border-red-200 bg-crit-soft p-4 text-[13.5px] text-crit">
              {loadError}
              <Button variant="secondary" className="ml-3 h-8" onClick={reload}>
                Try again
              </Button>
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.div key={view} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.2, ease: 'easeOut' }}>
              {view === 'queue' && <QueueView data={data} role={role} onOpen={setSelectedId} highlightId={highlightId} reload={reload} notify={notify} />}
              {view === 'ivr' && <IvrView reload={reload} notify={notify} onCaseCreated={onIvrCase} goQueue={() => go('queue')} />}
              {view === 'routes' && <RoutesView role={role} reload={reload} notify={notify} onOpen={setSelectedId} dataVersion={data} />}
              {view === 'home' && <HomeVerifyView role={role} notify={notify} reload={reload} />}
              {view === 'aws' && <AwsView />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <CaseDrawer c={selected} role={role} onClose={() => setSelectedId(null)} reload={reload} notify={notify} />
      <RegisterModal open={registerOpen} role={role} onClose={() => setRegisterOpen(false)} reload={reload} notify={notify} onCreated={onIvrCase} />
      <Toast toast={toast} />
    </div>
  );
}
