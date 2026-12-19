import { lazy, Suspense, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity, CloudRain, Contrast, Home, Languages, LayoutDashboard, ListOrdered, Lock, MapPinned, Phone, Settings2, Snowflake, Sun, Type, UserPlus,
} from 'lucide-react';
import type { Role } from './api';
import { LANGS, useI18n, type Lang, type TKey } from './i18n';
import { useApp, type View } from './state';
import { Button, Skeleton, Toast, cx } from './components/ui';
import { LoginModal } from './components/LoginModal';
import { ReferModal } from './components/ReferModal';
import { CaseDrawer } from './components/CaseDrawer';
import { TrustPassModal } from './components/TrustPassModal';
import { GuidedDemo } from './components/GuidedDemo';
import { Overview } from './views/Overview';
import { RescueQueue } from './views/RescueQueue';
import { PramanSaathi } from './views/PramanSaathi';
import { HomeVerify } from './views/HomeVerify';
import { LiveStatus } from './views/LiveStatus';

// Leaflet is only loaded when the map is opened.
const DoorstepRoutes = lazy(() => import('./views/DoorstepRoutes'));

const NAV: { id: View; icon: typeof Home; label: TKey; sub: TKey }[] = [
  { id: 'overview', icon: LayoutDashboard, label: 'nav.overview', sub: 'nav.overview.sub' },
  { id: 'queue', icon: ListOrdered, label: 'nav.queue', sub: 'nav.queue.sub' },
  { id: 'saathi', icon: Phone, label: 'nav.saathi', sub: 'nav.saathi.sub' },
  { id: 'routes', icon: MapPinned, label: 'nav.routes', sub: 'nav.routes.sub' },
  { id: 'home', icon: Home, label: 'nav.home', sub: 'nav.home.sub' },
  { id: 'status', icon: Activity, label: 'nav.status', sub: 'nav.status.sub' },
];

const ROLES: Role[] = ['coordinator', 'volunteer', 'agent'];

function Logo() {
  const { t } = useI18n();
  return (
    <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-teal text-white shadow-md sm:h-10 sm:w-10">
        <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden>
          <path d="M5 21c4-7 18-7 22 0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M9 21v4M23 21v4M16 15v10" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="16" cy="8" r="3" fill="#F5B041" />
        </svg>
      </div>
      <div className="min-w-0 leading-tight">
        <div className="whitespace-nowrap font-display text-[1rem] font-semibold text-ink sm:text-[1.15rem]">PramanSetu</div>
        <div className="truncate text-[0.72rem] text-muted lg:whitespace-normal">{t('app.tagline')}</div>
      </div>
    </div>
  );
}

function WeatherTicker() {
  const { districts } = useApp();
  const { t, tx } = useI18n();
  const items = useMemo(() => {
    if (!districts.length) return [];
    const coldest = [...districts].sort((a, b) => a.minTempC - b.minTempC)[0];
    const hottest = [...districts].sort((a, b) => b.maxTempC - a.maxTempC)[0];
    const wettest = [...districts].sort((a, b) => b.rainMm - a.rainMm)[0];
    const out = [
      { icon: Snowflake, cls: 'text-weather', label: t('ticker.coldest'), d: coldest.id, v: `${coldest.minTempC.toFixed(1)}°C` },
      { icon: Sun, cls: 'text-high', label: t('ticker.hottest'), d: hottest.id, v: `${hottest.maxTempC.toFixed(1)}°C` },
    ];
    if (wettest.rainMm >= 5) out.push({ icon: CloudRain, cls: 'text-weather', label: t('ticker.wettest'), d: wettest.id, v: `${wettest.rainMm.toFixed(0)} mm` });
    return out;
  }, [districts, t]);
  if (!items.length) return <Skeleton className="h-6 w-64" />;
  return (
    <div className="flex items-center gap-5 whitespace-nowrap text-[0.8rem]">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <i.icon size={15} className={i.cls} />
          <span className="text-muted">{i.label}</span>
          <span className="font-semibold text-ink">{tx(`district.${i.d}`)}</span>
          <span className={cx('num font-semibold', i.cls)}>{i.v}</span>
        </span>
      ))}
    </div>
  );
}

function LangSelect() {
  const { lang, setLang, t } = useI18n();
  return (
    <label className="relative inline-flex items-center">
      <Languages size={16} className="pointer-events-none absolute left-2.5 text-teal" />
      <span className="sr-only">{t('header.language')}</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
        className="appearance-none rounded-xl border border-line-strong bg-card py-2 pl-8 pr-3 text-[0.86rem] font-semibold text-ink focus:border-teal focus:outline-none"
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.native}
          </option>
        ))}
      </select>
    </label>
  );
}

function AccessButtons() {
  const { largeText, setLargeText, contrast, setContrast } = useApp();
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-1">
      <button onClick={() => setLargeText(!largeText)} aria-pressed={largeText} title={t('header.textSize')} className={cx('rounded-xl border px-2.5 py-2 text-[0.82rem] font-bold', largeText ? 'border-teal bg-teal text-white' : 'border-line-strong bg-card text-ink')}>
        <Type size={15} className="inline" /> A+
      </button>
      <button onClick={() => setContrast(!contrast)} aria-pressed={contrast} title={t('header.contrast')} className={cx('rounded-xl border p-2', contrast ? 'border-teal bg-teal text-white' : 'border-line-strong bg-card text-ink')}>
        <Contrast size={16} />
        <span className="sr-only">{t('header.contrast')}</span>
      </button>
    </div>
  );
}

