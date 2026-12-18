import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, MapPin, Sun } from 'lucide-react';
import { api, type Batch, type Role } from '../api';
import type { Data, Notify } from '../App';
import { BandText, Button, cx, inputCls, StatusText } from '../components/ui';

export default function RoutesView({ role, reload, notify, onOpen, dataVersion }: { role: Role; reload: () => Promise<void>; notify: Notify; onOpen: (id: string) => void; dataVersion: Data | null }) {
  const [batches, setBatches] = useState<Batch[] | null>(null);
  const [agent, setAgent] = useState('Postman Ravi Kumar (IPPB)');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<{ batches: Batch[] }>('/api/batches')
      .then((r) => setBatches(r.batches))
      .catch((e) => notify('err', (e as Error).message));
  }, [dataVersion, notify]);

  const claim = async (b: Batch) => {
    setBusy(b.id);
    try {
      await api(`/api/batches/${b.id}/claim`, { method: 'POST', body: { agent } });
      notify('ok', `Round ${b.id} claimed: ${b.stops.length} visits between 11:30 and 14:30`);
      await reload();
    } catch (e) {
      notify('err', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const verify = async (caseId: string, name: string) => {
    setBusy(caseId);
    try {
      await api(`/api/cases/${caseId}`, { method: 'PATCH', body: { action: 'verify' } });
      notify('ok', `DLC recorded for ${name}. Pension can resume.`);
      await reload();
    } catch (e) {
      notify('err', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] leading-tight">Doorstep Routes</h1>
          <p className="mt-1 max-w-2xl text-[13.5px] text-muted">
            Doorstep visits are grouped by ward pin code into afternoon rounds of up to 6 homes, most urgent first. Agents visit between 11:30 and 14:30, the warmest hours, never at dawn.
          </p>
        </div>
        {role === 'agent' && (
          <label className="block w-64">
            <span className="mb-1 block text-[12px] font-semibold text-muted">Claiming as</span>
            <input className={inputCls} value={agent} onChange={(e) => setAgent(e.target.value)} />
          </label>
        )}
      </div>

      {role !== 'agent' && (
        <div className="mb-4 rounded-lg border border-line bg-white px-4 py-3 text-[13px] text-muted">
          Switch to <span className="font-semibold text-ink">Authorized Agent</span> (top right) to claim a round and record verifications. Coordinators fill these rounds by assigning <span className="font-semibold text-ink">IPPB doorstep</span> in the Rescue Queue.
        </div>
      )}

      {!batches && <div className="p-8 text-center text-muted">Building today's rounds…</div>}
      {batches?.length === 0 && (
        <div className="rounded-xl border border-dashed border-line bg-white p-10 text-center text-muted">
          No doorstep visits queued yet. In the Rescue Queue, open a case and assign <span className="font-semibold text-ink">IPPB doorstep</span>.
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <AnimatePresence>
          {batches?.map((b) => {
            const done = b.stops.filter((s) => s.status === 'Verified').length;
            return (
              <motion.div key={b.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl border border-line bg-white">
                <div className="flex items-start gap-3 border-b border-line p-4">
                  <div className="min-w-0 flex-1">
                    <div className="num text-[13px] font-semibold text-civic">{b.id}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[13px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" /> {b.districtName} · <span className="num">{b.wardPin}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Sun className="size-3.5 text-amber" /> {b.window}
                      </span>
                    </div>
                    <div className="mt-1 text-[12.5px]">
                      {b.claimedBy ? (
                        <span className="text-ink">
                          Claimed by <span className="font-semibold">{b.claimedBy}</span> · <span className="num">{done}/{b.stops.length}</span> verified
                        </span>
                      ) : (
                        <span className="font-semibold text-amber">Unclaimed · {b.stops.length} homes</span>
                      )}
                    </div>
                  </div>
                  {role === 'agent' && !b.claimedBy && (
                    <Button onClick={() => claim(b)} disabled={!!busy}>
                      Claim round
                    </Button>
                  )}
                </div>
                {b.claimedBy && (
                  <div className="h-1 bg-slate-100">
                    <motion.div className="h-full bg-ok" initial={false} animate={{ width: `${(done / b.stops.length) * 100}%` }} />
                  </div>
                )}
                <ol>
                  {b.stops.map((s) => (
                    <li key={s.caseId} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                      <span className="num flex w-12 items-center gap-1 text-[12.5px] text-muted">
                        <Clock className="size-3" />
                        {s.slot}
                      </span>
                      <button onClick={() => onOpen(s.caseId)} className="min-w-0 flex-1 text-left hover:underline">
                        <span className="font-semibold text-ink">{s.name}</span> <span className="num text-[12.5px] text-muted">{s.age}</span>
                        <span className="block text-[12px] text-muted">{s.biometricStatus}</span>
                      </button>
                      <span className="hidden sm:block">
                        <BandText band={s.band} score={s.score} />
                      </span>
                      {s.status === 'Verified' ? (
                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-ok">
                          <CheckCircle2 className="size-4" /> Verified
                        </span>
                      ) : role === 'agent' && b.claimedBy ? (
                        <Button variant="ok" className={cx('h-8 px-2.5 text-[12.5px]')} disabled={!!busy} onClick={() => verify(s.caseId, s.name)}>
                          DLC done
                        </Button>
                      ) : (
                        <StatusText status={s.status} />
                      )}
                    </li>
                  ))}
                </ol>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <p className="mt-4 text-[12px] text-muted">The certificate itself is generated on the agent's authorized IPPB device. PramanSetu only plans the visit and records the outcome.</p>
    </div>
  );
}
