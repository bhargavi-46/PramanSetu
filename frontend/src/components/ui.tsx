import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, animate, motion } from 'framer-motion';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { Band, Channel, Status } from '../api';
import { useI18n } from '../i18n';
import { useApp } from '../state';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

type Variant = 'primary' | 'saffron' | 'outline' | 'ghost' | 'danger' | 'ok';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-teal text-white hover:bg-teal-deep shadow-sm',
  saffron: 'bg-saffron text-white hover:brightness-95 shadow-sm',
  outline: 'border border-line-strong bg-card text-ink hover:bg-canvas',
  ghost: 'text-ink hover:bg-ink/5',
  danger: 'bg-crit text-white hover:brightness-95',
  ok: 'bg-ok text-white hover:brightness-95',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:opacity-50 disabled:pointer-events-none',
        size === 'sm' ? 'px-3 py-1.5 text-[0.8rem]' : size === 'lg' ? 'px-5 py-3 text-base' : 'px-4 py-2.5 text-[0.88rem]',
        VARIANT[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('paper', className)}>{children}</div>;
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h3 className="min-w-0 text-[1.02rem] text-ink">{children}</h3>
      {aside}
    </div>
  );
}

const BAND_DOT: Record<Band, string> = { critical: 'bg-crit', high: 'bg-high', routine: 'bg-ok' };
const BAND_TEXT: Record<Band, string> = { critical: 'text-crit', high: 'text-high', routine: 'text-ok' };

export function BandPill({ band, score, pulse }: { band: Band; score?: number; pulse?: boolean }) {
  const { tx } = useI18n();
  return (
    <span className={cx('inline-flex items-center gap-1.5 font-semibold', BAND_TEXT[band])}>
      <span className="relative inline-flex h-2.5 w-2.5">
        {pulse && band === 'critical' && <span className="absolute inset-0 animate-ping rounded-full bg-crit/60" />}
        <span className={cx('relative inline-flex h-2.5 w-2.5 rounded-full', BAND_DOT[band])} />
      </span>
      {tx(`band.${band}`)}
      {score !== undefined && <span className="num text-[0.85em]">· {score}</span>}
    </span>
  );
}

const STATUS_CLS: Record<Status, string> = {
  new: 'bg-ink/5 text-ink',
  guidance: 'bg-teal-soft text-teal',
  dispatched: 'bg-saffron-soft text-saffron',
  scheduled: 'bg-weather-soft text-weather',
  verified: 'bg-ok-soft text-ok',
};
export function StatusChip({ status }: { status: Status }) {
  const { tx } = useI18n();
  return <span className={cx('inline-flex rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold', STATUS_CLS[status])}>{tx(`status.${status}`)}</span>;
}

export function ChannelText({ channel }: { channel: Channel }) {
  const { tx } = useI18n();
  return <span className={channel === 'pending' ? 'text-muted' : 'text-ink'}>{tx(`channel.${channel}`)}</span>;
}

export const inputCls =
  'w-full rounded-xl border border-line-strong bg-card px-3 py-2.5 text-[0.92rem] text-ink placeholder:text-muted/70 focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[0.8rem] font-semibold text-muted">{label}</span>
      {children}
      {hint}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-canvas p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cx(
            'rounded-lg font-semibold transition',
            size === 'sm' ? 'px-2.5 py-1 text-[0.78rem]' : 'px-3 py-1.5 text-[0.85rem]',
            value === o.value ? 'bg-card text-teal shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (b: boolean) => void; label: ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-2.5 text-[0.86rem] font-medium">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-teal' : 'bg-line-strong')}
      >
        <motion.span layout className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow', checked ? 'right-0.5' : 'left-0.5')} />
      </button>
      {label}
    </label>
  );
}

export function Check({ checked, onChange, label }: { checked: boolean; onChange: (b: boolean) => void; label: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-[0.88rem]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4.5 w-4.5 accent-teal" />
      <span>{label}</span>
    </label>
  );
}

export function Modal({ open, onClose, children, wide, label }: { open: boolean; onClose: () => void; children: ReactNode; wide?: boolean; label: string }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[1200] flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className={cx('max-h-[94vh] w-full overflow-y-auto rounded-t-3xl bg-card shadow-2xl sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button type="button" onClick={onClick} aria-label={t('common.close')} className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink">
      <X size={20} />
    </button>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-xl bg-line/70', className)} />;
}

/** Number that counts up smoothly when it changes. */
export function CountUp({ value, digits = 0, className }: { value: number; digits?: number; className?: string }) {
  const { num } = useI18n();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const c = animate(from.current, value, { duration: 1.1, ease: 'easeOut', onUpdate: (v) => setShown(v) });
    from.current = value;
    return () => c.stop();
  }, [value]);
  return <span className={cx('num', className)}>{num(shown, digits)}</span>;
}

export function Toast() {
  const { toast } = useApp();
  const Icon = toast?.kind === 'error' ? XCircle : toast?.kind === 'info' ? Info : CheckCircle2;
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[1300] flex justify-center px-4 lg:bottom-6">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            className={cx(
              'pointer-events-auto flex max-w-lg items-start gap-2.5 rounded-2xl px-4 py-3 text-[0.9rem] font-medium shadow-xl',
              toast.kind === 'error' ? 'bg-crit text-white' : 'bg-ink text-white',
            )}
          >
            <Icon size={18} className="mt-0.5 shrink-0" />
            <span className="whitespace-pre-line">{toast.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
