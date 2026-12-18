import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api, type Health } from '../api';
import { cx } from '../components/ui';

const FLOW: { title: string; aws: string; text: string }[][] = [
  [
    { title: 'Caregiver & coordinator web app', aws: 'AWS Amplify Hosting', text: 'React app served from Amplify, built from the GitHub repo.' },
    { title: 'Praman Saathi keypad line', aws: 'Amazon Polly', text: 'Neural voice Kajal speaks every IVR prompt in Hindi or Indian English.' },
  ],
  [{ title: 'PramanSetu API', aws: 'Amazon API Gateway (HTTP API) → AWS Lambda', text: 'One Node.js 22 function: queue, scoring, IVR intake, routes, role checks, privacy guard.' }],
  [
    { title: 'Cases, districts, claimed rounds', aws: 'Amazon DynamoDB', text: 'Single table, on-demand billing.' },
    { title: 'Preparation briefings', aws: 'Amazon Bedrock (Converse API)', text: 'Bilingual checklist and arrival script. No ID numbers are ever sent.' },
    { title: '05:00 IST cold-wave refresh', aws: 'Amazon EventBridge Scheduler → Lambda', text: "Pulls tonight's minimum temperature per district and re-ranks the queue." },
  ],
];

export default function AwsView() {
  const [h, setH] = useState<Health | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    api<Health>('/api/health')
      .then(setH)
      .catch(() => setErr(true));
  }, []);

  const live = [
    { k: 'Data store', v: h?.store === 'dynamodb' ? 'Amazon DynamoDB' : 'In-memory (local dev)', on: h?.store === 'dynamodb' },
    { k: 'AI briefings', v: h?.ai === 'bedrock' ? `Amazon Bedrock · ${h.model}` : 'Rule-based template (local dev)', on: h?.ai === 'bedrock' },
    { k: 'IVR voice', v: h?.tts === 'polly' ? 'Amazon Polly · Kajal (neural)' : 'Browser speech (local dev)', on: h?.tts === 'polly' },
    { k: 'Region', v: h?.region ?? '…', on: !!h && h.region !== 'local' },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 lg:px-6">
      <h1 className="text-[24px] leading-tight">Runs on AWS</h1>
      <p className="mt-1 max-w-2xl text-[13.5px] text-muted">Serverless end to end, deployed with one AWS SAM template. This panel reads the live API, so it shows exactly which services are answering right now.</p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {live.map((x) => (
          <div key={x.k} className="rounded-xl border border-line bg-white p-4">
            <div className="text-[12px] font-semibold text-muted">{x.k}</div>
            <div className={cx('mt-1 text-[14px] font-semibold', x.on ? 'text-ok' : 'text-ink')}>{err ? 'API unreachable' : x.v}</div>
            <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-muted">
              <span className={cx('size-1.5 rounded-full', x.on ? 'bg-ok' : 'bg-slate-300')} /> {x.on ? 'Live on AWS' : 'Local fallback'}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 space-y-3">
        {FLOW.map((row, i) => (
          <div key={i}>
            {i > 0 && <div className="mx-auto mb-3 h-6 w-px bg-line" />}
            <div className={cx('grid gap-3', row.length === 1 ? 'grid-cols-1' : row.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}>
              {row.map((b, j) => (
                <motion.div key={b.title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: (i * 2 + j) * 0.06 }} className="rounded-xl border border-line bg-white p-4">
                  <div className="text-[12px] font-semibold text-[#C2410C]">{b.aws}</div>
                  <div className="mt-0.5 font-semibold text-ink">{b.title}</div>
                  <div className="mt-1 text-[12.5px] text-muted">{b.text}</div>
                </motion.div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-xl border border-line bg-white p-5 text-[13.5px]">
        <h2 className="text-[16px]">Guardrails built in</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          <li>The API refuses anything that looks like an Aadhaar number, OTP, PIN or account number, before it is stored or sent to the model.</li>
          <li>Role checks run on the server: volunteers refer and escalate; only authorized agents claim rounds and record a certificate.</li>
          <li>PramanSetu never generates the Digital Life Certificate. Authorized IPPB agents do that on their own devices; we plan the visit and record the outcome.</li>
          <li>Every urgency score lists its reasons. No black box decides who gets help first.</li>
        </ul>
      </div>
    </div>
  );
}
