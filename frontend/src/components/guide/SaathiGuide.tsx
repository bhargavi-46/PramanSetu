import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BookOpen, EyeOff, PartyPopper, Plane, RotateCcw, ShieldAlert, Snowflake, Volume2, VolumeX, X } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { activeLine, subtitleLines } from '../../utils/audio';
import { cx } from '../ui';
import { TOUR, useGuide } from './GuideProvider';
import { Sobo } from './Sobo';

type Box = { left: number; top: number; width: number; height: number };

function useViewport() {
  const [v, setV] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const h = () => setV({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  return v;
}

/** Follows the tour's target element while the page scrolls or re-renders. */
function useTargetBox(target: string | null, mobile: boolean) {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    setBox(null);
    if (!target) return;
    let id = 0;
    let scrolled = false;
    const tick = () => {
      const el = document.querySelector<HTMLElement>(`[data-saathi="${target}"]`);
      if (el) {
        if (!scrolled) {
          scrolled = true;
          el.scrollIntoView({ block: mobile ? 'start' : 'center', behavior: 'smooth' });
        }
        const r = el.getBoundingClientRect();
        setBox((b) =>
          b && Math.abs(b.left - r.left) < 1 && Math.abs(b.top - r.top) < 1 && Math.abs(b.width - r.width) < 1 && Math.abs(b.height - r.height) < 1
            ? b
            : { left: r.left, top: r.top, width: r.width, height: r.height },
        );
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [target, mobile]);
  return box;
}

function Karaoke({ text, progress, big }: { text: string; progress: number; big?: boolean }) {
  const lines = useMemo(() => subtitleLines(text), [text]);
  const at = activeLine(lines, progress);
  return (
    <p aria-live="polite" className={cx('leading-snug', big ? 'text-[1.08rem]' : 'text-[0.98rem]')}>
      {lines.map((l, i) => (
        <span
          key={i}
          className={cx(
            'rounded-md px-0.5 transition-colors duration-200 [box-decoration-break:clone]',
            i < at && 'text-ink',
            i === at && progress < 1 && 'bg-teal-soft font-semibold text-teal-deep',
            i === at && progress >= 1 && 'text-ink',
            i > at && 'text-muted',
          )}
        >
          {l}{' '}
        </span>
      ))}
    </p>
  );
}

const CONFETTI = ['#0D5C55', '#C2641A', '#15803D', '#1D4ED8', '#E8B931', '#B42318'];

export function SaathiGuide() {
  const g = useGuide();
  const { t, num } = useI18n();
  const { w: vw, h: vh } = useViewport();
  const reduce = useReducedMotion();
  const mobile = vw < 640;
  const touring = g.step >= 0;
  const target = touring ? TOUR[g.step].target : null;
  const box = useTargetBox(target, mobile);
  const [menu, setMenu] = useState(false);

  // keyboard: Esc ends, arrows step through
  useEffect(() => {
    if (!touring) return;
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.key === 'Escape') g.endTour();
      if (e.key === 'ArrowRight') g.step < TOUR.length - 1 ? g.goStep(g.step + 1) : g.endTour();
      if (e.key === 'ArrowLeft' && g.step > 0) g.goStep(g.step - 1);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [touring, g]);
  useEffect(() => {
    if (touring || g.speech || g.reaction || g.intro) setMenu(false);
  }, [touring, g.speech, g.reaction, g.intro]);

  // measure the speech bubble so the whole guide fits on screen
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [bubble, setBubble] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = bubbleRef.current;
    const set = (w: number, h: number) => setBubble((b) => (b.w === w && b.h === h ? b : { w, h }));
    if (!el) return set(0, 0);
    const ro = new ResizeObserver(() => set(el.offsetWidth, el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  });

  const S = mobile ? (touring ? 84 : 72) : touring ? 116 : 92; // SOBO size
  const showBubble = touring || !!g.speech || !!g.reaction || g.intro || menu;

  // ----- where SOBO flies -----
  let sobo: { x: number; y: number };
  let bubblePos: { left: number; top: number } | null = null;
  let spot: Box | null = null;
  const tabBar = vw < 1024 ? 70 : 0; // the bottom tab bar shows below lg
  if (box) {
    const pad = 8;
    const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? (mobile ? 64 : 72);
    const top = Math.max(box.top - pad, headerBottom + 4);
    const bottom = Math.min(box.top + box.height + pad, vh - 8);
    spot = { left: Math.max(box.left - pad, 6), top, width: Math.min(box.width + pad * 2, vw - 12), height: Math.max(bottom - top, 24) };
  }
  if (mobile) {
    // bottom sheet bubble; SOBO sits on its top-right corner
    const sheetTop = vh - 10 - (showBubble ? bubble.h : 0) - (showBubble ? 0 : tabBar);
    sobo = { x: vw - S - 12, y: sheetTop - S + (showBubble ? 14 : -6) };
  } else if (touring && spot) {
    const unitW = S + 10 + (bubble.w || 360);
    const unitH = Math.max(S, bubble.h || 220);
    const cy = spot.top + spot.height / 2;
    const clampY = (y: number) => Math.min(Math.max(y, 80), vh - unitH - 12);
    if (vw - (spot.left + spot.width) > unitW + 20) {
      sobo = { x: spot.left + spot.width + 14, y: clampY(cy - S / 2) };
      bubblePos = { left: sobo.x + S + 10, top: clampY(cy - S / 2) };
    } else if (spot.left > unitW + 20) {
      sobo = { x: spot.left - S - 14, y: clampY(cy - S / 2) };
      bubblePos = { left: sobo.x - 10 - (bubble.w || 360), top: clampY(cy - S / 2) };
    } else if (vh - (spot.top + spot.height) > unitH + 20) {
      sobo = { x: Math.min(Math.max(spot.left + 12, 12), vw - unitW - 12), y: spot.top + spot.height + 12 };
      bubblePos = { left: sobo.x + S + 10, top: sobo.y };
    } else if (spot.top - 72 > unitH + 16) {
      // room above the target (wide cards near the bottom)
      const y = spot.top - 12 - unitH;
      sobo = { x: Math.min(Math.max(spot.left + spot.width - unitW, 12), vw - unitW - 12), y: y + unitH - S };
      bubblePos = { left: sobo.x + S + 10, top: y };
    } else {
      // the target fills the screen: settle in its lower-right corner
      sobo = { x: vw - unitW - 24, y: vh - tabBar - unitH - 24 };
      bubblePos = { left: sobo.x + S + 10, top: sobo.y };
    }
  } else {
    sobo = { x: vw - S - 18, y: vh - tabBar - S - 18 };
    if (showBubble) bubblePos = { left: Math.max(12, sobo.x - (bubble.w || 340) - 8), top: Math.max(80, vh - tabBar - 18 - (bubble.h || 160)) };
  }
  // never let the bubble or SOBO leave the window
  if (bubblePos) {
    const bw = bubble.w || 360;
    const bh = bubble.h || 220;
    bubblePos = {
      left: Math.min(Math.max(bubblePos.left, 12), Math.max(12, vw - bw - 12)),
      top: Math.min(Math.max(bubblePos.top, 72), Math.max(72, vh - bh - 12)),
    };
  }
  sobo = { x: Math.min(Math.max(sobo.x, 6), vw - S - 6), y: Math.min(Math.max(sobo.y, 64), vh - S - 6) };

  if (g.hidden) return null;

  const spring = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 120, damping: 17, mass: 0.9 };
  const last = g.step === TOUR.length - 1;
  const r = g.reaction;
  const voiceLabel = g.speech?.mode ? t(`s.voice.${g.speech.mode}` as TKey) : null;

  return (
    <>
      {/* spotlight: everything else dims, the target stays bright and usable */}
      <AnimatePresence>
        {touring && spot && (
          <motion.div
            key="spot"
            className="pointer-events-none fixed z-[1400] rounded-2xl ring-[3px] ring-saffron"
            style={{ boxShadow: '0 0 0 200vmax rgb(10 22 26 / 0.58)' }}
            initial={{ opacity: 0, ...spot }}
            animate={{ opacity: 1, ...spot }}
            exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 170, damping: 24 }}
          />
        )}
      </AnimatePresence>

      {/* SOBO */}
      <motion.button
        type="button"
        aria-label={t('g.menu')}
        onClick={() => {
          g.poke();
          if (!touring) setMenu((m) => !m);
        }}
        className="fixed left-0 top-0 z-[1450] cursor-pointer rounded-full focus-visible:outline-saffron"
        style={{ width: S, height: S }}
        initial={false}
        animate={{ x: sobo.x, y: sobo.y, width: S, height: S }}
        transition={spring}
        whileHover={reduce ? undefined : { scale: 1.06 }}
      >
        <motion.div
          className="h-full w-full drop-shadow-[0_10px_14px_rgba(16,32,38,0.28)]"
          animate={reduce ? undefined : r?.kind === 'privacy' ? { x: [0, -7, 7, -5, 5, 0] } : r?.kind === 'celebrate' ? { y: [0, -18, 0, -10, 0] } : { y: [0, -4, 0] }}
          transition={reduce ? undefined : r ? { duration: 0.6 } : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Sobo mood={g.mood} pokes={g.pokes} levelRef={g.levelRef} />
        </motion.div>
        {/* celebration burst */}
        <AnimatePresence>
          {r?.kind === 'celebrate' &&
            !reduce &&
            Array.from({ length: 22 }, (_, i) => {
              const a = (i / 22) * Math.PI * 2;
              return (
                <motion.span
                  key={`${r.id}-${i}`}
                  className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-1.5 rounded-sm"
                  style={{ background: CONFETTI[i % CONFETTI.length] }}
                  initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                  animate={{ x: Math.cos(a) * (70 + (i % 3) * 22), y: Math.sin(a) * (70 + (i % 4) * 18) - 30, opacity: 0, rotate: 360 }}
                  transition={{ duration: 1.4, ease: 'easeOut' }}
                />
              );
            })}
        </AnimatePresence>
      </motion.button>

      {/* speech bubble */}
      <AnimatePresence>
        {showBubble && (
          <motion.div
            key="bubble"
            ref={bubbleRef}
            role="dialog"
            aria-label={t('g.name')}
            className={cx(
              'fixed z-[1460] space-y-3',
              mobile ? 'inset-x-2 bottom-2.5 max-h-[52vh] overflow-y-auto' : 'left-0 top-0 w-[min(360px,calc(100vw-24px))]',
            )}
            initial={{ opacity: 0, scale: 0.96, ...(mobile ? { y: 30 } : bubblePos ? { x: bubblePos.left, y: bubblePos.top } : {}) }}
            animate={{ opacity: 1, scale: 1, ...(mobile ? { y: 0 } : { x: bubblePos?.left ?? 0, y: bubblePos?.top ?? 0 }) }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={spring}
          >
            {r && (
              <div
                role="alert"
                className={cx(
                  'flex items-start gap-2.5 rounded-2xl border-2 bg-card p-3.5 shadow-xl',
                  r.kind === 'privacy' && 'border-crit bg-crit-soft text-crit',
                  r.kind === 'celebrate' && 'border-ok bg-ok-soft text-ok',
                  r.kind === 'cold' && 'border-weather bg-weather-soft text-weather',
                )}
              >
                {r.kind === 'privacy' ? <ShieldAlert size={22} className="shrink-0" /> : r.kind === 'celebrate' ? <PartyPopper size={22} className="shrink-0" /> : <Snowflake size={22} className="shrink-0" />}
                <p className="flex-1 text-[0.98rem] font-semibold leading-snug">{r.text}</p>
                <button onClick={g.clearReaction} className="rounded-full p-1 hover:bg-ink/5" aria-label={t('common.close')}>
                  <X size={16} />
                </button>
              </div>
            )}

            {(touring || g.speech || g.intro || menu) && (
              <div className="rounded-2xl border border-line bg-card p-4 shadow-2xl">
                <div className="mb-2 flex items-center gap-2 text-[0.74rem] font-bold uppercase tracking-wide text-teal">
                  <span>{t('g.name')}</span>
                  {touring && <span className="num text-muted">{t('g.step', { n: num(g.step + 1), total: num(TOUR.length) })}</span>}
                  {voiceLabel && g.speech && <span className="rounded-full bg-canvas px-2 py-0.5 normal-case tracking-normal text-muted">{voiceLabel}</span>}
                  <button
                    onClick={() => (touring ? g.endTour() : g.speech ? g.closeSpeech() : g.intro ? g.dismissIntro() : setMenu(false))}
                    className="ml-auto rounded-full p-1 text-muted hover:bg-ink/5"
                    aria-label={touring ? t('g.skip') : t('common.close')}
                  >
                    <X size={16} />
                  </button>
                </div>

                {g.speech && <Karaoke text={g.speech.text} progress={g.speech.progress} big={touring} />}
                {!g.speech && g.intro && <p className="text-[1rem] leading-snug">{t('g.hello')}</p>}

                {touring && (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    <div className="hidden gap-1 sm:flex" aria-hidden>
                      {TOUR.map((_, i) => (
                        <span key={i} className={cx('h-1.5 rounded-full transition-all', i === g.step ? 'w-5 bg-saffron' : i < g.step ? 'w-1.5 bg-teal' : 'w-1.5 bg-line-strong')} />
                      ))}
                    </div>
                    <button onClick={() => g.setVoice(!g.voice)} className="ml-auto rounded-full p-1.5 text-muted hover:bg-ink/5" aria-label={g.voice ? t('g.voiceOff') : t('g.voiceOn')} aria-pressed={!g.voice}>
                      {g.voice ? <Volume2 size={17} /> : <VolumeX size={17} />}
                    </button>
                    <button onClick={() => g.goStep(g.step - 1)} disabled={g.step === 0} className="inline-flex items-center gap-1 rounded-xl border border-line-strong px-3 py-1.5 text-[0.84rem] font-semibold disabled:opacity-40">
                      <ArrowLeft size={15} /> {t('common.back')}
                    </button>
                    <button onClick={() => (last ? g.endTour() : g.goStep(g.step + 1))} className="inline-flex items-center gap-1 rounded-xl bg-teal px-3.5 py-1.5 text-[0.84rem] font-semibold text-white hover:bg-teal-deep">
                      {last ? t('g.finish') : t('common.next')} {!last && <ArrowRight size={15} />}
                    </button>
                  </div>
                )}

                {!touring && g.intro && !g.speech && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={g.startTour} className="inline-flex items-center gap-1.5 rounded-xl bg-saffron px-3.5 py-2 text-[0.86rem] font-semibold text-white">
                      <Plane size={15} /> {t('g.tour')}
                    </button>
                    <button onClick={g.dismissIntro} className="rounded-xl border border-line-strong px-3.5 py-2 text-[0.86rem] font-semibold">
                      {t('g.notNow')}
                    </button>
                  </div>
                )}

                {!touring && menu && !g.speech && !g.intro && (
                  <div className="grid gap-1.5">
                    <MenuItem icon={g.speech ? RotateCcw : Plane} label={t('g.tour')} onClick={g.startTour} primary />
                    <MenuItem icon={BookOpen} label={t('g.explain')} onClick={g.explainPage} />
                    <MenuItem icon={g.voice ? VolumeX : Volume2} label={g.voice ? t('g.voiceOff') : t('g.voiceOn')} onClick={() => g.setVoice(!g.voice)} />
                    <MenuItem icon={EyeOff} label={t('g.hide')} onClick={g.hide} />
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function MenuItem({ icon: Icon, label, onClick, primary }: { icon: typeof Plane; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button onClick={onClick} className={cx('flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[0.9rem] font-semibold transition', primary ? 'bg-saffron text-white hover:brightness-95' : 'hover:bg-canvas')}>
      <Icon size={17} /> {label}
    </button>
  );
}
