import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, CheckCircle2, Circle, HeartHandshake, Languages, MessageSquareText, PhoneCall, RefreshCw, ShieldCheck, Snowflake, TriangleAlert } from 'lucide-react';
import { api, type TrackView } from '../api';
import { LANGS, useI18n, type Lang, type TKey } from '../i18n';
import { cx } from '../components/ui';

/** Read-only family page: /?track=<token>. No login, no Aadhaar, phone, PPO or safety code. */
export function TrackPage({ token }: { token: string }) {
  const { t, tx, time, lang, setLang } = useI18n();
  const [data, setData] = useState<TrackView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [at, setAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ track: TrackView; time: string }>(`/api/track/${encodeURIComponent(token)}`, { retries: 6 });
      setData(r.track);
      setAt(r.time);
      setErr(null);
    } catch {
      setErr(t('tr.invalid'));
    }
  }, [token, t]);
  useEffect(() => {
    load();
    const h = setInterval(load, 60_000);
    return () => clearInterval(h);
  }, [load]);

  const name = data?.firstName ?? '';
  const district = data ? tx(`district.${data.district}`) : '';
  const doneStages = data?.stages.filter((s) => s.at) ?? [];
  const sms = data
    ? [
        ...doneStages.map((s) => t(`tr.sms.${s.key}` as TKey, { name, district })),
        ...(data.coldWave ? [t('tr.sms.cold', { district, temp: data.coldWave.minTempC.toFixed(1) })] : []),
      ]
    : [];

  return (
    <div className="grain min-h-screen">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal text-white"><ShieldCheck size={19} /></div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="font-display text-[1.05rem] font-semibold">PramanSetu</div>
            <div className="truncate text-[0.72rem] text-muted">{t('tr.kicker')}</div>
          </div>
          <label className="relative inline-flex items-center">
            <Languages size={15} className="pointer-events-none absolute left-2.5 text-teal" />
            <span className="sr-only">{t('header.language')}</span>
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="appearance-none rounded-xl border border-line bg-card py-1.5 pl-8 pr-3 text-[0.84rem] font-semibold">
              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
            </select>
          </label>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 p-4">
        {err && <div className="paper flex items-center gap-2 p-4 text-crit"><TriangleAlert size={18} /> {err}</div>}
        {!data && !err && <div className="paper flex items-center gap-2 p-4"><RefreshCw size={16} className="animate-spin text-saffron" /> {t('tr.loading')}</div>}
        {data && (
          <>
            <div>
              <h1 className="text-2xl">{t('tr.title', { name })}</h1>
              <p className="text-muted">{district} · {tx(`channel.${data.channel}`)}</p>
            </div>

            {data.coldWave && (
              <div className="flex items-start gap-3 rounded-2xl border border-weather/40 bg-weather-soft p-4">
                <Snowflake size={22} className="shrink-0 text-weather" />
                <div>
                  <div className="font-semibold text-weather">{t('tr.cold', { district, temp: data.coldWave.minTempC.toFixed(1) })}</div>
                  <div className="text-[0.84rem]">{t('tr.coldTip')}</div>
                  <div className="mt-1 text-[0.72rem] text-muted">{data.coldWave.source === 'open-meteo' ? t('tr.coldLive', { time: data.coldWave.updatedAt ? time(data.coldWave.updatedAt) : '—' }) : t('tr.coldSeed')}</div>
                </div>
              </div>
            )}

            {(data.retry || data.rejected) && (
              <div className="flex items-start gap-2 rounded-2xl border border-high/40 bg-high-soft p-3 text-[0.9rem]">
                <TriangleAlert size={18} className="mt-0.5 shrink-0 text-high" />
                {data.rejected ? t('tr.rejected') : t('tr.retry')}
              </div>
            )}
            {data.slot && (
              <div className="flex items-center gap-2 rounded-2xl bg-saffron-soft p-3 text-[0.92rem] font-semibold">
                <ShieldCheck size={18} className="text-saffron" /> {t('tr.slot', { slot: data.slot, window: data.window ?? '' })}
              </div>
            )}

            <section className="paper p-4">
              <h2 className="mb-3 text-base">{t('tr.progress')}</h2>
              <ol className="space-y-0">
                {data.stages.map((s, i) => {
                  const done = !!s.at;
                  const current = !done && (i === 0 || !!data.stages[i - 1].at);
                  return (
                    <li key={s.key} className="relative flex gap-3 pb-4 last:pb-0">
                      {i < data.stages.length - 1 && <span className={cx('absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-0.5', done ? 'bg-ok' : 'bg-line')} />}
                      {done ? <CheckCircle2 size={24} className="shrink-0 text-ok" /> : <Circle size={24} className={cx('shrink-0', current ? 'text-saffron' : 'text-line-strong')} />}
                      <div>
                        <div className={cx('font-semibold', !done && !current && 'text-muted')}>{t(`tr.stage.${s.key}` as TKey)}</div>
                        <div className="text-[0.78rem] text-muted">{done ? <span className="num">{time(s.at!)}</span> : current ? t('tr.now') : t('tr.later')}</div>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {data.stages.at(-1)?.at && (
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center gap-2 rounded-xl bg-ok-soft p-3 text-[0.88rem] font-semibold text-ok"><BadgeCheck size={18} /> {t('tr.done')}</div>
                  <div className={cx('rounded-xl p-3 text-[0.86rem] font-semibold', data.payment === 'restored' ? 'bg-ok-soft text-ok' : data.payment === 'still_stopped' ? 'bg-crit-soft text-crit' : 'bg-ink/5 text-ink')}>
                    {t('pay.label')}: {t(data.payment === 'restored' ? 'pay.restored' : data.payment === 'still_stopped' ? 'pay.still' : 'pay.pending')}
                    {data.payment === 'still_stopped' && <span className="mt-0.5 block text-[0.78rem] font-medium">{t('pay.stillNext')}</span>}
                  </div>
                </div>
              )}
            </section>

            {data.wellness && (
              <div className={cx('flex items-start gap-2 rounded-2xl p-3 text-[0.9rem]', data.wellness === 'open' ? 'bg-saffron-soft' : 'bg-ok-soft')}>
                <HeartHandshake size={18} className={cx('mt-0.5 shrink-0', data.wellness === 'open' ? 'text-saffron' : 'text-ok')} />
                {data.wellness === 'open' ? t('tr.wellOpen') : t('tr.wellDone')}
              </div>
            )}

            <section className="paper p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base"><MessageSquareText size={17} className="text-teal" /> {t('tr.smsTitle')}</h2>
                <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[0.64rem] font-bold uppercase tracking-wide text-muted">{t('label.simulated')}</span>
              </div>
              <ul className="space-y-2">
                {sms.map((m) => (
                  <li key={m} className="rounded-xl rounded-tl-sm bg-canvas px-3 py-2 text-[0.86rem]">{m}</li>
                ))}
              </ul>
              <p className="mt-2 text-[0.72rem] text-muted">{t('tr.smsNote')}</p>
            </section>

            <div className="flex flex-wrap items-center gap-2 text-[0.82rem]">
              <a href="tel:14567" className="inline-flex items-center gap-1.5 rounded-xl bg-teal px-3 py-2 font-semibold text-white"><PhoneCall size={15} /> {t('sc.call14567')}</a>
              <span className="text-muted">{t('tr.never')}</span>
            </div>
            <p className="text-[0.72rem] text-muted">{t('tr.privacy')} {at && <>· {t('common.updated', { time: time(at) })}</>}</p>
          </>
        )}
      </main>
    </div>
  );
}
