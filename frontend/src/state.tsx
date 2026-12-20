import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, setApiSession, type Batch, type Case, type District, type Health, type Role, type Stats } from './api';
import { useI18n, type TKey } from './i18n';

export type View = 'overview' | 'queue' | 'planner' | 'saathi' | 'routes' | 'home' | 'scam' | 'status';
export type ToastKind = 'ok' | 'error' | 'info';
export interface PendingVisit {
  caseId: string;
  name: string;
  safetyCode: string;
  at: string;
  wellness?: { warm: boolean | null; meds: boolean | null };
}

const PINS_KEY = 'pramansetu.pins';
const PREFS_KEY = 'pramansetu.prefs';
const OFFLINE_KEY = 'pramansetu.offlineQueue';
// Last good server snapshot: the app opens instantly from it (and works while a free host
// wakes up), then replaces it with live data.
const SNAPSHOT_KEY = 'pramansetu.snapshot.v3';
type Snapshot = { at: string; role: Role; cases: Case[]; districts: District[]; stats: Stats; batches: Batch[] };

const load = <T,>(key: string, fallback: T, storage: Storage = localStorage): T => {
  try {
    const v = storage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};

interface AppState {
  role: Role;
  agentName: string;
  requestRole: (r: Role) => void;
  loginFor: Role | null;
  closeLogin: () => void;
  completeLogin: (r: Role, pin: string, agentName?: string) => void;

  cases: Case[];
  districts: District[];
  stats: Stats | null;
  batches: Batch[];
  health: Health | null;
  latencyMs: number | null;
  boot: 'loading' | 'ready' | 'error';
  /** time of the saved snapshot being shown while the server is unreachable, else null */
  staleSince: string | null;
  wakeRetries: number;
  refresh: () => Promise<void>;
  checkHealth: () => Promise<void>;

  view: View;
  go: (v: View) => void;
  openCaseId: string | null;
  openCase: (id: string | null) => void;
  passCaseId: string | null;
  openPass: (id: string | null) => void;
  referOpen: boolean;
  setReferOpen: (b: boolean) => void;
  highlightId: string | null;
  setHighlightId: (id: string | null) => void;

  largeText: boolean;
  setLargeText: (b: boolean) => void;
  contrast: boolean;
  setContrast: (b: boolean) => void;

  whatIf: number | null;
  setWhatIf: (t: number | null) => void;


  offline: boolean;
  setOffline: (b: boolean) => void;
  pendingVisits: PendingVisit[];
  queueVisit: (v: PendingVisit) => void;
  syncVisits: () => Promise<number>;

  toast: { id: number; text: string; kind: ToastKind } | null;
  notify: (text: string, kind?: ToastKind) => void;
  errorText: (e: unknown) => string;
  run: <T>(fn: () => Promise<T>, okText?: string) => Promise<T | undefined>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const { lang, t } = useI18n();

  // ----- session -----
  const [pins, setPins] = useState<Partial<Record<Role, string>>>(() => load(PINS_KEY, {}, sessionStorage));
  const [role, setRole] = useState<Role>(() => (load<Partial<Record<Role, string>>>(PINS_KEY, {}, sessionStorage).coordinator ? 'coordinator' : 'volunteer'));
  const [agentName, setAgentName] = useState<string>(() => sessionStorage.getItem('pramansetu.agent') ?? 'Postman Ravi Kumar');
  const [loginFor, setLoginFor] = useState<Role | null>(null);

  useEffect(() => {
    setApiSession({ role, pin: pins[role] ?? '', agentName, lang });
  }, [role, pins, agentName, lang]);

  const requestRole = useCallback(
    (r: Role) => {
      if (r === 'volunteer' || pins[r]) setRole(r);
      else setLoginFor(r);
    },
    [pins],
  );
  const completeLogin = useCallback((r: Role, pin: string, name?: string) => {
    setPins((p) => {
      const next = { ...p, [r]: pin };
      sessionStorage.setItem(PINS_KEY, JSON.stringify(next));
      return next;
    });
    if (name) {
      setAgentName(name);
      sessionStorage.setItem('pramansetu.agent', name);
    }
    setRole(r);
    setLoginFor(null);
  }, []);

  // ----- toast + errors -----
  const [toast, setToast] = useState<AppState['toast']>(null);
  const notify = useCallback((text: string, kind: ToastKind = 'ok') => setToast({ id: Date.now(), text, kind }), []);
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), toast.kind === 'error' ? 6000 : 3800);
    return () => clearTimeout(h);
  }, [toast]);

  const errorText = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError) {
        const key = `err.${e.code}` as TKey;
        const v = t(key);
        return v === key ? e.message : v;
      }
      return t('err.SERVER');
    },
    [t],
  );

  // ----- data -----
  const snap = useRef<Snapshot | null>(load<Snapshot | null>(SNAPSHOT_KEY, null));
  // Safety codes are role-dependent: only reuse a snapshot taken in the same role.
  const usable = snap.current && snap.current.role === role ? snap.current : null;
  const [cases, setCases] = useState<Case[]>(usable?.cases ?? []);
  const [districts, setDistricts] = useState<District[]>(usable?.districts ?? []);
  const [stats, setStats] = useState<Stats | null>(usable?.stats ?? null);
  const [batches, setBatches] = useState<Batch[]>(usable?.batches ?? []);
  const [staleSince, setStaleSince] = useState<string | null>(usable?.at ?? null);
  const [health, setHealth] = useState<Health | null>(null);
  const [latencyMs, setLatency] = useState<number | null>(null);
  const [boot, setBoot] = useState<AppState['boot']>(usable ? 'ready' : 'loading');
  const [wakeRetries, setWakeRetries] = useState(0);
  const bootedRef = useRef(false);
  const roleRef = useRef(role);
  roleRef.current = role;

  const refresh = useCallback(async () => {
    const retries = bootedRef.current ? 2 : 12;
    const onRetry = (n: number) => setWakeRetries(n);
    try {
      const [q, b] = await Promise.all([
        api<{ cases: Case[]; districts: District[]; stats: Stats }>('/api/cases', { retries, onRetry }),
        api<{ batches: Batch[] }>('/api/batches', { retries, onRetry }),
      ]);
      setCases(q.cases);
      setDistricts(q.districts);
      setStats(q.stats);
      setBatches(b.batches);
      setBoot('ready');
      setStaleSince(null);
      bootedRef.current = true;
      try {
        localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ at: new Date().toISOString(), role: roleRef.current, cases: q.cases, districts: q.districts, stats: q.stats, batches: b.batches } satisfies Snapshot));
      } catch {
        /* storage full or blocked: the app still works without the snapshot */
      }
    } catch (e) {
      if (!bootedRef.current && !snap.current) setBoot('error');
      throw e;
    }
  }, []);

  const checkHealth = useCallback(async () => {
    const t0 = performance.now();
    try {
      const h = await api<Health>('/api/health', { retries: 1 });
      setLatency(Math.round(performance.now() - t0));
      setHealth(h);
    } catch {
      setHealth(null);
    }
  }, []);

  // Load on start, and again when the role changes (safety codes are role-dependent).
  useEffect(() => {
    // the session must be set before the first request
    setApiSession({ role, pin: pins[role] ?? '', agentName, lang });
    refresh().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);
  useEffect(() => {
    checkHealth();
  }, [checkHealth]);
  // A sleeping free-tier server can miss the first check: try again once data arrives, and
  // every 20 s until the server answers, so voices switch on without a reload.
  useEffect(() => {
    if (health) return;
    if (boot === 'ready') checkHealth();
    const id = setInterval(checkHealth, 20000);
    return () => clearInterval(id);
  }, [health, boot, checkHealth]);
  // Keep trying in the background if the first load failed (sleeping free host).
  useEffect(() => {
    if (boot !== 'error' && !staleSince) return;
    const h = setInterval(() => refresh().catch(() => {}), 10000);
    return () => clearInterval(h);
  }, [boot, staleSince, refresh]);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, okText?: string) => {
      try {
        const r = await fn();
        if (okText) notify(okText);
        await refresh().catch(() => {});
        return r;
      } catch (e) {
        notify(errorText(e), 'error');
        return undefined;
      }
    },
    [notify, errorText, refresh],
  );

  // ----- navigation -----
  const [view, setView] = useState<View>('overview');
  const [openCaseId, setOpenCaseId] = useState<string | null>(null);
  const [passCaseId, setPassCaseId] = useState<string | null>(null);
  const [referOpen, setReferOpen] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const go = useCallback((v: View) => {
    setView(v);
    setOpenCaseId(null);
    window.scrollTo({ top: 0 });
  }, []);

  // ----- accessibility prefs -----
  const [prefs, setPrefs] = useState(() => load(PREFS_KEY, { largeText: false, contrast: false }));
  useEffect(() => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    document.documentElement.dataset.size = prefs.largeText ? 'large' : 'normal';
    document.documentElement.dataset.contrast = prefs.contrast ? 'high' : 'normal';
  }, [prefs]);

  // ----- what-if weather simulation -----
  const [whatIf, setWhatIf] = useState<number | null>(null);

  // ----- offline field mode -----
  const [offline, setOffline] = useState(false);
  const [pendingVisits, setPending] = useState<PendingVisit[]>(() => load(OFFLINE_KEY, []));
  useEffect(() => localStorage.setItem(OFFLINE_KEY, JSON.stringify(pendingVisits)), [pendingVisits]);
  const queueVisit = useCallback((v: PendingVisit) => setPending((p) => [...p.filter((x) => x.caseId !== v.caseId), v]), []);
  const syncVisits = useCallback(async () => {
    let done = 0;
    const left: PendingVisit[] = [];
    for (const v of pendingVisits) {
      try {
        await api(`/api/cases/${v.caseId}`, { method: 'PATCH', json: { action: 'verify', safetyCode: v.safetyCode, offlineAt: v.at, wellness: v.wellness } });
        done++;
      } catch (e) {
        // A wrong code or an already-verified visit will never succeed; drop it with a message.
        if (e instanceof ApiError && e.code !== 'NETWORK' && e.status !== 0) notify(`${v.name}: ${errorText(e)}`, 'error');
        else left.push(v);
      }
    }
    setPending(left);
    await refresh().catch(() => {});
    return done;
  }, [pendingVisits, refresh, notify, errorText]);

  const value: AppState = {
    role,
    agentName,
    requestRole,
    loginFor,
    closeLogin: () => setLoginFor(null),
    completeLogin,
    cases,
    districts,
    stats,
    batches,
    health,
    latencyMs,
    boot,
    staleSince,
    wakeRetries,
    refresh,
    checkHealth,
    view,
    go,
    openCaseId,
    openCase: setOpenCaseId,
    passCaseId,
    openPass: setPassCaseId,
    referOpen,
    setReferOpen,
    highlightId,
    setHighlightId,
    largeText: prefs.largeText,
    setLargeText: (b) => setPrefs((p) => ({ ...p, largeText: b })),
    contrast: prefs.contrast,
    setContrast: (b) => setPrefs((p) => ({ ...p, contrast: b })),
    whatIf,
    setWhatIf,
    offline,
    setOffline,
    pendingVisits,
    queueVisit,
    syncVisits,
    toast,
    notify,
    errorText,
    run,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside provider');
  return v;
}
