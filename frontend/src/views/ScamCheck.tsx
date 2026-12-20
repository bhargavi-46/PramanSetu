import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Mic, PhoneCall, Send, ShieldAlert, ShieldCheck, ShieldQuestion, Square, Users, Volume2 } from 'lucide-react';
import { api, type ScamFlag, type ScamResult } from '../api';
import { useI18n, type TKey } from '../i18n';
import { useApp } from '../state';
import { listen, recognitionSupported, recordingSupported, recordSpeech, speak, stopSpeaking } from '../utils/audio';
import { whatsappUrl } from '../utils/text';
import { Button, Card, cx } from '../components/ui';

const EXAMPLES: TKey[] = ['sc.ex.otp', 'sc.ex.app', 'sc.ex.real'];

const LOOK = {
  scam: { icon: ShieldAlert, box: 'border-crit/40 bg-crit-soft', text: 'text-crit' },
  suspicious: { icon: ShieldQuestion, box: 'border-high/40 bg-high-soft', text: 'text-high' },
  no_flags: { icon: ShieldCheck, box: 'border-ok/40 bg-ok-soft', text: 'text-ok' },
} as const;

/** Paste or say a message ("your pension is blocked, share the OTP") and get a plain verdict.
 * Nothing is stored. Numbers and links are masked before any AI model sees the text. */
