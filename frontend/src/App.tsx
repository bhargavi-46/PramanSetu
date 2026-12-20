import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, Contrast, Home, Languages, LayoutDashboard, ListOrdered, Lock, MapPinned, Phone, Plane, RefreshCw, Scale, Settings2, ShieldAlert, UserPlus } from 'lucide-react';
import type { Role } from './api';
import { LANGS, useI18n, type Lang, type TKey } from './i18n';
import { useApp, type View } from './state';
import { Button, Skeleton, Toast, cx } from './components/ui';
import { LoginModal } from './components/LoginModal';
import { ReferModal } from './components/ReferModal';
import { CaseDrawer } from './components/CaseDrawer';
import { TrustPassModal } from './components/TrustPassModal';
import { SaathiGuide } from './components/guide/SaathiGuide';
import { useGuide } from './components/guide/GuideProvider';
import { Overview } from './views/Overview';
import { RescueQueue } from './views/RescueQueue';
import { PramanSaathi } from './views/PramanSaathi';
import { HomeVerify } from './views/HomeVerify';
import { LiveStatus } from './views/LiveStatus';
import { ScamCheck } from './views/ScamCheck';
import { Planner } from './views/Planner';

// Leaflet is only loaded when the map is opened.
const DoorstepRoutes = lazy(() => import('./views/DoorstepRoutes'));

const NAV: { id: View; icon: typeof Home; label: TKey }[] = [
  { id: 'overview', icon: LayoutDashboard, label: 'nav.overview' },
  { id: 'queue', icon: ListOrdered, label: 'nav.queue' },
  { id: 'planner', icon: Scale, label: 'nav.planner' },
  { id: 'saathi', icon: Phone, label: 'nav.saathi' },
  { id: 'routes', icon: MapPinned, label: 'nav.routes' },
  { id: 'home', icon: Home, label: 'nav.home' },
  { id: 'scam', icon: ShieldAlert, label: 'nav.scam' },
];
const MOBILE_NAV = [...NAV, { id: 'status' as View, icon: Activity, label: 'nav.status' as TKey }];

const ROLES: Role[] = ['coordinator', 'volunteer', 'agent'];

function Logo() {
  const { t } = useI18n();
  const { go } = useApp();
  return (
    <button onClick={() => go('overview')} className="flex min-w-0 items-center gap-2.5 text-left" aria-label="PramanSetu">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal text-white">
        <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden>
          <path d="M5 21c4-7 18-7 22 0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M9 21v4M23 21v4M16 15v10" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="16" cy="8" r="3" fill="#F2B36B" />
        </svg>
      </div>
      <div className="min-w-0 leading-tight">
        <div className="whitespace-nowrap font-display text-[1.12rem] font-semibold tracking-tight text-ink">PramanSetu</div>
        <div className="truncate text-[0.7rem] text-muted">{t('app.tagline')}</div>
      </div>
    </button>
  );
}

/** All 7 languages side by side on wide screens; a compact menu elsewhere. */
function LangSwitch({ compact }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <>
      <div role="radiogroup" aria-label={t('header.language')} className={cx('items-center rounded-xl border border-line bg-card p-0.5', compact ? 'hidden' : 'hidden 2xl:inline-flex')}>
        {LANGS.map((l) => (
          <button
            key={l.code}
            role="radio"
            aria-checked={lang === l.code}
            lang={l.code}
            onClick={() => setLang(l.code)}
            className={cx('rounded-lg px-2.5 py-1 text-[0.8rem] font-semibold transition', lang === l.code ? 'bg-teal text-white' : 'text-muted hover:text-ink')}
          >
            {l.native}
          </button>
        ))}
      </div>
      <label className={cx('relative items-center', compact ? 'inline-flex' : 'inline-flex 2xl:hidden')}>
        <Languages size={15} className="pointer-events-none absolute left-2.5 text-teal" />
        <span className="sr-only">{t('header.language')}</span>
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as Lang)}
          className="appearance-none rounded-xl border border-line bg-card py-1.5 pl-8 pr-3 text-[0.84rem] font-semibold text-ink focus:border-teal focus:outline-none"
        >
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.native}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function AccessButtons() {
  const { largeText, setLargeText, contrast, setContrast } = useApp();
  const { t } = useI18n();
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-card p-0.5">
      <button onClick={() => setLargeText(!largeText)} aria-pressed={largeText} title={t('header.textSize')} className={cx('rounded-lg px-2.5 py-1 text-[0.82rem] font-bold', largeText ? 'bg-teal text-white' : 'text-ink')}>
        A<span className="text-[0.7em] align-super">+</span>
        <span className="sr-only">{t('header.textSize')}</span>
      </button>
      <button onClick={() => setContrast(!contrast)} aria-pressed={contrast} title={t('header.contrast')} className={cx('rounded-lg p-1.5', contrast ? 'bg-teal text-white' : 'text-ink')}>
        <Contrast size={15} />
        <span className="sr-only">{t('header.contrast')}</span>
      </button>
    </div>
  );
}

