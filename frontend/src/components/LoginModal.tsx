import { useEffect, useState, type FormEvent } from 'react';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { api, ApiError, type Role } from '../api';
import { useI18n, type TKey } from '../i18n';
import { useApp } from '../state';
import { Button, CloseButton, Field, Modal, inputCls } from './ui';

// Shown in the helper text so judges can sign in; the backend checks the same PINs.
export const DEMO_PINS: Partial<Record<Role, string>> = { coordinator: '2580', agent: '4826' };

export function LoginModal() {
  const { loginFor, closeLogin, completeLogin, agentName, notify } = useApp();
  const { t } = useI18n();
  const [pin, setPin] = useState('');
  const [name, setName] = useState(agentName);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPin('');
    setError('');
  }, [loginFor]);

  if (!loginFor) return null;
  const roleLabel = t(`role.${loginFor}` as TKey);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/api/auth/check', { method: 'POST', json: { role: loginFor, pin }, retries: 3 });
      completeLogin(loginFor, pin, loginFor === 'agent' ? name.trim() || agentName : undefined);
      notify(t('login.welcome', { role: roleLabel }));
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'BAD_PIN' ? t('login.wrong') : t('err.NETWORK'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open label={t('login.title')} onClose={closeLogin}>
      <form onSubmit={submit} className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-teal-soft text-teal">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 className="text-xl">{t('login.title')}</h2>
              <div className="text-[0.85rem] font-semibold text-teal">{roleLabel}</div>
            </div>
          </div>
          <CloseButton onClick={closeLogin} />
        </div>
        <p className="text-[0.9rem] text-muted">{t('login.body', { role: roleLabel })}</p>
        {loginFor === 'agent' && (
          <Field label={t('login.agentName')}>
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          </Field>
        )}
        <Field label={t('login.pin')}>
          <input
            className={`${inputCls} num text-center text-2xl tracking-[0.6em]`}
            inputMode="numeric"
            autoFocus
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            aria-invalid={!!error}
          />
        </Field>
        {error && <div className="rounded-xl bg-crit-soft px-3 py-2 text-[0.85rem] font-medium text-crit">{error}</div>}
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-saffron/50 bg-saffron-soft px-3 py-2 text-[0.85rem] text-ink">
          <BadgeCheck size={16} className="text-saffron" />
          {t('login.hint', { pin: DEMO_PINS[loginFor] ?? '' })}
        </div>
        <Button type="submit" className="w-full" size="lg" disabled={pin.length !== 4 || busy}>
          {t('login.submit')}
        </Button>
      </form>
    </Modal>
  );
}
