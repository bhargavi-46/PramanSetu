import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, ShieldCheck, Sparkles, X } from 'lucide-react';
import { api, ROLE_LABEL, type Briefing, type Case, type Channel, type Role } from '../api';
import type { Notify } from '../App';
import { BandText, Button, CHANNEL_SHORT, cx, StatusText } from './ui';

const CHANNELS: Exclude<Channel, 'Pending triage'>[] = ['IPPB Doorstep', 'Caregiver Face Auth', 'Midday Bank Slot'];

export default function CaseDrawer({ c, role, onClose, reload, notify }: { c: Case | null; role: Role; onClose: () => void; reload: () => Promise<void>; notify: Notify }) {
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    setBriefing(null);
    setNote(c?.notes ?? '');
  }, [c?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const act = async (body: Record<string, unknown>, ok: string) => {
    if (!c) return;
    setBusy(true);
    try {
      await api(`/api/cases/${c.id}`, { method: 'PATCH', body });
      await reload();
      notify('ok', ok);
    } catch (e) {
      notify('err', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const genBriefing = async () => {
    if (!c) return;
    setLoadingAi(true);
    try {
      const r = await api<{ briefing: Briefing }>(`/api/cases/${c.id}/briefing`, { method: 'POST' });
      setBriefing(r.briefing);
    } catch (e) {
      notify('err', (e as Error).message);
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <AnimatePresence>
      {c && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-ink/25" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            role="dialog"
            aria-label={`Case ${c.name}`}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[520px] flex-col bg-white shadow-2xl"
            initial={{ x: 540 }}
            animate={{ x: 0 }}
            exit={{ x: 540 }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          >
            <div className="flex items-start gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="text-[12px] text-muted">
                  <span className="num">{c.id}</span> · {c.intakeChannel}
                </div>
                <h2 className="text-[21px] leading-tight">
                  {c.name} <span className="num text-[16px] font-medium text-muted">{c.age}</span>
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <BandText band={c.score.band} score={c.score.total} />
                  <StatusText status={c.status} />
                  <span className="text-[13px] text-muted">{CHANNEL_SHORT[c.assignedChannel]}</span>
                  {c.slot && <span className="num text-[13px] text-civic">visit {c.slot}</span>}
                </div>
              </div>
              <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-slate-100" aria-label="Close">
                <X className="size-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
              <section>
                <h3 className="text-[14px]">Why this score</h3>
                <ul className="mt-2 space-y-1.5">
                  {c.score.parts
                    .slice()
                    .sort((a, b) => b.pts - a.pts)
                    .map((p) => (
                      <li key={p.label} className="flex items-center gap-3 text-[13.5px]">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <motion.span className="block h-full rounded-full bg-civic" initial={{ width: 0 }} animate={{ width: `${(p.pts / 25) * 100}%` }} transition={{ duration: 0.4 }} />
                        </span>
                        <span className="w-[230px] shrink-0 text-ink">{p.label}</span>
                        <span className="num w-8 shrink-0 text-right text-muted">+{p.pts}</span>
                      </li>
                    ))}
                </ul>
              </section>

              <section className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                {[
                  ['District', `${c.districtName} · ${c.wardPin}`],
                  ['Category', c.category],
                  ['Phone', c.phoneType],
                  ['Biometrics', c.biometricStatus],
                  ['Mobility', c.mobility],
                  ['Household', c.livingAlone ? 'Lives alone' : 'Lives with family'],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">{k}</div>
                    <div className="text-ink">{v}</div>
                  </div>
                ))}
              </section>

              <section className="rounded-xl border border-line p-4">
                <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">Recommended path</div>
                <div className="mt-1 font-display text-[17px] font-semibold text-ink">{CHANNEL_SHORT[c.recommendation.channel]}</div>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[13px] text-muted">
                  {c.recommendation.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </section>

              <section>
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px]">Actions as {ROLE_LABEL[role]}</h3>
                </div>
                <div className="mt-2 space-y-3">
                  {role === 'coordinator' && (
                    <div>
                      <div className="mb-1.5 text-[12.5px] text-muted">Assign a way out of the queue</div>
                      <div className="flex flex-wrap gap-2">
                        {CHANNELS.map((ch) => (
                          <Button
                            key={ch}
                            variant={ch === c.recommendation.channel ? 'primary' : 'secondary'}
                            disabled={busy || c.status === 'Verified' || (c.assignedChannel === ch && c.status !== 'New')}
                            onClick={() => act({ action: 'assign', channel: ch }, ch === 'IPPB Doorstep' ? `${c.name} queued for an afternoon doorstep round` : `${c.name}: ${CHANNEL_SHORT[ch]} guidance sent`)}
                          >
                            {CHANNEL_SHORT[ch]}
                            {ch === c.recommendation.channel && <span className="text-[11px] opacity-80">· recommended</span>}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                  {role === 'volunteer' && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" disabled={busy || c.escalated} onClick={() => act({ action: 'escalate' }, 'Escalated to the District Coordinator')}>
                        {c.escalated ? 'Escalated' : 'Escalate to coordinator'}
                      </Button>
                    </div>
                  )}
                  {role === 'agent' && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="ok" disabled={busy || !c.batchId || c.status === 'Verified'} onClick={() => act({ action: 'verify' }, `DLC recorded for ${c.name}. Pension can resume.`)}>
                        <ShieldCheck className="size-4" /> Mark official DLC verified
                      </Button>
                      <Button variant="danger" disabled={busy || !c.batchId || c.status === 'Verified'} onClick={() => act({ action: 'retry' }, 'Flagged for iris / face retry')}>
                        Fingerprint failed: iris/face retry
                      </Button>
                      {!c.batchId && <p className="w-full text-[12.5px] text-muted">Claim this person's afternoon round in Doorstep Routes first.</p>}
                    </div>
                  )}
                  <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-[12px] text-muted">
                    <Lock className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      Volunteers refer and escalate. Only authorized IPPB / bank agents mark a certificate verified, and they generate it on their authorized device. Never type Aadhaar numbers, OTPs or PINs here; the app refuses them.
                    </span>
                  </div>
                  <div>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      rows={2}
                      placeholder="Add a note (no ID numbers)"
                      className="w-full rounded-lg border border-line px-3 py-2 text-[13.5px] focus:border-civic focus:outline-none focus:ring-2 focus:ring-civic/30"
                    />
                    <Button variant="secondary" className="mt-1.5 h-8" disabled={busy || note === c.notes} onClick={() => act({ action: 'note', text: note }, 'Note saved')}>
                      Save note
                    </Button>
                  </div>
                </div>
              </section>

              <section>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-[14px]">Preparation briefing</h3>
                  <Button variant="secondary" onClick={genBriefing} disabled={loadingAi}>
                    <Sparkles className={cx('size-4 text-civic', loadingAi && 'animate-pulse')} /> {briefing ? 'Regenerate' : 'Generate AI briefing'}
                  </Button>
                </div>
                {loadingAi && (
                  <div className="mt-3 space-y-2">
                    {[80, 95, 70].map((w) => (
                      <div key={w} className="h-3 animate-pulse rounded bg-slate-100" style={{ width: `${w}%` }} />
                    ))}
                  </div>
                )}
                {briefing && !loadingAi && (
                  <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 space-y-4 text-[13.5px]">
                    <div className="text-[11.5px] text-muted">
                      {briefing.source === 'bedrock' ? `Written by Amazon Bedrock · ${briefing.model}` : `Rule-based template${briefing.note ? ` (${briefing.note})` : ' (Bedrock not configured locally)'}`}
                    </div>
                    <p className="text-ink">{briefing.urgencySummary}</p>
                    <p className="font-semibold text-ink">
                      {briefing.recommendedPath} · <span className="font-normal">{briefing.recommendedPathHi}</span>
                    </p>
                    <div>
                      <div className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-muted">Keep ready</div>
                      <ul className="list-disc space-y-0.5 pl-5">
                        {briefing.schemeChecklist.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-muted">Winter biometric tips</div>
                      <ul className="list-disc space-y-0.5 pl-5">
                        {briefing.biometricTips.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2 rounded-lg border border-line p-3">
                      <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">What to say on arrival</div>
                      <p lang="hi" className="text-ink">{briefing.bilingualScript.hi}</p>
                      <p className="text-muted">{briefing.bilingualScript.en}</p>
                    </div>
                  </motion.div>
                )}
              </section>

              {c.history.length > 0 && (
                <section>
                  <h3 className="text-[14px]">History</h3>
                  <ol className="mt-2 space-y-1.5 border-l border-line pl-4">
                    {c.history
                      .slice()
                      .reverse()
                      .map((h) => (
                        <li key={h.at + h.text} className="text-[12.5px]">
                          <span className="num text-muted">{new Date(h.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span> <span className="text-ink">{h.text}</span>
                        </li>
                      ))}
                  </ol>
                </section>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
