import { useEffect, useState, type ReactNode } from 'react';
import { AudioLines, Bot, CalendarClock, CloudSun, Database, Globe, Mic, Play, RefreshCw, Server, Users } from 'lucide-react';
import { translate, useI18n, type TKey } from '../i18n';
import { speak, type VoiceMode } from '../utils/audio';
import { useApp } from '../state';
import { Button, Card, Skeleton, cx } from '../components/ui';

function Row({ icon: Icon, label, value, ok, ms }: { icon: typeof Bot; label: string; value: ReactNode; ok: boolean; ms?: number | null }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3 border-b border-line py-3 last:border-0">
      <div className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', ok ? 'bg-ok-soft text-ok' : 'bg-saffron-soft text-saffron')}>
        <Icon size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[0.76rem] font-semibold text-muted">{label}</div>
        <div className="font-medium">{value}</div>
      </div>
      {ms !== undefined && ms !== null && <span className="num text-[0.8rem] text-muted">{ms} ms</span>}
      <span className={cx('rounded-full px-2 py-0.5 text-[0.7rem] font-bold', ok ? 'bg-ok-soft text-ok' : 'bg-saffron-soft text-saffron')}>{ok ? t('st.live') : t('st.fallback')}</span>
    </div>
  );
}

const BLUEPRINT: { icon: typeof Bot; key: TKey; now: (h: NonNullable<ReturnType<typeof useApp>['health']>) => string; aws: string }[] = [
  { icon: Globe, key: 'bp.web', now: () => (location.hostname.endsWith('vercel.app') ? 'Vercel' : location.hostname.includes('amplifyapp') ? 'AWS Amplify Hosting' : location.hostname), aws: 'AWS Amplify Hosting' },
  { icon: Server, key: 'bp.api', now: (h) => (h.platform === 'aws-lambda' ? 'API Gateway + Lambda' : h.platform === 'render' ? 'Render (Node 22)' : 'Node 22'), aws: 'API Gateway HTTP API + Lambda (Node 22)' },
  { icon: Database, key: 'bp.db', now: (h) => (h.store === 'dynamodb' ? 'DynamoDB' : h.store === 'file' ? 'JSON file' : 'memory'), aws: 'Amazon DynamoDB (on-demand)' },
  { icon: Bot, key: 'bp.ai', now: (h) => (h.ai === 'bedrock' ? `Bedrock · ${h.model}` : h.ai === 'gemini' ? `Gemini · ${h.model}` : 'templates'), aws: 'Amazon Bedrock (Nova Lite)' },
  { icon: Mic, key: 'bp.voice', now: (h) => (h.tts === 'sarvam' ? `Sarvam AI · ${h.ttsModel}` : h.tts === 'polly' ? 'Amazon Polly' : 'browser speechSynthesis'), aws: 'Amazon Polly (Kajal) + Sarvam AI (Indic)' },
  { icon: CloudSun, key: 'bp.weather', now: () => 'Open-Meteo / MET Norway', aws: 'Open-Meteo / MET Norway' },
  { icon: CalendarClock, key: 'bp.cron', now: (h) => (h.platform === 'aws-lambda' ? 'EventBridge Scheduler' : 'manual refresh'), aws: 'Amazon EventBridge Scheduler' },
];

