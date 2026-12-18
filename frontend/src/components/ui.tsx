import { AnimatePresence, motion } from 'framer-motion';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Band, Channel, Status } from '../api';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ok';
const V: Record<Variant, string> = {
  primary: 'bg-civic text-white hover:bg-[#1A3A9E] disabled:bg-slate-300',
  secondary: 'bg-white text-ink border border-line hover:bg-slate-50 disabled:text-slate-400',
  ghost: 'text-muted hover:bg-slate-100 hover:text-ink',
  danger: 'bg-white text-crit border border-red-200 hover:bg-crit-soft',
  ok: 'bg-ok text-white hover:bg-[#15803D] disabled:bg-slate-300',
};

export function Button({ variant = 'primary', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 h-9 text-[13.5px] font-semibold transition-colors disabled:cursor-not-allowed',
        V[variant],
        className,
      )}
    />
  );
}

const BAND: Record<Band, string> = {
  Critical: 'text-crit',
  High: 'text-amber',
  Routine: 'text-muted',
};
export function BandText({ band, score }: { band: Band; score?: number }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 font-semibold text-[13px]', BAND[band])}>
      <span className={cx('size-2 rounded-full', band === 'Critical' ? 'bg-crit' : band === 'High' ? 'bg-amber' : 'bg-slate-400')} />
      {band}
      {score !== undefined && <span className="num font-medium opacity-80">· {score}</span>}
    </span>
  );
}

const STATUS: Record<Status, string> = {
  New: 'text-muted',
  'Guidance sent': 'text-civic',
  Dispatched: 'text-amber',
  Scheduled: 'text-civic',
  Verified: 'text-ok',
  Retry: 'text-crit',
};
export function StatusText({ status }: { status: Status }) {
  return <span className={cx('text-[13px] font-semibold', STATUS[status])}>{status === 'Verified' ? 'DLC verified' : status}</span>;
}

export const CHANNEL_SHORT: Record<Channel, string> = {
  'Pending triage': 'Pending triage',
  'IPPB Doorstep': 'IPPB doorstep',
  'Caregiver Face Auth': 'Face auth at home',
  'Midday Bank Slot': 'Midday bank slot',
};

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="block text-[13px] font-semibold text-ink mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted mt-1">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full h-10 rounded-lg border border-line bg-white px-3 text-[14px] text-ink placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-civic/30 focus:border-civic';

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-white p-0.5" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'relative rounded-md font-semibold transition-colors',
            size === 'sm' ? 'px-2.5 h-7 text-[12.5px]' : 'px-3 h-8 text-[13px]',
            value === o.value ? 'text-white' : 'text-muted hover:text-ink',
          )}
        >
          {value === o.value && <motion.span layoutId={`seg-${options.map((x) => x.value).join()}`} className="absolute inset-0 rounded-md bg-civic" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Toast({ toast }: { toast: { kind: 'ok' | 'err'; text: string } | null }) {
  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] pointer-events-none" aria-live="polite">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
            className={cx('rounded-lg px-4 py-2.5 text-[13.5px] font-semibold shadow-lg', toast.kind === 'ok' ? 'bg-ink text-white' : 'bg-crit text-white')}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl border border-line bg-white', className)}>{children}</div>;
}
