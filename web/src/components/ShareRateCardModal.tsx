import { Check, Copy, Download, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { formatDelta, formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { ParsedRate } from '@/types/market';

interface ShareRateCardModalProps {
  open: boolean;
  onClose: () => void;
  rate: ParsedRate | null;
  updatedTehran: string | null;
}

export function ShareRateCardModal({ open, onClose, rate, updatedTehran }: ShareRateCardModalProps) {
  const { lang } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !rate || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 1000;
    const h = 540;
    canvas.width = w;
    canvas.height = h;

    // Warm obsidian Direction A canvas
    ctx.fillStyle = '#0A0A0C';
    ctx.fillRect(0, 0, w, h);

    // Outer architectural panel
    ctx.fillStyle = '#121317';
    ctx.strokeStyle = '#242731';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(36, 36, w - 72, h - 72, 24);
    ctx.fill();
    ctx.stroke();

    // Header
    ctx.fillStyle = '#EAB308';
    ctx.font = 'bold 26px Outfit, Vazirmatn, system-ui, sans-serif';
    ctx.fillText('Chand Shod?', 72, 92);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = '18px "JetBrains Mono", monospace';
    ctx.fillText(updatedTehran ? `${updatedTehran} IRST` : 'Live median', 640, 90);

    // Asset title
    ctx.fillStyle = '#F4F4F6';
    ctx.font = 'bold 34px Outfit, Vazirmatn, system-ui, sans-serif';
    ctx.fillText(`${rate.code} · ${rate.name_en}`, 72, 165);

    // Main median price
    const primaryVal = rate.toman !== null ? `${rate.toman.toLocaleString('en-US')} Toman` : `$${rate.usd ?? '--'}`;
    ctx.fillStyle = '#EAB308';
    ctx.font = 'bold 64px "JetBrains Mono", monospace';
    ctx.fillText(primaryVal, 72, 248);

    // Delta & spread
    const delta = formatDelta(rate.change_percent, 'en');
    ctx.fillStyle = delta.direction === 'down' ? '#F87171' : '#34D399';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.fillText(delta.label, 72, 294);

    const srcCount = rate.consensus?.activeSourcesCount ?? rate.sources_count ?? 1;
    const spreadText =
      rate.consensus && rate.consensus.minToman && rate.consensus.maxToman
        ? `Median of ${srcCount} sources · Range ${rate.consensus.minToman.toLocaleString('en-US')} to ${rate.consensus.maxToman.toLocaleString('en-US')} (${rate.consensus.spreadPercent}%)`
        : `From ${srcCount} active source(s)`;
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '18px Outfit, Vazirmatn, system-ui, sans-serif';
    ctx.fillText(spreadText, 220, 293);

    // Top 4 individual source rows
    const topQuotes = (rate.consensus?.quotes ?? []).filter((q) => !q.isOutlier).slice(0, 4);
    ctx.strokeStyle = '#242731';
    ctx.beginPath();
    ctx.moveTo(72, 330);
    ctx.lineTo(w - 72, 330);
    ctx.stroke();

    topQuotes.forEach((q, idx) => {
      const y = 372 + idx * 32;
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '18px Outfit, Vazirmatn, system-ui, sans-serif';
      ctx.fillText(q.sourceName, 72, y);

      ctx.fillStyle = '#F4F4F6';
      ctx.font = 'bold 18px "JetBrains Mono", monospace';
      const qVal = q.toman !== null ? `${q.toman.toLocaleString('en-US')} Toman` : `$${q.usd ?? '--'}`;
      ctx.fillText(qVal, 620, y);
    });
  }, [open, rate, updatedTehran]);

  if (!open || !rate) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const embedSnippet = `<iframe src="${origin}/embed?symbols=${rate.code},USD,USDT,GERAM18,SEKEE&theme=dark&lang=${lang}" width="100%" height="78" style="border:0;border-radius:12px;overflow:hidden;" loading="lazy"></iframe>`;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `chand-shod-${rate.code.toLowerCase()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleCopyEmbed = async () => {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopiedEmbed(true);
      setTimeout(() => setCopiedEmbed(false), 2000);
    } catch {}
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 id="share-modal-title" className="text-base font-bold text-[var(--text-primary)]">
            {t(lang, 'shareModalTitle')} ({rate.code})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[#0A0A0C]">
          <canvas
            ref={canvasRef}
            width={1000}
            height={540}
            className="w-full h-auto block"
            aria-label={`Rate card preview for ${rate.code}: ${formatNumber(rate.toman, lang)}`}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="embed-code-box" className="block text-xs font-medium text-[var(--text-secondary)]">
            {t(lang, 'shareEmbedLabel')}
          </label>
          <textarea
            id="embed-code-box"
            readOnly
            rows={2}
            value={embedSnippet}
            dir="ltr"
            className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-mono-tabular text-[var(--text-primary)] resize-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleCopyEmbed}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2"
          >
            {copiedEmbed ? <Check className="w-4 h-4 text-[var(--up)]" /> : <Copy className="w-4 h-4" />}
            <span>{copiedEmbed ? t(lang, 'copied') : t(lang, 'copyEmbed')}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{t(lang, 'downloadPng')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