function RoleSwitcher() {
  const { role, requestRole } = useApp();
  const { t } = useI18n();
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-card p-0.5" role="radiogroup" aria-label={t('header.viewingAs')}>
      {ROLES.map((r) => (
        <button
          key={r}
          role="radio"
          onClick={() => requestRole(r)}
          aria-checked={role === r}
          className={cx('inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.8rem] font-semibold transition', role === r ? 'bg-ink text-white' : 'text-muted hover:text-ink')}
        >
          {r !== 'volunteer' && <Lock size={11} />}
          {t(`role.${r}` as TKey)}
        </button>
      ))}
    </div>
  );
}

function GuideButton({ className }: { className?: string }) {
  const g = useGuide();
  const { t } = useI18n();
  return (
    <button
      onClick={g.startTour}
      aria-label={t('g.guideMe')}
      title={t('g.guideMe')}
      className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-saffron/40 bg-saffron-soft px-3 py-1.5 text-[0.82rem] font-semibold text-saffron hover:border-saffron', className)}
    >
      <Plane size={15} /> <span className="hidden min-[420px]:inline">{t('g.guideMe')}</span>
    </button>
  );
}

function StatusLink() {
  const { health, view, go } = useApp();
  const { t } = useI18n();
  const ok = health?.ok;
  return (
    <button
      onClick={() => go('status')}
      aria-current={view === 'status' ? 'page' : undefined}
      className={cx('inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[0.8rem] font-semibold', view === 'status' ? 'bg-teal-soft text-teal' : 'text-muted hover:text-ink')}
    >
      <span className={cx('h-2 w-2 rounded-full', ok ? 'bg-ok' : 'bg-saffron')} aria-hidden />
      {t('nav.status')}
    </button>
  );
}

/** Shown while the app runs from the saved snapshot because the server is unreachable. */
function StaleBanner() {
  const { staleSince, refresh } = useApp();
  const { t, time } = useI18n();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!staleSince) return setLate(false);
    const h = setTimeout(() => setLate(true), 2500);
    return () => clearTimeout(h);
  }, [staleSince]);
  if (!staleSince || !late) return null;
  return (
    <div className="mx-4 mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-saffron/30 bg-saffron-soft px-3 py-2 text-[0.82rem] text-ink lg:mx-6">
      <RefreshCw size={15} className="animate-spin text-saffron" />
      {t('boot.stale', { time: time(staleSince) })}
      <button onClick={() => refresh().catch(() => {})} className="ml-auto rounded-lg border border-saffron/40 px-2.5 py-1 font-semibold text-saffron">
        {t('boot.retry')}
      </button>
    </div>
  );
}

