import { Check, Copy, Download, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import {
  convertTomanToDisplayUnit,
  formatDelta,
  formatNumber,
  formatTehranTimeLocalized,
  getRateInDisplayUnit,
} from '@/lib/format';
import { t } from '@/lib/i18n';
import type { DisplayUnit, Lang, ParsedRate, Theme } from '@/types/market';

interface ShareRateCardModalProps {
  open: boolean;
  onClose: () => void;
  rate: ParsedRate | null;
  updatedTehran: string | null;
}

const CARD_PALETTES: Record<
  Theme,
  {
    canvasBg: string;
    panelBg: string;
    panelBorder: string;
    divider: string;
    accent: string;
    accentInk: string;
    textPrimary: string;
    textSecondary: string;
    up: string;
    down: string;
    flat: string;
  }
> = {
  dark: {
    canvasBg: '#0A0A0C',
    panelBg: '#121317',
    panelBorder: '#242731',
    divider: '#242731',
    accent: '#EAB308',
    accentInk: '#0A0A0C',
    textPrimary: '#F4F4F6',
    textSecondary: '#9CA3AF',
    up: '#34D399',
    down: '#F87171',
    flat: '#9CA3AF',
  },
  light: {
    canvasBg: '#F8F7F4',
    panelBg: '#FFFFFF',
    panelBorder: '#E2DFD7',
    divider: '#E2DFD7',
    accent: '#9A5B04',
    accentInk: '#FFFFFF',
    textPrimary: '#121214',
    textSecondary: '#57534E',
    up: '#047857',
    down: '#B91C1C',
    flat: '#57534E',
  },
};

function formatCardAmount(
  value: number | null,
  decimals: number,
  isUsd: boolean,
  suffixEn: string,
  suffixFa: string,
  lang: Lang,
): string {
  if (value === null) return '--';
  const formatted = formatNumber(value, lang, decimals);
  if (isUsd) {
    return lang === 'fa' ? `${formatted} دلار` : `$${formatted}`;
  }
  return `${formatted} ${lang === 'fa' ? suffixFa : suffixEn}`;
}

export function ShareRateCardModal({ open, onClose, rate, updatedTehran }: ShareRateCardModalProps) {
  const { lang, theme, unit, market } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const usdToman = market?.rates.USD?.toman ?? market?.rates.USDT?.toman ?? null;
  const effectiveUnit: DisplayUnit = rate?.unit === 'usd' ? 'usd' : unit;
  const heroDisp = rate ? getRateInDisplayUnit(rate, effectiveUnit, usdToman) : null;
  const heroPriceText = heroDisp
    ? formatCardAmount(
        heroDisp.value,
        heroDisp.decimals,
        effectiveUnit === 'usd',
        heroDisp.suffixEn,
        heroDisp.suffixFa,
        lang,
      )
    : '--';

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

    let cancelled = false;
    const palette = CARD_PALETTES[theme];

    const drawCard = () => {
      if (cancelled) return;
      const w = 1000;
      const h = 560;
      const exportScale = 3; // 3000x1680 PNG export for crisp social sharing & HiDPI displays
      const padX = 72;
      const isFa = lang === 'fa';
      const rightEdge = w - padX;
      const leftEdge = padX;
      const contentWidth = w - padX * 2;

      canvas.width = w * exportScale;
      canvas.height = h * exportScale;
      ctx.setTransform(exportScale, 0, 0, exportScale, 0, 0);

      // Reset canvas direction explicitly so page RTL never shifts LTR coords off-screen.
      ctx.direction = isFa ? 'rtl' : 'ltr';
      ctx.textBaseline = 'alphabetic';

      // Direction A canvas backdrop (Dark Obsidian Ink / Light Warm Paper)
      ctx.fillStyle = palette.canvasBg;
      ctx.fillRect(0, 0, w, h);

      // Outer architectural panel
      ctx.fillStyle = palette.panelBg;
      ctx.strokeStyle = palette.panelBorder;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(36, 36, w - 72, h - 72, 24);
      ctx.fill();
      ctx.stroke();

      const bodyFont = isFa
        ? 'Vazirmatn, Outfit, system-ui, sans-serif'
        : 'Outfit, Vazirmatn, system-ui, sans-serif';
      const numFont = isFa
        ? 'Vazirmatn, "JetBrains Mono", sans-serif'
        : '"JetBrains Mono", Vazirmatn, monospace';

      // Brand badge (original v1 pulse icon) + brand name
      const badgeSize = 36;
      const badgeX = isFa ? rightEdge - badgeSize : leftEdge;
      const badgeY = 66;
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeSize, badgeSize, 9);
      ctx.fill();

      ctx.save();
      ctx.translate(badgeX + 6, badgeY + 6);
      ctx.strokeStyle = palette.accentInk;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(22, 12);
      ctx.lineTo(18, 12);
      ctx.lineTo(15, 21);
      ctx.lineTo(9, 3);
      ctx.lineTo(6, 12);
      ctx.lineTo(2, 12);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = palette.accent;
      ctx.font = `bold 26px ${bodyFont}`;
      ctx.textAlign = isFa ? 'right' : 'left';
      ctx.fillText(isFa ? 'چند شد؟' : 'Chand Shod?', isFa ? badgeX - 14 : badgeX + badgeSize + 14, 93);

      // Timestamp on the opposite side (Persian digits in FA, LTR clock isolated)
      ctx.fillStyle = palette.textSecondary;
      ctx.font = `18px ${numFont}`;
      ctx.direction = isFa ? 'rtl' : 'ltr';
      ctx.textAlign = isFa ? 'left' : 'right';
      const localizedClock = formatTehranTimeLocalized(updatedTehran, lang);
      const stampText = updatedTehran
        ? isFa
          ? `\u2066${localizedClock}\u2069 تهران`
          : `${localizedClock} IRST`
        : isFa
          ? 'میانه زنده'
          : 'Live median';
      ctx.fillText(stampText, isFa ? leftEdge : rightEdge, 91);

      // Asset title
      ctx.direction = isFa ? 'rtl' : 'ltr';
      ctx.textAlign = isFa ? 'right' : 'left';
      ctx.fillStyle = palette.textPrimary;
      ctx.font = `bold 34px ${bodyFont}`;
      const assetTitle = isFa ? `${rate.name} (${rate.code})` : `${rate.code} · ${rate.name_en}`;
      ctx.fillText(assetTitle, isFa ? rightEdge : leftEdge, 168, contentWidth);

      // Main median price in user's selected unit
      ctx.fillStyle = palette.accent;
      ctx.font = `bold 58px ${numFont}`;
      ctx.fillText(heroPriceText, isFa ? rightEdge : leftEdge, 248, contentWidth);

      // Delta + measured gap before spread text (prevents collision for wide numbers/percentages)
      const delta = formatDelta(rate.change_percent, lang);
      ctx.fillStyle =
        delta.direction === 'down'
          ? palette.down
          : delta.direction === 'up'
            ? palette.up
            : palette.flat;
      ctx.font = `bold 22px ${numFont}`;
      const deltaWidth = ctx.measureText(delta.label).width;
      const startX = isFa ? rightEdge : leftEdge;
      ctx.fillText(delta.label, startX, 298);

      const srcCount = rate.consensus?.activeSourcesCount ?? rate.sources_count ?? 1;
      const minDisp = convertTomanToDisplayUnit(rate.consensus?.minToman, effectiveUnit, usdToman);
      const maxDisp = convertTomanToDisplayUnit(rate.consensus?.maxToman, effectiveUnit, usdToman);
      const hasRange = minDisp.value !== null && maxDisp.value !== null && minDisp.value !== maxDisp.value;
      const fmtBound = (val: number, dec: number) => {
        const s = formatNumber(val, lang, dec);
        return effectiveUnit === 'usd' && !isFa ? `$${s}` : s;
      };

      const spreadText =
        rate.consensus && hasRange && minDisp.value !== null && maxDisp.value !== null
          ? isFa
            ? `میانه ${formatNumber(srcCount, 'fa')} منبع · بازه ${fmtBound(minDisp.value, minDisp.decimals)} تا ${fmtBound(maxDisp.value, maxDisp.decimals)} (\u2066${rate.consensus.spreadPercent.toLocaleString('fa-IR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}٪\u2069)`
            : `Median of ${srcCount} ${srcCount === 1 ? 'source' : 'sources'} · Range ${fmtBound(minDisp.value, minDisp.decimals)} to ${fmtBound(maxDisp.value, maxDisp.decimals)} (${rate.consensus.spreadPercent.toFixed(2)}%)`
          : isFa
            ? `از ${formatNumber(srcCount, 'fa')} منبع فعال`
            : `From ${srcCount} active ${srcCount === 1 ? 'source' : 'sources'}`;
      ctx.fillStyle = palette.textSecondary;
      ctx.font = `18px ${bodyFont}`;
      const spreadX = isFa ? rightEdge - deltaWidth - 22 : leftEdge + deltaWidth + 22;
      const spreadMaxW = Math.max(120, contentWidth - deltaWidth - 22);
      ctx.fillText(spreadText, spreadX, 297, spreadMaxW);

      // Divider line
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(leftEdge, 336);
      ctx.lineTo(rightEdge, 336);
      ctx.stroke();

      // Top 4 non-outlier source rows
      const topQuotes = (rate.consensus?.quotes ?? []).filter((q) => !q.isOutlier).slice(0, 4);
      const unitSuffixEn = effectiveUnit === 'rial' ? 'Rial' : 'Toman';
      const unitSuffixFa = effectiveUnit === 'rial' ? 'ریال' : 'تومان';
      topQuotes.forEach((q, idx) => {
        const y = 382 + idx * 36;
        ctx.direction = isFa ? 'rtl' : 'ltr';
        ctx.textAlign = isFa ? 'right' : 'left';
        ctx.fillStyle = palette.textSecondary;
        ctx.font = `19px ${bodyFont}`;
        ctx.fillText(isFa ? q.sourceNameFa : q.sourceName, isFa ? rightEdge : leftEdge, y, contentWidth * 0.55);

        ctx.direction = isFa ? 'rtl' : 'ltr';
        ctx.textAlign = isFa ? 'left' : 'right';
        ctx.fillStyle = palette.textPrimary;
        ctx.font = `bold 19px ${numFont}`;
        let qVal = '--';
        if (effectiveUnit === 'usd' && q.usd !== null) {
          const dec = q.usd >= 100 ? 2 : q.usd >= 1 ? 4 : 6;
          qVal = formatCardAmount(q.usd, dec, true, 'USD', 'دلار', lang);
        } else if (q.toman !== null) {
          const converted = convertTomanToDisplayUnit(q.toman, effectiveUnit, usdToman);
          qVal = formatCardAmount(
            converted.value,
            converted.decimals,
            effectiveUnit === 'usd',
            unitSuffixEn,
            unitSuffixFa,
            lang,
          );
        } else if (q.usd !== null) {
          const dec = q.usd >= 100 ? 2 : q.usd >= 1 ? 4 : 6;
          qVal = formatCardAmount(q.usd, dec, true, 'USD', 'دلار', lang);
        }
        ctx.fillText(qVal, isFa ? leftEdge : rightEdge, y, contentWidth * 0.45);
      });
    };

    drawCard();
    if (document.fonts) {
      void Promise.allSettled([
        document.fonts.load('700 58px Vazirmatn'),
        document.fonts.load('700 58px "JetBrains Mono"'),
        document.fonts.load('700 34px Outfit'),
        document.fonts.ready,
      ]).then(drawCard);
    }

    return () => {
      cancelled = true;
    };
  }, [open, rate, updatedTehran, lang, theme, effectiveUnit, usdToman, heroPriceText]);

  if (!open || !rate) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const embedSymbols = Array.from(new Set([rate.code, 'USD', 'USDT', 'GERAM18', 'SEKEE'])).join(',');
  const embedParams = new URLSearchParams({
    symbols: embedSymbols,
    theme,
    lang,
  });
  if (unit !== 'toman') {
    embedParams.set('unit', unit);
  }
  const embedUrl = `${origin}/embed?${embedParams.toString().replace(/%2C/g, ',')}`;
  const embedSnippet = `<iframe src="${embedUrl}" width="100%" height="78" style="border:0;border-radius:12px;overflow:hidden;" loading="lazy"></iframe>`;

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
      <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-2xl">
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

        <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <canvas
            ref={canvasRef}
            width={3000}
            height={1680}
            dir="ltr"
            className="w-full h-auto block"
            aria-label={`Rate card preview for ${rate.code}: ${heroPriceText}`}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="embed-code-box" className="block text-xs font-medium text-[var(--text-secondary)]">
            {t(lang, 'shareEmbedLabel')}
          </label>
          <textarea
            id="embed-code-box"
            readOnly
            rows={4}
            value={embedSnippet}
            dir="ltr"
            className="w-full min-h-[96px] p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs leading-relaxed font-mono-tabular text-[var(--text-primary)] resize-none"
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
