import { useState, type FormEvent } from 'react';
import { ShieldAlert, UserPlus } from 'lucide-react';
import { api, type Biometric, type Case, type Category, type Mobility, type PhoneType } from '../api';
import { LANGS, useI18n, type Lang } from '../i18n';
import { useApp } from '../state';
import { DISTRICT_IDS, DISTRICT_PINS } from '../data/callers';
import { privacyIssue } from '../utils/text';
import { PrivacyHint } from './bits';
import { Button, Check, CloseButton, Field, Modal, inputCls } from './ui';

const CATS: Category[] = ['family', 'super', 'state', 'central', 'epfo'];
const PHONES: PhoneType[] = ['keypad', 'own', 'family'];
const BIOS: Biometric[] = ['failed', 'not_tried', 'worked', 'face_failed'];
const MOBS: Mobility[] = ['housebound', 'with_help', 'can_travel'];

const blank = (lang: Lang) => ({
  name: '',
  age: '82',
  district: 'hyderabad',
  wardPin: DISTRICT_PINS.hyderabad[0],
  category: 'super' as Category,
  lang,
  phoneType: 'keypad' as PhoneType,
  biometricStatus: 'failed' as Biometric,
  mobility: 'housebound' as Mobility,
  livingAlone: true,
  widow: false,
  pensionStopped: true,
  notes: '',
  consentConfirmed: false,
});

export function ReferModal() {
  const { referOpen, setReferOpen, run, openCase, go, setHighlightId } = useApp();
  const { t, tx, lang } = useI18n();
  const [f, setF] = useState(() => blank(lang));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const blocked = !!privacyIssue(f.name) || !!privacyIssue(f.notes);

  const close = () => setReferOpen(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(() => api<{ case: Case }>('/api/cases', { method: 'POST', json: { ...f, age: Number(f.age) } }), t('r.done', { name: f.name }));
    if (r) {
      close();
      setF(blank(lang));
      go('queue');
      setHighlightId(r.case.id);
      setTimeout(() => openCase(r.case.id), 400);
    }
  };

  const select = <T extends string>(value: T, onChange: (v: T) => void, options: T[], prefix: string) => (
    <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o} value={o}>
          {tx(`${prefix}.${o}`)}
        </option>
      ))}
    </select>
  );

  return (
    <Modal open={referOpen} onClose={close} wide label={t('r.title')}>
      <form onSubmit={submit} className="space-y-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-saffron-soft text-saffron">
              <UserPlus size={22} />
            </div>
            <div>
              <h2 className="text-xl">{t('r.title')}</h2>
              <p className="text-[0.85rem] text-muted">{t('r.lead')}</p>
            </div>
          </div>
          <CloseButton onClick={close} />
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-crit-soft/60 px-3 py-2 text-[0.84rem] text-crit">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" /> {t('r.privacy')}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Field label={t('r.name')} hint={<PrivacyHint text={f.name} />}>
              <input className={inputCls} required minLength={2} maxLength={60} value={f.name} onChange={(e) => set('name', e.target.value)} />
            </Field>
          </div>
          <Field label={t('r.age')}>
            <input className={`${inputCls} num`} type="number" min={50} max={115} required value={f.age} onChange={(e) => set('age', e.target.value)} />
          </Field>
          <Field label={t('r.district')}>
            <select
              className={inputCls}
              value={f.district}
              onChange={(e) => setF((p) => ({ ...p, district: e.target.value, wardPin: DISTRICT_PINS[e.target.value][0] }))}
            >
              {DISTRICT_IDS.map((d) => (
                <option key={d} value={d}>
                  {tx(`district.${d}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('r.pin')}>
            <input className={`${inputCls} num`} inputMode="numeric" pattern="\d{6}" maxLength={6} required value={f.wardPin} onChange={(e) => set('wardPin', e.target.value.replace(/\D/g, ''))} list="pins" />
            <datalist id="pins">
              {DISTRICT_PINS[f.district].map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </Field>
          <Field label={t('r.lang')}>
            <select className={inputCls} value={f.lang} onChange={(e) => set('lang', e.target.value as Lang)}>
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('r.category')}>{select(f.category, (v) => set('category', v), CATS, 'cat')}</Field>
          <Field label={t('r.phone')}>{select(f.phoneType, (v) => set('phoneType', v), PHONES, 'phone')}</Field>
          <Field label={t('r.bio')}>{select(f.biometricStatus, (v) => set('biometricStatus', v), BIOS, 'bio')}</Field>
          <Field label={t('r.mobility')}>{select(f.mobility, (v) => set('mobility', v), MOBS, 'mob')}</Field>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Check checked={f.livingAlone} onChange={(v) => set('livingAlone', v)} label={t('r.alone')} />
          <Check checked={f.widow} onChange={(v) => set('widow', v)} label={t('r.widow')} />
          <Check checked={f.pensionStopped} onChange={(v) => set('pensionStopped', v)} label={t('r.stopped')} />
        </div>

        <Field label={`${t('r.notes')} (${t('common.optional')})`} hint={<PrivacyHint text={f.notes} />}>
          <textarea className={inputCls} rows={2} maxLength={500} value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>

        <div className="rounded-xl border border-line bg-canvas p-3">
          <Check checked={f.consentConfirmed} onChange={(v) => set('consentConfirmed', v)} label={<span className="font-semibold">{t('r.consent')}</span>} />
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="saffron" disabled={!f.consentConfirmed || blocked}>
            {t('r.submit')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
