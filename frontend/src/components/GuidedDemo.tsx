import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BadgeCheck, ListOrdered, MapPinned, Phone, X } from 'lucide-react';
import { useI18n, type TKey } from '../i18n';
import { useApp, type View } from '../state';
import { Button, cx } from './ui';

const STEPS: { view: View; icon: typeof Phone; title: TKey; desc: TKey }[] = [
  { view: 'saathi', icon: Phone, title: 'demo.s1.t', desc: 'demo.s1.d' },
  { view: 'queue', icon: ListOrdered, title: 'demo.s2.t', desc: 'demo.s2.d' },
  { view: 'routes', icon: MapPinned, title: 'demo.s3.t', desc: 'demo.s3.d' },
  { view: 'queue', icon: BadgeCheck, title: 'demo.s4.t', desc: 'demo.s4.d' },
];

/** Four-step walkthrough for judges: Call → Auto-rank → Route dispatch → Verified pass. */
export function GuidedDemo() {
  const { demoStep, setDemoStep, go, cases, role, requestRole, openPass, highlightId } = useApp();
  const { t } = useI18n();

  useEffect(() => {
    if (!demoStep) return;
    const s = STEPS[demoStep - 1];
    go(s.view);
    if (demoStep === 4) {
      if (role !== 'coordinator') requestRole('coordinator');
      else {
        const target = cases.find((c) => c.id === highlightId && c.assignedChannel === 'doorstep') ?? cases.find((c) => c.assignedChannel === 'doorstep' && c.status !== 'verified');
        if (target) setTimeout(() => openPass(target.id), 450);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoStep, role]);

  return (
    <AnimatePresence>
      {demoStep > 0 && (
        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b border-saffron/30 bg-saffron-soft">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 lg:px-6">
            <div className="flex items-center gap-1.5">
              {STEPS.map((s, i) => (
                <button
                  key={s.title}
                  onClick={() => setDemoStep(i + 1)}
                  className={cx('flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.76rem] font-bold transition', i + 1 === demoStep ? 'bg-saffron text-white' : i + 1 < demoStep ? 'bg-saffron/20 text-saffron' : 'bg-card text-muted')}
                >
                  <s.icon size={13} /> <span className="hidden sm:inline">{t(s.title)}</span>
                </button>
              ))}
            </div>
            <div className="min-w-[14rem] flex-1 text-[0.86rem]">
              <span className="font-bold text-saffron">{t('demo.step', { n: demoStep })} · </span>
              {t(STEPS[demoStep - 1].desc)}
            </div>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" disabled={demoStep === 1} onClick={() => setDemoStep(demoStep - 1)} aria-label={t('common.back')}>
                <ArrowLeft size={15} />
              </Button>
              {demoStep < 4 ? (
                <Button size="sm" variant="saffron" onClick={() => setDemoStep(demoStep + 1)}>
                  {t('common.next')} <ArrowRight size={15} />
                </Button>
              ) : (
                <Button size="sm" variant="saffron" onClick={() => setDemoStep(0)}>
                  {t('demo.done')}
                </Button>
              )}
              <button onClick={() => setDemoStep(0)} className="rounded-full p-1.5 text-muted hover:bg-ink/5" aria-label={t('demo.exit')}>
                <X size={17} />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
