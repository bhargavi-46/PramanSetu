import { useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Download, MessageCircle, Phone, Printer, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n';
import { useApp } from '../state';
import { badgeFor, HELPLINE } from '../utils/risk';
import { whatsappUrl } from '../utils/text';
import { shareTextFor } from './CaseDrawer';
import { Button, CloseButton, Modal } from './ui';

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => !/^(postman|ippb)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}

export function TrustPassModal() {
  const { passCaseId, openPass, cases, batches, role } = useApp();
  const { t, tx } = useI18n();
  const qrRef = useRef<HTMLCanvasElement>(null);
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
  const qrText = `PRAMANSETU TRUST PASS | ${c.id} | ${badge ?? 'unassigned'} | ${visitWindow}`;

  const downloadPng = async () => {
    await document.fonts.ready;
    const W = 720, H = 1060;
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
    g.fillStyle = '#FBF8F3';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#0F5E59';
    g.fillRect(0, 0, W, 150);
    g.fillStyle = '#fff';
    g.font = font(700, 34);
    g.fillText('PramanSetu', 40, 64);
    g.font = font(600, 24);
    g.fillText(t('tp.title'), 40, 108);
    g.fillStyle = '#10212B';
    g.font = font(700, 30);
    g.fillText(t('tp.for', { name: c.name }), 40, 210);
    g.font = font(500, 20);
    g.fillStyle = '#4B5B63';
    g.fillText(`${c.id} · ${tx(`district.${c.district}`)} ${c.wardPin}`, 40, 244);
    // code
    g.fillStyle = '#FDF3E3';
    g.fillRect(40, 280, W - 80, 170);
    g.fillStyle = '#D97706';
    g.font = font(700, 22);
    g.fillText(t('tp.code'), 64, 322);
    g.font = '700 96px "JetBrains Mono", monospace';
    g.fillText(c.safetyCode!.split('').join(' '), 64, 420);
    // visitor
    g.fillStyle = '#10212B';
    g.font = font(700, 22);
    g.fillText(t('tp.visitor'), 40, 500);
    g.font = font(600, 26);
    g.fillText(agent ?? t('tp.pending'), 40, 540);
    g.font = font(500, 20);
    g.fillStyle = '#4B5B63';
    g.fillText(`${t('tp.agent')}${badge ? ` · ${t('tp.badge', { id: badge })}` : ''}`, 40, 572);
    g.fillText(`${t('tp.window')}: ${visitWindow}`, 40, 604);
    // warning
    g.fillStyle = '#FDECEC';
    g.fillRect(40, 640, W - 80, 190);
    g.fillStyle = '#B91C1C';
    g.font = font(700, 22);
    g.fillText(t('tp.warnTitle'), 64, 680);
    g.font = font(500, 20);
    wrap(t('tp.warn', { code: c.safetyCode! }), 64, 714, W - 128, 28);
    // qr + helpline
    if (qrRef.current) g.drawImage(qrRef.current, 40, 860, 160, 160);
    g.fillStyle = '#10212B';
    g.font = font(600, 20);
    g.fillText(t('tp.scan'), 226, 900);
    g.fillText(`${t('tp.helpline')}: ${HELPLINE}`, 226, 940);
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
            <div className="text-[0.86rem]"><span className="font-semibold">{t('tp.window')}:</span> <span className="num">{visitWindow}</span></div>
            <div className="rounded-2xl border border-crit/20 bg-crit-soft p-4 text-crit">
              <div className="mb-1 flex items-center gap-1.5 font-bold"><ShieldAlert size={17} /> {t('tp.warnTitle')}</div>
              <p className="text-[0.88rem] leading-relaxed">{t('tp.warn', { code: c.safetyCode })}</p>
            </div>
            <div className="flex items-center gap-4">
              <QRCodeCanvas ref={qrRef} value={qrText} size={104} marginSize={1} />
              <div className="space-y-1 text-[0.82rem]">
                <div className="text-muted">{t('tp.scan')}</div>
                <div className="flex items-center gap-1.5 font-semibold"><Phone size={14} /> {t('tp.helpline')}: {HELPLINE}</div>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Button variant="outline" size="sm" onClick={downloadPng}><Download size={15} /> {t('tp.download')}</Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer size={15} /> {t('tp.print')}</Button>
          <a href={whatsappUrl(shareTextFor(c, c.lang))} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#128C7E] px-3 py-1.5 text-[0.8rem] font-semibold text-white">
            <MessageCircle size={15} /> WhatsApp
          </a>
        </div>
      </div>
    </Modal>
  );
}