function BootScreen() {
  const { boot, wakeRetries, refresh } = useApp();
  const { t } = useI18n();
  return (
    <div className="space-y-5 p-6">
      <div className="paper flex items-center gap-3 p-4">
        <RefreshCw size={18} className={cx('shrink-0 text-saffron', boot !== 'error' && 'animate-spin')} />
        <div>
          <div className="font-semibold">{boot === 'error' ? t('boot.failed') : t('boot.waking')}</div>
          {wakeRetries > 0 && <div className="text-[0.82rem] text-muted">{t('boot.retrying', { n: wakeRetries })}</div>}
        </div>
        {boot === 'error' && (
          <button onClick={() => refresh().catch(() => {})} className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-1.5 text-[0.84rem] font-semibold">
            <RefreshCw size={14} /> {t('boot.retry')}
          </button>
        )}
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
    if (app.boot !== 'ready' && app.view !== 'home' && app.view !== 'status' && app.view !== 'scam') return <BootScreen />;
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
      case 'scam':
        return <ScamCheck />;
      case 'planner':
        return <Planner />;
      case 'status':
        return <LiveStatus />;
    }
  })();

  return (
    <div className="grain min-h-screen">
      <header className="sticky top-0 z-[600] border-b border-line bg-card/95 backdrop-blur">
        {/* zone 1: brand · zone 2: five destinations · zone 3: one primary action */}
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-3 sm:px-4 lg:px-6">
          <Logo />
          <nav className="mx-auto hidden items-center gap-1 lg:flex" aria-label={t('nav.menu')}>
            {NAV.map((n) => {
              const active = app.view === n.id;
              return (
                <button
                  key={n.id}
                  onClick={() => app.go(n.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cx('relative flex h-16 max-w-[7.5rem] items-center justify-center px-2 text-center xl:max-w-[8.5rem] xl:px-2.5 text-[0.84rem] font-semibold leading-tight transition xl:text-[0.9rem]', active ? 'text-teal' : 'text-ink/80 hover:text-ink')}
                >
                  {active && <motion.span layoutId="nav-active" className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-teal" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  {t(n.label)}
                </button>
              );
            })}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0">
            {/* wrapper, not a class on Button: Button's own inline-flex would override `hidden` */}
            <div className="hidden sm:block">
              <Button size="sm" variant="saffron" onClick={() => app.setReferOpen(true)}>
                <UserPlus size={16} /> {t('header.refer')}
              </Button>
            </div>
            <button onClick={() => app.setReferOpen(true)} className="grid h-9 w-9 place-items-center rounded-xl bg-saffron text-white sm:hidden" aria-label={t('header.refer')}>
              <UserPlus size={17} />
            </button>
            <button onClick={() => setSheet(true)} className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-card lg:hidden" aria-label={t('nav.menu')}>
              <Settings2 size={17} />
            </button>
          </div>
        </div>
        {/* utility toolbar */}
        <div className="border-t border-line bg-canvas/80">
          <div className="mx-auto flex max-w-[1440px] items-center gap-2 overflow-x-auto px-3 py-1.5 sm:px-4 lg:px-6">
            <LangSwitch />
            <div className="hidden lg:block">
              <RoleSwitcher />
            </div>
            <AccessButtons />
            <div className="ml-auto flex items-center gap-1">
              <div className="hidden lg:block">
                <StatusLink />
              </div>
              <GuideButton className="whitespace-nowrap" />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] overflow-x-hidden">
        <StaleBanner />
        <AnimatePresence mode="wait">
          <motion.div key={app.view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
            {page}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 text-[0.74rem] text-muted lg:px-6 lg:pb-8">
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-4">
          <span>
            {t('footer.guide')}: SOBO by Patgrivet (
            <a className="underline hover:text-ink" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY
            </a>
            )
          </span>
          <span>{t('footer.map')}: © OpenStreetMap contributors</span>
          <span>{t('footer.weather')}: Open-Meteo / MET Norway</span>
          <span>{t('footer.fictional')}</span>
        </div>
      </footer>

      {/* mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-[600] grid grid-cols-8 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {MOBILE_NAV.map((n) => (
          <button key={n.id} onClick={() => app.go(n.id)} aria-current={app.view === n.id ? 'page' : undefined} className={cx('flex flex-col items-center gap-0.5 px-0.5 py-2 text-[0.62rem] font-semibold', app.view === n.id ? 'text-teal' : 'text-muted')}>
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
              <div className="flex flex-wrap items-center gap-2">
                <LangSwitch compact />
                <AccessButtons />
              </div>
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
      <SaathiGuide />
    </div>
  );
}