export function LiveStatus() {
  const { health, latencyMs, checkHealth } = useApp();
  const { t, time } = useI18n();
  const [busy, setBusy] = useState(false);
  const recheck = async () => {
    setBusy(true);
    await checkHealth();
    setBusy(false);
  };
  useEffect(() => {
    recheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const h = health;
  // Plays a real Telugu sentence through the same path the guide uses, and reports the voice.
  const [probe, setProbe] = useState<VoiceMode | 'busy' | null>(null);
  const testVoice = async () => {
    setProbe('busy');
    const mode = await speak(translate('te', 'st.voiceSample'), 'te', { serverLangs: h?.ttsLangs ?? [], muted: false });
    setProbe(mode);
    checkHealth();
  };
  const voiceOk = !!h && h.tts !== 'browser' && (h.voiceCalls?.failed ?? 0) <= (h.voiceCalls?.ok ?? 0);
  // Live only once a real AI call has succeeded: each server copy keeps its own counts.
  const aiOk = !!h && h.ai !== 'template' && (h.aiCalls?.ok ?? 0) > 0 && (h.aiCalls?.failed ?? 0) <= (h.aiCalls?.ok ?? 0);
  const storeKey: TKey = !h ? 'st.db.memory' : h.store === 'dynamodb' ? 'st.db.dynamodb' : h.store === 'file' ? (h.platform === 'render' ? 'st.db.fileEphemeral' : 'st.db.file') : 'st.db.memory';

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl">{t('st.title')}</h1>
          <p className="mt-1 text-muted">{t('st.lead')}</p>
        </div>
        <Button variant="outline" size="sm" onClick={recheck} disabled={busy}>
          <RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> {t('st.recheck')}
        </Button>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-4">
          {!h ? (
            <div className="space-y-3">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <p className="text-[0.85rem] text-muted">{t('boot.waking')}</p>
            </div>
          ) : (
            <>
              <Row icon={Server} label={t('st.platform')} value={t(`st.platform.${h.platform}` as TKey, { region: h.region ?? '' })} ok={h.platform === 'aws-lambda'} />
              <Row icon={RefreshCw} label={t('st.latency')} value={<span className="num">{latencyMs ?? '—'} ms</span>} ok={(latencyMs ?? 9999) < 1500} ms={null} />
              <Row icon={Database} label={t('st.db')} value={t(storeKey)} ok={h.storeDurable} />
              <Row
                icon={Bot}
                label={t('st.ai')}
                value={
                  <>
                    {h.ai === 'template' ? t('st.ai.template') : t(`st.ai.${h.ai}`, { model: h.model ?? '' })}
                    {h.aiCalls?.lastError && <span className="block text-[0.76rem] font-normal text-crit">{t('st.lastError', { error: h.aiCalls.lastError })}</span>}
                  </>
                }
                ok={aiOk}
              />
              <Row
                icon={AudioLines}
                label={t('st.tts')}
                value={
                  <>
                    {h.tts === 'sarvam' ? t('st.tts.sarvam', { model: h.ttsModel ?? '', voice: h.ttsGuideSpeaker ? `${h.ttsSpeaker ?? '—'} · SOBO ${h.ttsGuideSpeaker}` : h.ttsSpeaker ?? '—' }) : h.tts === 'polly' ? t('st.tts.polly') : t('st.tts.browser')}
                    {h.voiceCalls?.lastError && <span className="block text-[0.76rem] font-normal text-crit">{t('st.lastError', { error: h.voiceCalls.lastError })}</span>}
                    <span className="mt-1.5 flex flex-wrap items-center gap-2">
                      <button onClick={testVoice} disabled={probe === 'busy'} className="inline-flex items-center gap-1 rounded-lg border border-line-strong px-2 py-1 text-[0.76rem] font-semibold hover:border-teal disabled:opacity-50">
                        <Play size={12} /> {t('st.testVoice')}
                      </button>
                      {probe && probe !== 'busy' && <span className="text-[0.76rem] text-muted">{t('s.voice', { voice: t(`s.voice.${probe}` as TKey) })}</span>}
                    </span>
                  </>
                }
                ok={voiceOk}
              />
              <Row icon={Mic} label={t('st.stt')} value={h.stt === 'sarvam' ? t('st.stt.sarvam') : t('st.stt.browser')} ok={h.stt === 'sarvam'} />
              <Row
                icon={CloudSun}
                label={t('st.weather')}
                value={h.weather.live ? `${t('st.weather.live', { n: h.weather.live, total: h.weather.total })}${h.weather.updatedAt ? ` · ${time(h.weather.updatedAt)}` : ''}` : t('st.weather.seed')}
                ok={h.weather.live > 0}
              />
            </>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="mb-3 text-base">{t('st.blueprint')}</h3>
          <div className="mb-2 flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-[0.8rem] font-semibold"><Users size={15} className="text-teal" /> {t('bp.users')}</div>
          <div className="overflow-x-auto">
            <table className="w-full text-[0.82rem]">
              <thead>
                <tr className="text-left text-[0.7rem] uppercase tracking-wide text-muted">
                  <th className="py-1.5 pr-2" />
                  <th className="py-1.5 pr-2">{t('st.current')}</th>
                  <th className="py-1.5">{t('st.target')}</th>
                </tr>
              </thead>
              <tbody>
                {BLUEPRINT.map((b) => (
                  <tr key={b.key} className="border-t border-line">
                    <td className="py-2 pr-2 font-semibold"><span className="inline-flex items-center gap-1.5"><b.icon size={14} className="text-teal" />{t(b.key)}</span></td>
                    <td className="py-2 pr-2 text-muted">{h ? b.now(h) : '…'}</td>
                    <td className="py-2 font-medium text-teal">{b.aws}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[0.76rem] text-muted">{t('st.deployHint')}</p>
        </Card>
      </div>
    </div>
  );
}
