import React, { useEffect, useRef, useState } from 'react';
import type {
  AQLPlanResult,
  FishboneBranchKey,
  FishboneData,
  ParetoResult,
  SMEDResult,
} from '../analysis/qualityEngineering';
import { getChartPalette, useResolvedTheme } from '../hooks/useTheme';

function setupCanvas(canvas: HTMLCanvasElement, height: number) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(320, Math.floor(rect.width));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

function useContainerResize(ref: React.RefObject<HTMLCanvasElement | null>) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setTick((t) => t + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return tick;
}

/* ==================== 1. AQL Operating Characteristic (OC) Curve ==================== */

export const OCCurveCanvas: React.FC<{
  result: AQLPlanResult;
  lang: 'zh' | 'en';
  height?: number;
}> = ({ result, lang, height = 270 }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const theme = useResolvedTheme();
  const resizeTick = useContainerResize(ref);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const { ctx, width } = setupCanvas(canvas, height);
    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const pad = { top: 34, right: 24, bottom: 38, left: 52 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxX = result.ocCurve[result.ocCurve.length - 1]?.defectPct || 10;
    const xOf = (d: number) => pad.left + (d / maxX) * plotW;
    const yOf = (pa: number) => pad.top + (1 - pa / 100) * plotH;

    // Grid & Y labels (0% .. 100%)
    ctx.font = '11px Inter, system-ui, sans-serif';
    for (let p = 0; p <= 100; p += 20) {
      const y = yOf(p);
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();

      ctx.fillStyle = pal.textMuted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${p}%`, pad.left - 8, y);
    }

    // X ticks
    const xTicks = 5;
    for (let i = 0; i <= xTicks; i++) {
      const val = (maxX * i) / xTicks;
      const x = xOf(val);
      ctx.fillStyle = pal.textMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${val.toFixed(1)}%`, x, pad.top + plotH + 8);
    }

    // Area fill under OC curve
    ctx.beginPath();
    result.ocCurve.forEach((pt, idx) => {
      const x = xOf(pt.defectPct);
      const y = yOf(pt.paPct);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(xOf(maxX), yOf(0));
    ctx.lineTo(xOf(0), yOf(0));
    ctx.closePath();
    ctx.fillStyle = pal.isLight ? 'rgba(59, 96, 204, 0.10)' : 'rgba(79, 115, 220, 0.12)';
    ctx.fill();

    // OC curve stroke
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    result.ocCurve.forEach((pt, idx) => {
      const x = xOf(pt.defectPct);
      const y = yOf(pt.paPct);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // AQL reference marker
    const aqlX = xOf(result.aql);
    const aqlY = yOf(result.paAtAqlPct);
    ctx.strokeStyle = pal.ok;
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(aqlX, pad.top);
    ctx.lineTo(aqlX, pad.top + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = pal.ok;
    ctx.beginPath();
    ctx.arc(aqlX, aqlY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // LTPD (Pa = 10%) reference marker
    const ltpdX = xOf(Math.min(maxX, result.ltpdPct));
    const ltpdY = yOf(10);
    ctx.strokeStyle = pal.warn;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(ltpdX, pad.top);
    ctx.lineTo(ltpdX, pad.top + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = pal.warn;
    ctx.beginPath();
    ctx.arc(ltpdX, ltpdY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Top-right clean legend badges (collision-free)
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const title =
      lang === 'zh'
        ? `抽样特性曲线 (OC Curve · n=${result.sampleSize}, Ac=${result.ac}, Re=${result.re})`
        : `OC Curve (n=${result.sampleSize}, Ac=${result.ac}, Re=${result.re})`;
    ctx.fillStyle = pal.textPrimary;
    ctx.fillText(title, pad.left, 16);

    ctx.textAlign = 'right';
    ctx.fillStyle = pal.ok;
    ctx.fillText(`● AQL ${result.aql}% (Pa ${result.paAtAqlPct}%)`, width - pad.right - 150, 16);
    ctx.fillStyle = pal.warnBright;
    ctx.fillText(`● LTPD ${result.ltpdPct}% (Pa 10%)`, width - pad.right, 16);

    // Axis title
    ctx.fillStyle = pal.textMuted;
    ctx.textAlign = 'center';
    ctx.fillText(
      lang === 'zh' ? '批不良率 (%)' : 'Lot Defect Rate (%)',
      pad.left + plotW / 2,
      height - 9,
    );
  }, [result, lang, height, resizeTick, theme]);

  return <canvas ref={ref} style={{ height }} className="w-full rounded-lg border border-[#2A2A2A]" />;
};

/* ==================== 2. Pareto 80/20 Combined Bar + Cumulative Line ==================== */

export const ParetoChartCanvas: React.FC<{
  result: ParetoResult;
  lang: 'zh' | 'en';
  height?: number;
}> = ({ result, lang, height = 280 }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const theme = useResolvedTheme();
  const resizeTick = useContainerResize(ref);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const { ctx, width } = setupCanvas(canvas, height);
    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const pad = { top: 36, right: 48, bottom: 52, left: 48 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const rows = result.rows;
    const maxCount = Math.max(...rows.map((r) => r.count), 1) * 1.12;
    const yLeft = (cnt: number) => pad.top + (1 - cnt / maxCount) * plotH;
    const yRight = (pct: number) => pad.top + (1 - pct / 100) * plotH;

    // Horizontal grid & right % axis
    ctx.font = '10.5px Inter, system-ui, sans-serif';
    for (let pct = 0; pct <= 100; pct += 20) {
      const y = yRight(pct);
      ctx.strokeStyle =
        pct === 80
          ? pal.isLight
            ? 'rgba(180, 83, 9, 0.45)'
            : 'rgba(196, 146, 42, 0.55)'
          : pal.grid;
      ctx.lineWidth = 1;
      if (pct === 80) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = pct === 80 ? pal.warnBright : pal.textMuted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${pct}%`, width - pad.right + 6, y);

      const cntTick = Math.round((maxCount * pct) / 100);
      ctx.fillStyle = pal.textMuted;
      ctx.textAlign = 'right';
      ctx.fillText(`${cntTick}`, pad.left - 8, y);
    }

    const slotW = plotW / rows.length;
    const barW = Math.min(48, slotW * 0.58);

    // Bars
    rows.forEach((row, idx) => {
      const cx = pad.left + slotW * (idx + 0.5);
      const y = yLeft(row.count);
      const h = pad.top + plotH - y;
      ctx.fillStyle =
        row.abcClass === 'A'
          ? pal.accent
          : row.abcClass === 'B'
            ? pal.accentMuted
            : pal.mutedBar;
      ctx.fillRect(cx - barW / 2, y, barW, h);

      // Count label on top of bar
      ctx.fillStyle = pal.textPrimary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${row.count}`, cx, y - 4);

      // Truncated x label
      const shortLabel = row.category.length > 10 ? `${row.category.slice(0, 9)}…` : row.category;
      ctx.fillStyle = pal.textSecondary;
      ctx.textBaseline = 'top';
      ctx.fillText(shortLabel, cx, pad.top + plotH + 8);
    });

    // Cumulative percentage line
    ctx.strokeStyle = pal.warnBright;
    ctx.lineWidth = 2;
    ctx.beginPath();
    rows.forEach((row, idx) => {
      const cx = pad.left + slotW * (idx + 0.5);
      const cy = yRight(row.cumulativePct);
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();

    rows.forEach((row, idx) => {
      const cx = pad.left + slotW * (idx + 0.5);
      const cy = yRight(row.cumulativePct);
      ctx.fillStyle = pal.surface;
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.warnBright;
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    // Header
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.textPrimary;
    ctx.fillText(
      lang === 'zh'
        ? `帕累托 80/20 排列图 · 关键少数 ${result.vitalFewCount} 项占 ${result.vitalFewSharePct}%`
        : `Pareto 80/20 Chart · Vital Few: ${result.vitalFewCount} (${result.vitalFewSharePct}%)`,
      pad.left,
      17,
    );
  }, [result, lang, height, resizeTick, theme]);

  return <canvas ref={ref} style={{ height }} className="w-full rounded-lg border border-[#2A2A2A]" />;
};

/* ==================== 3. 6M Ishikawa Fishbone Diagram ==================== */

const BRANCH_META: {
  key: FishboneBranchKey;
  zh: string;
  en: string;
  side: 'top' | 'bottom';
  slot: number;
}[] = [
  { key: 'man', zh: '人 (Man)', en: 'Man', side: 'top', slot: 0 },
  { key: 'machine', zh: '机 (Machine)', en: 'Machine', side: 'top', slot: 1 },
  { key: 'material', zh: '料 (Material)', en: 'Material', side: 'top', slot: 2 },
  { key: 'method', zh: '法 (Method)', en: 'Method', side: 'bottom', slot: 0 },
  { key: 'measurement', zh: '测 (Measure)', en: 'Measurement', side: 'bottom', slot: 1 },
  { key: 'environment', zh: '环 (Env)', en: 'Environment', side: 'bottom', slot: 2 },
];

export const FishboneDiagramCanvas: React.FC<{
  data: FishboneData;
  lang: 'zh' | 'en';
  height?: number;
}> = ({ data, lang, height = 310 }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const theme = useResolvedTheme();
  const resizeTick = useContainerResize(ref);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const { ctx, width } = setupCanvas(canvas, height);
    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const headW = Math.min(185, width * 0.25);
    const spineLeft = 26;
    const spineRight = width - headW - 22;
    const midY = height / 2;

    // Main horizontal spine
    ctx.strokeStyle = pal.accentSoft;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(spineLeft, midY);
    ctx.lineTo(spineRight, midY);
    ctx.stroke();

    // Arrowhead into effect box
    ctx.fillStyle = pal.accentSoft;
    ctx.beginPath();
    ctx.moveTo(spineRight, midY);
    ctx.lineTo(spineRight - 9, midY - 5);
    ctx.lineTo(spineRight - 9, midY + 5);
    ctx.closePath();
    ctx.fill();

    // Problem head box
    const boxX = spineRight + 4;
    const boxY = midY - 30;
    ctx.fillStyle = pal.headBg;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, headW, 60, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.textPrimary;
    ctx.font = '11.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const problemText = data.problem.trim() || (lang === 'zh' ? '质量问题' : 'Quality Effect');
    // Simple 2-line wrap
    const maxChars = Math.max(10, Math.floor(headW / 11));
    if (problemText.length > maxChars) {
      ctx.fillText(problemText.slice(0, maxChars), boxX + headW / 2, midY - 8);
      ctx.fillText(problemText.slice(maxChars, maxChars * 2), boxX + headW / 2, midY + 10);
    } else {
      ctx.fillText(problemText, boxX + headW / 2, midY);
    }

    // 6M angled ribs
    const span = spineRight - spineLeft - 50;
    const ribDy = midY - 34;

    BRANCH_META.forEach((b) => {
      const anchorX = spineLeft + 75 + (span * b.slot) / 2.35;
      const tipX = anchorX - 42;
      const tipY = b.side === 'top' ? midY - ribDy : midY + ribDy;

      ctx.strokeStyle = pal.rib;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(anchorX, midY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Category tag
      ctx.fillStyle = pal.tagBg;
      ctx.strokeStyle = pal.tagBorder;
      ctx.lineWidth = 1;
      const label = lang === 'zh' ? b.zh : b.en;
      ctx.font = '11px Inter, system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 14;
      const tagY = b.side === 'top' ? tipY - 22 : tipY + 4;
      ctx.beginPath();
      ctx.roundRect(tipX - tw / 2, tagY, tw, 19, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = pal.accentSoft;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tipX, tagY + 9.5);

      // Sub-causes (up to 3 rendered clearly along rib)
      const causes = (data.branches[b.key] ?? []).slice(0, 3);
      ctx.font = '10.5px Inter, system-ui, sans-serif';
      causes.forEach((cause, idx) => {
        const frac = (idx + 1) / (causes.length + 1);
        const cx = anchorX + (tipX - anchorX) * frac;
        const cy = midY + (tipY - midY) * frac;
        ctx.strokeStyle = pal.subRib;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx - 12, cy);
        ctx.stroke();

        ctx.fillStyle = pal.textSecondary;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const trimmed = cause.length > 14 ? `${cause.slice(0, 13)}…` : cause;
        ctx.fillText(trimmed, cx - 15, cy);
      });
    });
  }, [data, lang, height, resizeTick, theme]);

  return <canvas ref={ref} style={{ height }} className="w-full rounded-lg border border-[#2A2A2A]" />;
};

/* ==================== 4. SMED Before vs After Horizontal Breakdown ==================== */

export const SMEDComparisonCanvas: React.FC<{
  result: SMEDResult;
  lang: 'zh' | 'en';
  height?: number;
}> = ({ result, lang, height = 180 }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const theme = useResolvedTheme();
  const resizeTick = useContainerResize(ref);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const { ctx, width } = setupCanvas(canvas, height);
    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const pad = { top: 36, right: 24, bottom: 26, left: 108 };
    const plotW = width - pad.left - pad.right;
    const maxMin = Math.max(result.beforeTotalMin, result.afterTotalMin, 1);

    const bars = [
      {
        label: lang === 'zh' ? '改善前 (Before)' : 'Before SMED',
        internal: result.beforeInternalMin,
        external: result.beforeExternalMin,
        y: pad.top + 14,
      },
      {
        label: lang === 'zh' ? '改善后 (After)' : 'After SMED',
        internal: result.afterInternalMin,
        external: result.afterExternalMin,
        y: pad.top + 68,
      },
    ];

    const barH = 30;
    ctx.font = '11.5px Inter, system-ui, sans-serif';

    bars.forEach((b) => {
      ctx.fillStyle = pal.textSecondary;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, pad.left - 12, b.y + barH / 2);

      const intW = (b.internal / maxMin) * plotW;
      const extW = (b.external / maxMin) * plotW;

      // Internal downtime segment
      ctx.fillStyle = pal.isLight ? '#D97706' : '#C4922A';
      ctx.fillRect(pad.left, b.y, intW, barH);
      if (intW > 42) {
        ctx.fillStyle = pal.isLight ? '#FFFFFF' : '#141414';
        ctx.textAlign = 'center';
        ctx.fillText(`${b.internal}m`, pad.left + intW / 2, b.y + barH / 2);
      }

      // External offline segment
      ctx.fillStyle = pal.accent;
      ctx.fillRect(pad.left + intW, b.y, extW, barH);
      if (extW > 42) {
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.fillText(`${b.external}m`, pad.left + intW + extW / 2, b.y + barH / 2);
      }
    });

    // Header legend
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.textPrimary;
    ctx.fillText(
      lang === 'zh'
        ? `换模停机压缩 ${result.downtimeSavedMin} min (-${result.downtimeReductionPct}%)`
        : `Downtime Reduced ${result.downtimeSavedMin} min (-${result.downtimeReductionPct}%)`,
      pad.left,
      17,
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = pal.warnBright;
    ctx.fillText(
      lang === 'zh' ? '■ 机内停机 (Internal)' : '■ Internal (Downtime)',
      width - pad.right - 145,
      17,
    );
    ctx.fillStyle = pal.accentSoft;
    ctx.fillText(lang === 'zh' ? '■ 机外准备 (External)' : '■ External (Offline)', width - pad.right, 17);
  }, [result, lang, height, resizeTick, theme]);

  return <canvas ref={ref} style={{ height }} className="w-full rounded-lg border border-[#2A2A2A]" />;
};
