import { useEffect, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Building2, CalendarClock, Download, Info, MessageCircle, Phone, Printer, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useApp } from '../state';
import { badgeFor, HELPLINE } from '../utils/risk';
import { whatsappUrl } from '../utils/text';
import { shareTextFor } from './CaseDrawer';
import { Button, CloseButton, Modal, cx } from './ui';

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => !/^(postman|ippb)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}

export function TrustPassModal() {
  const { passCaseId, openPass, cases, batches, role, run } = useApp();
  const { t, tx, lang } = useI18n();
  const qrRef = useRef<HTMLCanvasElement>(null);
  const [sure, setSure] = useState(false);
  useEffect(() => setSure(false), [passCaseId]);
  const c = cases.find((x) => x.id === passCaseId);
  if (!passCaseId) return null;

  const close = () => openPass(null);
  if (!c || role !== 'coordinator' || !c.safetyCode) {
    return (
      <Modal open onClose={close} label={t('tp.title')}>
        <div className="flex items-center justify-between gap-3 p-6">
          <p>{t('tp.coordOnly')}</p>
          <CloseButton onClick={close} />
        </div>
      </Modal>
    );
  }

  const batch = batches.find((b) => b.id === c.batchId);
  const agent = batch?.claimedBy ?? null;
  const badge = agent ? badgeFor(agent, c.district) : null;
  const visitWindow = c.slot ? `${c.slot} · 11:30–14:30` : '11:30–14:30';
  // The pass is valid only on the day the round was claimed, inside the visit window.
  const claimedAt = c.batchId ? [...c.history].reverse().find((h) => h.event === 'claimed')?.at ?? batch?.claimedAt ?? null : null;
  // A round claimed after today's window closes is tomorrow's round.
  const visitDay = claimedAt ? new Date(claimedAt) : null;
  if (visitDay && visitDay.getHours() * 60 + visitDay.getMinutes() > 14 * 60 + 30) visitDay.setDate(visitDay.getDate() + 1);
  const expiresAt = visitDay ? new Date(visitDay.getFullYear(), visitDay.getMonth(), visitDay.getDate(), 14, 30) : null;
  const expired = !!expiresAt && Date.now() > expiresAt.getTime();
  const dayText = visitDay ? new Intl.DateTimeFormat(`${lang}-IN`, { weekday: 'short', day: 'numeric', month: 'short' }).format(visitDay) : '';
  const validity = !visitDay ? t('tp.validPending') : expired ? t('tp.expired') : t('tp.validDay', { date: dayText, window: '11:30–14:30' });
  const qrText = `PRAMANSETU TRUST PASS | ${c.id} | ${badge ?? 'unassigned'} | ${visitWindow} | ${visitDay ? visitDay.toISOString().slice(0, 10) : 'not scheduled'}`;
  const cancelVisit = async () => {
    if (!sure) return setSure(true);
    setSure(false);
    await run(() => api(`/api/cases/${c.id}`, { method: 'PATCH', json: { action: 'cancelVisit' } }), t('tp.cancelled'));
  };

  const downloadPng = async () => {
    await document.fonts.ready;
    const W = 720, H = 1150;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d')!;
    const font = (w: number, s: number) => `${w} ${s}px "Plus Jakarta Sans","Noto Sans Telugu","Noto Sans Devanagari","Noto Sans Tamil","Noto Sans Kannada","Noto Sans Bengali",sans-serif`;
    const wrap = (text: string, x: number, y: number, max: number, lh: number) => {
      let line = '';
      for (const word of text.split(' ')) {
        const test = line ? `${line} ${word}` : word;
        if (g.measureText(test).width > max && line) {
          g.fillText(line, x, y);
          y += lh;
          line = word;
        } else line = test;
      }
      g.fillText(line, x, y);
      return y + lh;
    };
    g.fillStyle = '#F6F7F6';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#0D5C55';
    g.fillRect(0, 0, W, 150);
    g.fillStyle = '#fff';
    g.font = font(700, 34);
    g.fillText('PramanSetu', 40, 64);
    g.font = font(600, 24);
    g.fillText(t('tp.title'), 40, 108);
    g.fillStyle = '#102026';
    g.font = font(700, 30);
    g.fillText(t('tp.for', { name: c.name }), 40, 210);
    g.font = font(500, 20);
    g.fillStyle = '#4B5B63';
    g.fillText(`${c.id} · ${tx(`district.${c.district}`)} ${c.wardPin}`, 40, 244);
    // code
    g.fillStyle = '#FDF3E3';
    g.fillRect(40, 280, W - 80, 170);
    g.fillStyle = '#C2641A';
    g.font = font(700, 22);
    g.fillText(t('tp.code'), 64, 322);
    g.font = '700 96px "JetBrains Mono", monospace';
    g.fillText(c.safetyCode!.split('').join(' '), 64, 420);
    // visitor
    g.fillStyle = '#102026';
    g.font = font(700, 22);
    g.fillText(t('tp.visitor'), 40, 500);
    g.font = font(600, 26);
    g.fillText(agent ?? t('tp.pending'), 40, 540);
    g.font = font(500, 20);
    g.fillStyle = '#4B5B63';
    g.fillText(`${t('tp.agent')}${badge ? ` · ${t('tp.badge', { id: badge })}` : ''}`, 40, 572);
    g.fillText(`${t('tp.window')}: ${visitWindow}`, 40, 604);
    g.fillText(`${t('tp.agency')}: ${t('tp.agencyName')}`, 40, 636);
    g.fillStyle = expired || !visitDay ? '#B42318' : '#0D5C55';
    g.font = font(700, 20);
    g.fillText(`${t('tp.validFor')}: ${validity}`, 40, 668);
    // warning
    g.fillStyle = '#FDECEC';
    g.fillRect(40, 700, W - 80, 190);
    g.fillStyle = '#B42318';
    g.font = font(700, 22);
    g.fillText(t('tp.warnTitle'), 64, 740);
    g.font = font(500, 20);
    wrap(t('tp.warn', { code: c.safetyCode! }), 64, 774, W - 128, 28);
    // qr + helpline
    if (qrRef.current) g.drawImage(qrRef.current, 40, 920, 160, 160);
    g.fillStyle = '#102026';
    g.font = font(600, 20);
    g.fillText(t('tp.scan'), 226, 960);
    g.fillText(t('tp.check'), 226, 1000);
    g.font = font(700, 22);
    g.fillText(HELPLINE, 226, 1034);
    g.font = font(500, 16);
    g.fillStyle = '#4B5B63';
    g.fillText(t('tp.demo'), 40, 1120);
    const a = document.createElement('a');
    a.href = cv.toDataURL('image/png');
    a.download = `TrustPass-${c.id}.png`;
    a.click();
  };

  return (
    <Modal open onClose={close} label={t('tp.title')}>
      <div className="p-4 sm:p-5">
        <div className="mb-3 flex justify-end">
          <CloseButton onClick={close} />
        </div>
        <div className="print-area overflow-hidden rounded-3xl border border-line bg-canvas shadow-lg">
          <div className="bg-teal px-5 py-4 text-white">
            <div className="flex items-center gap-2 font-display text-lg font-semibold"><ShieldCheck size={20} /> PramanSetu</div>
            <div className="text-[0.92rem] opacity-90">{t('tp.title')}</div>
          </div>
          <div className="space-y-4 p-5">
            <div>
              <div className="text-xl font-bold">{t('tp.for', { name: c.name })}</div>
              <div className="num text-[0.8rem] text-muted">{c.id} · {tx(`district.${c.district}`)} {c.wardPin}</div>
            </div>
            <div className="rounded-2xl bg-saffron-soft p-4">
              <div className="text-[0.78rem] font-bold uppercase tracking-wide text-saffron">{t('tp.code')}</div>
              <div className="num text-5xl font-bold tracking-[0.3em] text-saffron">{c.safetyCode}</div>
            </div>
            <div className="flex items-center gap-3">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-teal text-lg font-bold text-white">{agent ? initials(agent) : '?'}</div>
              <div className="min-w-0">
                <div className="text-[0.74rem] font-semibold text-muted">{t('tp.visitor')}</div>
                <div className="font-bold">{agent ?? t('tp.pending')}</div>
                <div className="text-[0.8rem] text-muted">{t('tp.agent')}{badge && <> · <span className="num">{t('tp.badge', { id: badge })}</span></>}</div>
              </div>
            </div>
            <dl className="grid gap-2 rounded-2xl border border-line bg-card p-3 text-[0.84rem]">
              <div className="flex items-start gap-2">
                <Building2 size={16} className="mt-0.5 shrink-0 text-teal" />
                <div><dt className="text-[0.72rem] font-semibold text-muted">{t('tp.agency')}</dt><dd className="font-semibold">{t('tp.agencyName')}</dd></div>
              </div>
              <div className="flex items-start gap-2">
                <CalendarClock size={16} className="mt-0.5 shrink-0 text-teal" />
                <div>
                  <dt className="text-[0.72rem] font-semibold text-muted">{t('tp.window')}</dt>
                  <dd className="num font-semibold">{visitWindow}</dd>
                  <dd className={cx('mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[0.74rem] font-bold', expired || !visitDay ? 'bg-crit-soft text-crit' : 'bg-ok-soft text-ok')}>
                    {t('tp.validFor')}: {validity}
                  </dd>
                </div>
              </div>
            </dl>
            <div className="rounded-2xl border border-crit/20 bg-crit-soft p-4 text-crit">
              <div className="mb-1 flex items-center gap-1.5 font-bold"><ShieldAlert size={17} /> {t('tp.warnTitle')}</div>
              <p className="text-[0.88rem] leading-relaxed">{t('tp.warn', { code: c.safetyCode })}</p>
            </div>
            <div className="flex items-center gap-4">
              <QRCodeCanvas ref={qrRef} value={qrText} size={104} marginSize={1} />
              <div className="space-y-1 text-[0.82rem]">
                <div className="text-muted">{t('tp.scan')}</div>
                <div className="font-semibold">{t('tp.check')}</div>
                <a href="tel:14567" className="inline-flex items-center gap-1.5 rounded-lg bg-teal px-2.5 py-1 font-bold text-white"><Phone size={14} /> {HELPLINE}</a>
                <div className="text-[0.72rem] text-muted">{t('tp.helpline')}</div>
              </div>
            </div>
            <p className="flex items-start gap-1.5 text-[0.72rem] text-muted"><Info size={13} className="mt-0.5 shrink-0" /> {t('tp.demo')}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Button variant="outline" size="sm" onClick={downloadPng}><Download size={15} /> {t('tp.download')}</Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer size={15} /> {t('tp.print')}</Button>
          <a href={whatsappUrl(shareTextFor(c, c.lang))} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#128C7E] px-3 py-1.5 text-[0.8rem] font-semibold text-white">
            <MessageCircle size={15} /> WhatsApp
          </a>
        </div>
        {c.status !== 'verified' && (
          <div className="mt-3 border-t border-line pt-3">
            {sure && <p role="alert" className="mb-2 text-[0.8rem] font-medium text-crit">{t('tp.cancelSure')}</p>}
            <Button variant="ghost" size="sm" className="w-full text-crit" onClick={cancelVisit}>
              <XCircle size={15} /> {t('tp.cancel')}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