function RoleSwitcher() {
  const { role, requestRole } = useApp();
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-[0.75rem] text-muted xl:inline">{t('header.viewingAs')}</span>
      <div className="inline-flex rounded-xl border border-line bg-canvas p-1">
        {ROLES.map((r) => (
          <button
            key={r}
            onClick={() => requestRole(r)}
            aria-pressed={role === r}
            className={cx('inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[0.78rem] font-semibold transition', role === r ? 'bg-teal text-white shadow-sm' : 'text-muted hover:text-ink')}
          >
            {r !== 'volunteer' && <Lock size={11} />}
            {t(`role.${r}` as TKey)}
          </button>
        ))}
      </div>
    </div>
  );
}

function BootScreen() {
  const { boot, wakeRetries } = useApp();
  const { t } = useI18n();
  return (
    <div className="space-y-5 p-6">
      <div className="paper flex items-center gap-3 p-4">
        <span className="relative flex h-3 w-3">
          <span className="absolute inset-0 animate-ping rounded-full bg-saffron/60" />
          <span className="relative h-3 w-3 rounded-full bg-saffron" />
        </span>
        <div>
          <div className="font-semibold">{boot === 'error' ? t('boot.failed') : t('boot.waking')}</div>
          {wakeRetries > 0 && <div className="text-[0.82rem] text-muted">{t('boot.retrying', { n: wakeRetries })}</div>}
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}

export default function App() {
  const app = useApp();
  const { t } = useI18n();
  const [sheet, setSheet] = useState(false);

  const page = (() => {
    if (app.boot !== 'ready' && app.view !== 'home' && app.view !== 'status') return <BootScreen />;
    switch (app.view) {
      case 'overview':
        return <Overview />;
      case 'queue':
        return <RescueQueue />;
      case 'saathi':
        return <PramanSaathi />;
      case 'routes':
        return (
          <Suspense fallback={<div className="p-6"><Skeleton className="h-[520px]" /></div>}>
            <DoorstepRoutes />
          </Suspense>
        );
      case 'home':
        return <HomeVerify />;
      case 'status':
        return <LiveStatus />;
    }
  })();

  return (
    <div className="grain min-h-screen">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-card/80 backdrop-blur lg:flex">
        <div className="px-5 pb-4 pt-5">
          <Logo />
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((n) => {
            const active = app.view === n.id;
            return (
              <button key={n.id} onClick={() => app.go(n.id)} className={cx('relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition', active ? 'text-teal' : 'text-ink hover:bg-ink/5')}>
                {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-teal-soft ring-1 ring-teal/15" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                <n.icon size={19} className="relative" />
                <span className="relative leading-tight">
                  <span className="block text-[0.9rem] font-semibold">{t(n.label)}</span>
                  <span className="block text-[0.72rem] text-muted">{t(n.sub)}</span>
                </span>
              </button>
            );
          })}
        </nav>
        <div className="m-3 rounded-2xl border border-line bg-canvas p-3 text-[0.75rem] text-muted">
          <div className="mb-1 font-semibold text-ink">{t('header.pilot')}</div>
          UP · Bihar · Telangana · Andhra Pradesh · Tamil Nadu
        </div>
      </aside>

      <div className="lg:pl-64">
        {/* top bar */}
        <header className="sticky top-0 z-20 border-b border-line bg-canvas/90 backdrop-blur">
          <div className="flex items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4 lg:px-6">
            <div className="min-w-0 lg:hidden">
              <Logo />
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <LangSelect />
              <div className="hidden items-center gap-2 lg:flex">
                <AccessButtons />
                <RoleSwitcher />
              </div>
              {/* wrapper, not a class on Button: Button's own inline-flex would override `hidden` */}
              <div className="hidden sm:block">
                <Button size="sm" variant="saffron" onClick={() => app.setReferOpen(true)}>
                  <UserPlus size={16} /> {t('header.refer')}
                </Button>
              </div>
              <button onClick={() => setSheet(true)} className="rounded-xl border border-line-strong bg-card p-2 lg:hidden" aria-label={t('nav.menu')}>
                <Settings2 size={18} />
              </button>
            </div>
          </div>
          <div className="overflow-x-auto border-t border-line px-4 py-1.5 lg:px-6">
            <WeatherTicker />
          </div>
        </header>

        <GuidedDemo />

        <main className="overflow-x-hidden pb-28 lg:pb-10">
          <AnimatePresence mode="wait">
            <motion.div key={app.view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
              {page}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.map((n) => (
          <button key={n.id} onClick={() => app.go(n.id)} className={cx('flex flex-col items-center gap-0.5 px-0.5 py-2 text-[0.62rem] font-semibold', app.view === n.id ? 'text-teal' : 'text-muted')}>
            <n.icon size={20} />
            <span className="w-full truncate text-center">{t(n.label)}</span>
          </button>
        ))}
      </nav>

      {/* mobile settings sheet */}
      <AnimatePresence>
        {sheet && (
          <motion.div className="fixed inset-0 z-[1100] bg-ink/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet(false)}>
            <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} transition={{ type: 'spring', stiffness: 380, damping: 34 }} className="absolute inset-x-0 bottom-0 space-y-4 rounded-t-3xl bg-card p-5 pb-8">
              <div className="text-[0.8rem] font-semibold text-muted">{t('header.demoRoles')}</div>
              <RoleSwitcher />
              <AccessButtons />
              <Button variant="saffron" className="w-full" onClick={() => { setSheet(false); app.setReferOpen(true); }}>
                <UserPlus size={16} /> {t('header.refer')}
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <CaseDrawer />
      <TrustPassModal />
      <ReferModal />
      <LoginModal />
      <Toast />
    </div>
  );
}
