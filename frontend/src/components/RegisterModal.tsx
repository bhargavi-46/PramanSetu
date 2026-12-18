import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, X } from 'lucide-react';
import { api, type Case, type Role } from '../api';
import type { Notify } from '../App';
import { Button, Field, inputCls } from './ui';

const EMPTY = {
  name: '',
  age: '',
  district: 'lucknow',
  wardPin: '',
  category: 'State pensioner',
  widow: false,
  livingAlone: false,
  phoneType: 'Keypad',
  biometricStatus: 'Not tried',
  mobility: 'Can travel with help',
  pensionStopped: true,
  notes: '',
  consentConfirmed: false,
};

export default function RegisterModal({ open, role, onClose, reload, notify, onCreated }: { open: boolean; role: Role; onClose: () => void; reload: () => Promise<void>; notify: Notify; onCreated: (id: string) => void }) {
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof EMPTY>(k: K, v: (typeof EMPTY)[K]) => setF((x) => ({ ...x, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const r = await api<{ case: Case }>('/api/cases', { method: 'POST', body: { ...f, age: Number(f.age), widow: f.category === 'Widow family pensioner' || f.widow } });
      await reload();
      onCreated(r.case.id);
      notify('ok', `${r.case.name} added to the Rescue Queue`);
      setF(EMPTY);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const sel = (k: 'district' | 'category' | 'phoneType' | 'biometricStatus' | 'mobility', opts: [string, string][]) => (
    <select className={inputCls} value={f[k]} onChange={(e) => set(k, e.target.value)}>
      {opts.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div className="absolute inset-0 bg-ink/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.form
            onSubmit={submit}
            role="dialog"
            aria-label="Refer a senior"
            className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          >
            <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-muted hover:bg-slate-100" aria-label="Close">
              <X className="size-5" />
            </button>
            <h2 className="text-[20px]">Refer a senior</h2>
            <p className="mt-1 text-[13px] text-muted">As {role === 'volunteer' ? 'a referral volunteer' : 'the district coordinator'}: you identify and refer. An authorized agent does the verification.</p>

            <div className="mt-4 flex items-start gap-2 rounded-lg bg-civic-soft p-3 text-[12.5px] text-civic">
              <Lock className="mt-0.5 size-3.5 shrink-0" />
              No Aadhaar number, PPO number, bank account, OTP or PIN. The form refuses them.
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <Field label="Name">
                  <input className={inputCls} value={f.name} onChange={(e) => set('name', e.target.value)} required />
                </Field>
              </div>
              <Field label="Age">
                <input className={inputCls} inputMode="numeric" value={f.age} onChange={(e) => set('age', e.target.value.replace(/\D/g, '').slice(0, 3))} required />
              </Field>
              <Field label="District">{sel('district', [['lucknow', 'Lucknow'], ['kanpur', 'Kanpur Nagar'], ['patna', 'Patna Sadar']])}</Field>
              <Field label="Ward pin code">
                <input className={inputCls} inputMode="numeric" value={f.wardPin} onChange={(e) => set('wardPin', e.target.value.replace(/\D/g, '').slice(0, 6))} required placeholder="226004" />
              </Field>
              <Field label="Pension type">
                {sel('category', [
                  ['State pensioner', 'State / central pensioner'],
                  ['Widow family pensioner', 'Widow family pensioner'],
                  ['EPFO retiree', 'EPFO retiree'],
                  ['Super senior 80+', 'Super senior 80+'],
                ])}
              </Field>
              <Field label="Phone at home">
                {sel('phoneType', [
                  ['Keypad', 'Keypad phone only'],
                  ['Family smartphone', "Family member's smartphone"],
                  ['Own smartphone', 'Own smartphone'],
                ])}
              </Field>
              <Field label="Fingerprint at bank">
                {sel('biometricStatus', [
                  ['Not tried', 'Not tried yet'],
                  ['Fingerprint failed', 'Failed (worn / dry skin)'],
                  ['Worked before', 'Worked before'],
                  ['Face auth failed', 'Face auth also failed'],
                ])}
              </Field>
              <Field label="Can they travel?">
                {sel('mobility', [
                  ['Can travel with help', 'With help'],
                  ['Can travel', 'Yes'],
                  ['Housebound', 'No, housebound'],
                ])}
              </Field>
              <div className="col-span-2 flex flex-wrap gap-x-5 gap-y-2 pt-1 text-[13.5px]">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={f.livingAlone} onChange={(e) => set('livingAlone', e.target.checked)} className="size-4 accent-civic" /> Lives alone
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={f.pensionStopped} onChange={(e) => set('pensionStopped', e.target.checked)} className="size-4 accent-civic" /> Pension stopped this month
                </label>
              </div>
              <div className="col-span-2">
                <Field label="Note (optional)">
                  <input className={inputCls} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="e.g. Hard of hearing, call the daughter first" />
                </Field>
              </div>
              <label className="col-span-2 flex items-start gap-2 rounded-lg border border-line p-3 text-[13px]">
                <input type="checkbox" checked={f.consentConfirmed} onChange={(e) => set('consentConfirmed', e.target.checked)} className="mt-0.5 size-4 accent-civic" />
                <span>The senior (or their family) agreed to be referred and to be contacted by an authorized agent.</span>
              </label>
            </div>

            {err && <div className="mt-3 rounded-lg bg-crit-soft px-3 py-2 text-[13px] font-semibold text-crit">{err}</div>}

            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !f.consentConfirmed}>
                {busy ? 'Adding…' : 'Add to Rescue Queue'}
              </Button>
            </div>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}