export function ScamCheck() {
  const { health, notify, errorText } = useApp();
  const { t, tx, lang } = useI18n();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [res, setRes] = useState<ScamResult | null>(null);
  const stopRec = useRef<(() => void) | null>(null);

  const check = async (msg = text) => {
    if (msg.trim().length < 4) return notify(t('sc.empty'), 'info');
    setBusy(true);
    setRes(null);
    try {
      const r = await api<ScamResult>('/api/scamcheck', { method: 'POST', json: { text: msg, lang } });
      setRes(r);
    } catch (e) {
      notify(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  // Server speech to text (Sarvam) when configured, else the browser's recogniser.
  const mic = async () => {
    if (listening) return stopRec.current?.();
    const server = health?.stt === 'sarvam' && recordingSupported();
    if (!server && !recognitionSupported()) return notify(t('sc.noMic'), 'info');
    setListening(true);
    try {
      let heard = '';
      if (server) {
        const rec = recordSpeech(15000);
        stopRec.current = rec.stop;
        const audio = await rec.promise;
        const r = await api<{ ok: boolean; transcript?: string }>('/api/stt', { method: 'POST', json: { ...audio, lang } });
        heard = r.ok ? r.transcript ?? '' : '';
      } else {
        const rec = listen(lang);
        stopRec.current = rec.stop;
        heard = await rec.promise;
      }
      if (heard) {
        setText(heard);
        check(heard);
      } else notify(t('sc.notHeard'), 'info');
    } catch (e) {
      notify(errorText(e), 'error');
    } finally {
      stopRec.current = null;
      setListening(false);
    }
  };

  const reasons = res ? (res.reasons ?? (res.flags.length ? res.flags.slice(0, 2).map((f: ScamFlag) => tx(`sc.flag.${f}`)) : [t('sc.flag.none1'), t('sc.flag.none2')])) : [];
  const verdictText = res ? t(`sc.v.${res.verdict}` as TKey) : '';
  const say = () => {
    stopSpeaking();
    speak([verdictText, t(`sc.v.${res!.verdict}.sub` as TKey), ...reasons].join('. '), lang, { serverLangs: health?.ttsLangs ?? [], muted: false });
  };
  const look = res ? LOOK[res.verdict] : null;

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className="max-w-3xl">
        <h1 className="text-3xl">{t('sc.title')}</h1>
        <p className="mt-1 text-muted">{t('sc.lead')}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Card className="space-y-3 p-5" data-saathi="scam">
          <label className="block" data-privacy-ok>
            <span className="mb-1.5 block text-[0.86rem] font-semibold">{t('sc.paste')}</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder={t('sc.placeholder')}
              className="w-full resize-y rounded-xl border border-line-strong bg-card p-3 text-[0.95rem] leading-relaxed focus:border-teal focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" size="lg" onClick={() => check()} disabled={busy}>
              <Send size={17} /> {busy ? t('sc.checking') : t('sc.check')}
            </Button>
            <Button size="lg" variant={listening ? 'danger' : 'outline'} onClick={mic} aria-pressed={listening} disabled={busy}>
              {listening ? <Square size={17} /> : <Mic size={17} />} {listening ? t('sc.stop') : t('sc.say')}
            </Button>
          </div>
          <div>
            <div className="mb-1.5 text-[0.76rem] font-semibold text-muted">{t('sc.try')}</div>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((k, i) => (
                <button
                  key={k}
                  onClick={() => {
                    setText(t(k));
                    check(t(k));
                  }}
                  className="rounded-full border border-line bg-card px-3 py-1 text-[0.78rem] font-semibold hover:border-line-strong"
                >
                  {t(`sc.exLabel${i + 1}` as TKey)}
                </button>
              ))}
            </div>
          </div>
          <p className="rounded-xl bg-canvas px-3 py-2 text-[0.76rem] text-muted">{t('sc.privacy')}</p>
        </Card>

        <div className="space-y-4">
          <AnimatePresence mode="wait">
            {res && look ? (
              <motion.div key={res.verdict + reasons.join()} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <Card className={cx('space-y-3 border-2 p-5', look.box)}>
                  <div className="flex items-start gap-3">
                    <look.icon size={40} className={cx('shrink-0', look.text)} />
                    <div className="min-w-0">
                      <div className={cx('font-display text-2xl font-semibold leading-tight', look.text)}>{verdictText}</div>
                      <div className="mt-1 text-[0.9rem] text-ink">{t(`sc.v.${res.verdict}.sub` as TKey)}</div>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[0.78rem] font-bold uppercase tracking-wide text-muted">{t('sc.why')}</div>
                    <ul className="space-y-1.5">
                      {reasons.map((r) => (
                        <li key={r} className="flex gap-2 text-[0.95rem]">
                          <span className={cx('mt-2 h-2 w-2 shrink-0 rounded-full', res.verdict === 'no_flags' ? 'bg-ok' : 'bg-crit')} />
                          {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[0.72rem] text-muted">
                    <Bot size={14} />
                    {res.source === 'rules' ? t('sc.src.rules') : t('sc.src.ai', { model: res.model ?? res.source })}
                    {res.note && <span>· {res.note}</span>}
                    <button onClick={say} className="ml-auto inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2 py-1 font-semibold text-ink">
                      <Volume2 size={14} /> {t('sc.listen')}
                    </button>
                  </div>
                </Card>
              </motion.div>
            ) : (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Card className="p-5">
                  <div className="mb-2 font-semibold">{t('sc.rulesTitle')}</div>
                  <ul className="space-y-1.5 text-[0.9rem]">
                    {(['sc.rule1', 'sc.rule2', 'sc.rule3', 'sc.rule4'] as TKey[]).map((k) => (
                      <li key={k} className="flex gap-2"><ShieldAlert size={16} className="mt-0.5 shrink-0 text-crit" /> {t(k)}</li>
                    ))}
                  </ul>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          <Card className="p-4">
            <div className="mb-2 text-[0.86rem] font-semibold">{t('sc.help')}</div>
            <div className="grid gap-2 sm:grid-cols-3">
              <a href="tel:1930" className="inline-flex items-center justify-center gap-2 rounded-xl bg-crit px-3 py-3 text-[0.9rem] font-semibold text-white">
                <PhoneCall size={17} /> {t('sc.call1930')}
              </a>
              <a href="tel:14567" className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal px-3 py-3 text-[0.9rem] font-semibold text-white">
                <PhoneCall size={17} /> {t('sc.call14567')}
              </a>
              <a
                href={whatsappUrl(t('sc.familyMsg', { verdict: res ? verdictText : t('sc.v.suspicious') }))}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-line-strong bg-card px-3 py-3 text-[0.9rem] font-semibold"
              >
                <Users size={17} /> {t('sc.family')}
              </a>
            </div>
            <p className="mt-2 text-[0.74rem] text-muted">{t('sc.helpNote')}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
