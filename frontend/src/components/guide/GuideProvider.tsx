import { createContext, useCallback, useContext, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { useI18n, type TKey } from '../../i18n';
import { useApp, type View } from '../../state';
import { preloadSpeech, speak, stopSpeaking, type VoiceMode } from '../../utils/audio';
import { privacyExempt, privacyHit } from '../../utils/privacy';

// ---------- the 6-step flying tour ----------
export interface TourStep {
  view: View;
  target: string; // matches data-saathi="..."
  text: TKey;
}
export const TOUR: TourStep[] = [
  { view: 'overview', target: 'hero', text: 'g.t1' },
  { view: 'overview', target: 'slider', text: 'g.t2' },
  { view: 'queue', target: 'whatif', text: 'g.t3' },
  { view: 'saathi', target: 'phone', text: 'g.t4' },
  { view: 'routes', target: 'dispatch', text: 'g.t5' },
  { view: 'home', target: 'homeverify', text: 'g.t6' },
];

// SOBO's animation states (numState in the Rive file)
export type SoboMood = 'idle' | 'hello' | 'listen' | 'yes' | 'talk';
export type ReactionKind = 'privacy' | 'celebrate' | 'cold';
export interface Reaction {
  id: number;
  kind: ReactionKind;
  text: string;
}

// Anything in the app can ping the guide without importing it.
export type SaathiEvent = { kind: 'privacy' } | { kind: 'celebrate'; name: string } | { kind: 'cold' };
export const saathiEvent = (e: SaathiEvent) => window.dispatchEvent(new CustomEvent<SaathiEvent>('saathi', { detail: e }));

const PREFS = 'pramansetu.guide';
type Prefs = { hidden: boolean; voice: boolean; greeted: boolean };
const loadPrefs = (): Prefs => {
  try {
    return { hidden: false, voice: true, greeted: false, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') };
  } catch {
    return { hidden: false, voice: true, greeted: false };
  }
};

interface GuideState {
  hidden: boolean;
  show: () => void;
  hide: () => void;
  voice: boolean;
  setVoice: (b: boolean) => void;
  step: number; // -1 when not touring
  startTour: () => void;
  goStep: (n: number) => void;
  endTour: () => void;
  /** current speech bubble text, its karaoke progress and which voice spoke it */
  speech: { text: string; progress: number; mode: VoiceMode | null } | null;
  sayText: (text: string, bubble?: boolean) => Promise<void>;
  closeSpeech: () => void;
  explainPage: () => void;
  reaction: Reaction | null;
  clearReaction: () => void;
  intro: boolean;
  dismissIntro: () => void;
  mood: SoboMood;
  poke: () => void; // one-shot "bump" reaction counter
  pokes: number;
  levelRef: MutableRefObject<number>;
}

const Ctx = createContext<GuideState | null>(null);

export function GuideProvider({ children }: { children: ReactNode }) {
  const { lang, t } = useI18n();
  const { go, view, whatIf, health } = useApp();
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  useEffect(() => localStorage.setItem(PREFS, JSON.stringify(prefs)), [prefs]);

  const levelRef = useRef(0);
  const [step, setStep] = useState(-1);
  const [speech, setSpeech] = useState<GuideState['speech']>(null);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [mood, setMood] = useState<SoboMood>('idle');
  const [pokes, setPokes] = useState(0);
  const [intro, setIntro] = useState(false);
  const serverLangs = health?.ttsLangs ?? [];
  const sayId = useRef(0);

  const sayText = useCallback(
    async (text: string, bubble = true) => {
      const id = ++sayId.current;
      setSpeech(bubble ? { text, progress: 0, mode: null } : null);
      setMood('talk');
      await speak(text, lang, {
        serverLangs,
        voice: 'guide',
        muted: !prefs.voice,
        onStart: (mode) => id === sayId.current && setSpeech((s) => (s ? { ...s, mode } : s)),
        onLevel: (l) => {
          if (id === sayId.current) levelRef.current = l;
        },
        onProgress: (p) => id === sayId.current && setSpeech((s) => (s && Math.abs(s.progress - p) > 0.02 ? { ...s, progress: p } : p === 1 && s ? { ...s, progress: 1 } : s)),
      });
      if (id === sayId.current) {
        levelRef.current = 0;
        setMood('idle');
      }
    },
    [lang, serverLangs, prefs.voice],
  );

  const silence = useCallback(() => {
    sayId.current++;
    stopSpeaking();
    levelRef.current = 0;
    setMood('idle');
  }, []);

  // ----- tour -----
  const goStep = useCallback(
    (n: number) => {
      const s = TOUR[n];
      if (!s) return;
      setIntro(false);
      setStep(n);
      if (view !== s.view) go(s.view);
      // fetch the next clip while this one plays
      const nxt = TOUR[n + 1];
      if (nxt) preloadSpeech(t(nxt.text), lang, prefs.voice ? serverLangs : [], 'guide');
      sayText(t(s.text));
    },
    [view, go, sayText, t, lang, prefs.voice, serverLangs],
  );
  const startTour = useCallback(() => {
    setPrefs((p) => ({ ...p, hidden: false, greeted: true }));
    setReaction(null);
    goStep(0);
  }, [goStep]);
  const endTour = useCallback(() => {
    silence();
    setStep(-1);
    setSpeech(null);
    setMood('yes');
    setPokes((n) => n + 1);
  }, [silence]);

  const explainPage = useCallback(() => {
    setPrefs((p) => ({ ...p, hidden: false }));
    setIntro(false);
    sayText(t(`g.e.${view}` as TKey));
  }, [sayText, t, view]);

  // A page change outside the tour ends whatever SOBO was explaining.
  const lastView = useRef(view);
  useEffect(() => {
    if (lastView.current === view) return;
    lastView.current = view;
    if (step < 0 && speech) {
      silence();
      setSpeech(null);
    }
  }, [view, step, speech, silence]);

  // Language switch mid-sentence: say it again in the new language.
  const lastLang = useRef(lang);
  useEffect(() => {
    if (lastLang.current === lang) return;
    lastLang.current = lang;
    if (step >= 0) sayText(t(TOUR[step].text));
    else if (speech) {
      silence();
      setSpeech(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // ----- live reactions -----
  const lastReact = useRef<Record<string, number>>({});
  const react = useCallback(
    (kind: ReactionKind, text: string) => {
      const now = Date.now();
      if (now - (lastReact.current[kind] ?? 0) < 6000) return;
      lastReact.current[kind] = now;
      setReaction({ id: now, kind, text });
      setMood(kind === 'privacy' ? 'listen' : 'yes');
      setPokes((n) => n + 1);
      // Reactions speak only when nothing else is being said.
      if (step < 0) sayText(text, false);
    },
    [sayText, step],
  );
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<SaathiEvent>).detail;
      if (d.kind === 'privacy') react('privacy', t('g.r.privacy'));
      if (d.kind === 'celebrate') react('celebrate', t('g.r.celebrate', { name: d.name }));
      if (d.kind === 'cold') react('cold', t('g.r.cold'));
    };
    window.addEventListener('saathi', h);
    return () => window.removeEventListener('saathi', h);
  }, [react, t]);

  // Typing an Aadhaar, OTP, PIN or account number anywhere in the app
  useEffect(() => {
    const h = (e: Event) => {
      const el = e.target as HTMLInputElement | HTMLTextAreaElement;
      if (!el || privacyExempt(el)) return;
      if (privacyHit(el.value)) react('privacy', t('g.r.privacy'));
    };
    document.addEventListener('input', h, true);
    return () => document.removeEventListener('input', h, true);
  }, [react, t]);

  // What-If weather dropped to a severe cold wave
  const wasCold = useRef(false);
  useEffect(() => {
    const cold = whatIf !== null && whatIf <= 5;
    if (cold && !wasCold.current) react('cold', t('g.r.cold'));
    wasCold.current = cold;
  }, [whatIf, react, t]);

  // An explanation outside the tour stays readable for a moment after the voice ends.
  useEffect(() => {
    if (step >= 0 || !speech || speech.progress < 1) return;
    const h = setTimeout(() => setSpeech(null), 7000);
    return () => clearTimeout(h);
  }, [step, speech]);

  useEffect(() => {
    if (!reaction) return;
    const h = setTimeout(() => setReaction(null), reaction.kind === 'privacy' ? 9000 : 7000);
    return () => clearTimeout(h);
  }, [reaction]);

  // First visit: SOBO waves and offers the tour once.
  useEffect(() => {
    if (prefs.greeted || prefs.hidden) return;
    const h = setTimeout(() => {
      setIntro(true);
      setMood('hello');
      setPokes((n) => n + 1);
    }, 1600);
    return () => clearTimeout(h);
  }, [prefs.greeted, prefs.hidden]);

  const value: GuideState = {
    hidden: prefs.hidden && step < 0 && !reaction,
    show: () => setPrefs((p) => ({ ...p, hidden: false })),
    hide: () => {
      silence();
      setStep(-1);
      setSpeech(null);
      setIntro(false);
      setPrefs((p) => ({ ...p, hidden: true, greeted: true }));
    },
    voice: prefs.voice,
    setVoice: (b) => {
      if (!b) stopSpeaking();
      setPrefs((p) => ({ ...p, voice: b }));
    },
    step,
    startTour,
    goStep,
    endTour,
    speech,
    sayText,
    closeSpeech: () => {
      silence();
      setSpeech(null);
    },
    explainPage,
    reaction,
    clearReaction: () => setReaction(null),
    intro,
    dismissIntro: () => {
      setIntro(false);
      setMood('idle');
      setPrefs((p) => ({ ...p, greeted: true }));
    },
    mood,
    poke: () => {
      setMood('hello');
      setPokes((n) => n + 1);
    },
    pokes,
    levelRef,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGuide() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGuide outside provider');
  return v;
}
