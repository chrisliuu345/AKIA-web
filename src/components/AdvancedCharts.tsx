import React, { useEffect, useRef, useState } from 'react';
import type {
  DOEResult,
  GageRRResult,
  RegressionResult,
  WeibullResult,
} from '../analysis/advancedStats';
import { getChartPalette, useResolvedTheme } from '../hooks/useTheme';

function useCanvasWidth(ref: React.RefObject<HTMLCanvasElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width || 0);
      if (next > 0) setWidth(next);
    });
    ro.observe(cv);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/* ==================== 1. Gage R&R Variance Components Chart ==================== */

export const GageRRBarCanvas: React.FC<{
  result: GageRRResult;
  lang: 'zh' | 'en';
  height?: number;
}> = ({ result, lang, height = 240 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = useResolvedTheme();
  const cw = useCanvasWidth(canvasRef);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(320, cw || cv.clientWidth || 620);
    const cssH = height;
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const pad = { left: 48, right: 24, top: 28, bottom: 38 };
    const x0 = pad.left;
    const y0 = pad.top;
    const x1 = cssW - pad.right;
    const y1 = cssH - pad.bottom;
    const w = x1 - x0;
    const h = y1 - y0;

    const Y = (pct: number) => y1 - (Math.min(100, Math.max(0, pct)) / 100) * h;

    // Grid
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = '11px "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const tick of [0, 25, 50, 75, 100]) {
      const py = Math.round(Y(tick)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.fillStyle = pal.textMuted;
      ctx.fillText(`${tick}%`, x0 - 8, py);
    }

    // 10% and 30% AIAG reference thresholds
    for (const [val, color, lbl] of [
      [10, pal.ok, '10%'],
      [30, pal.warn, '30%'],
    ] as const) {
      const py = Y(val);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = `${color}88`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.textAlign = 'right';
      ctx.font = '10px "Inter", monospace';
      ctx.fillText(lbl, x1 - 4, py - 8);
      ctx.restore();
    }

    const categories = [
      {
        label: lang === 'zh' ? '总 Gage R&R' : 'Total GRR',
        contrib: result.pctContribution.gageRR,
        sv: result.pctStudyVar.gageRR,
      },
      {
        label: lang === 'zh' ? '重复性 (EV)' : 'Repeatability',
        contrib: result.pctContribution.repeatability,
        sv: result.pctStudyVar.repeatability,
      },
      {
        label: lang === 'zh' ? '再现性 (AV)' : 'Reproducibility',
        contrib: result.pctContribution.reproducibility,
        sv: result.pctStudyVar.reproducibility,
      },
      {
        label: lang === 'zh' ? '零件间 (PV)' : 'Part-to-Part',
        contrib: result.pctContribution.partToPart,
        sv: result.pctStudyVar.partToPart,
      },
    ];

    const slotW = w / categories.length;
    const barW = Math.min(34, Math.max(16, slotW * 0.28));
    const secondaryBarColor = pal.isLight ? '#7B9CEB' : '#8EABEA';

    categories.forEach((cat, idx) => {
      const cx = x0 + slotW * (idx + 0.5);
      const b1x = cx - barW - 3;
      const b2x = cx + 3;

      const drawBar = (bx: number, pct: number, color: string) => {
        const by = Y(pct);
        const bh = Math.max(1, y1 - by);
        ctx.fillStyle = color;
        ctx.fillRect(bx, by, barW, bh);
        ctx.fillStyle = pal.textPrimary;
        ctx.font = '10px "Inter", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${pct.toFixed(1)}%`, bx + barW / 2, by - 3);
      };

      drawBar(b1x, cat.contrib, pal.accent);
      drawBar(b2x, cat.sv, secondaryBarColor);

      ctx.fillStyle = pal.textSecondary;
      ctx.font = '11px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(cat.label, cx, y1 + 10);
    });

    // Legend top-left
    ctx.font = '10.5px "Inter", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x0, 9, 10, 10);
    ctx.fillStyle = pal.textSecondary;
    ctx.fillText(lang === 'zh' ? '%方差贡献 (%Contribution)' : '%Contribution', x0 + 14, 14);
    const offset = lang === 'zh' ? 168 : 112;
    ctx.fillStyle = secondaryBarColor;
    ctx.fillRect(x0 + offset, 9, 10, 10);
    ctx.fillStyle = pal.textSecondary;
    ctx.fillText(lang === 'zh' ? '%研究变异 (%StudyVar)' : '%StudyVar', x0 + offset + 14, 14);
  }, [result, lang, height, cw, theme]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full rounded-lg border border-[#2A2A2A] bg-[#141414]"
      style={{ height }}
    />
  );
};

/* ==================== 2. Regression Scatter & Fit Curve Canvas ==================== */

export const RegressionChartCanvas: React.FC<{
  result: RegressionResult;
  height?: number;
}> = ({ result, height = 270 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = useResolvedTheme();
  const cw = useCanvasWidth(canvasRef);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(320, cw || cv.clientWidth || 640);
    const cssH = height;
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const pts = result.points;
    if (pts.length < 2) return;

    const pad = { left: 56, right: 24, top: 20, bottom: 36 };
    const x0 = pad.left;
    const y0 = pad.top;
    const x1 = cssW - pad.right;
    const y1 = cssH - pad.bottom;
    const w = x1 - x0;
    const h = y1 - y0;

    let minX = Math.min(...pts.map((p) => p.x));
    let maxX = Math.max(...pts.map((p) => p.x));
    let minY = Math.min(...pts.map((p) => Math.min(p.y, p.fitted)));
    let maxY = Math.max(...pts.map((p) => Math.max(p.y, p.fitted)));
    const xp = (maxX - minX) * 0.08 || 1;
    const yp = (maxY - minY) * 0.12 || 1;
    minX -= xp;
    maxX += xp;
    minY -= yp;
    maxY += yp;

    const X = (v: number) => x0 + ((v - minX) / (maxX - minX)) * w;
    const Y = (v: number) => y1 - ((v - minY) / (maxY - minY)) * h;

    // Grid
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = '11px "Inter", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const yv = minY + ((maxY - minY) * i) / 4;
      const py = Math.round(Y(yv)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.fillStyle = pal.textMuted;
      ctx.fillText(yv.toFixed(1), x0 - 8, py);
    }

    // Fitted curve
    const b0 = result.coefficients[0]?.estimate ?? 0;
    const b1 = result.coefficients[1]?.estimate ?? 0;
    const b2 = result.coefficients[2]?.estimate ?? 0;
    ctx.strokeStyle = pal.ok;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const xv = minX + ((maxX - minX) * i) / steps;
      const yv = result.degree === 2 ? b0 + b1 * xv + b2 * xv * xv : b0 + b1 * xv;
      const px = X(xv);
      const py = Y(yv);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Residual vertical connectors & scatter dots
    for (const pt of pts) {
      const px = X(pt.x);
      const py = Y(pt.y);
      const pfit = Y(pt.fitted);
      ctx.strokeStyle = pal.isLight ? 'rgba(59, 96, 204, 0.30)' : 'rgba(142, 171, 234, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, pfit);
      ctx.stroke();

      ctx.beginPath();
      ctx.fillStyle = pal.accent;
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.dotOutline;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // X axis
    ctx.strokeStyle = pal.axis;
    ctx.beginPath();
    ctx.moveTo(x0, y1 + 0.5);
    ctx.lineTo(x1, y1 + 0.5);
    ctx.stroke();
    ctx.fillStyle = pal.textMuted;
    ctx.textBaseline = 'top';
    const xTicks = Math.max(3, Math.min(5, Math.floor(w / 85)));
    for (let i = 0; i <= xTicks; i++) {
      const xv = minX + ((maxX - minX) * i) / xTicks;
      ctx.textAlign = i === 0 ? 'left' : i === xTicks ? 'right' : 'center';
      ctx.fillText(xv.toFixed(1), X(xv), y1 + 8);
    }
  }, [result, height, cw, theme]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full rounded-lg border border-[#2A2A2A] bg-[#141414]"
      style={{ height }}
    />
  );
};

/* ==================== 3. Weibull Survival Curve R(t) Canvas ==================== */

export const WeibullSurvivalCanvas: React.FC<{
  result: WeibullResult;
  lang: 'zh' | 'en';
  height?: number;
}> = ({ result, lang, height = 270 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = useResolvedTheme();
  const cw = useCanvasWidth(canvasRef);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(320, cw || cv.clientWidth || 640);
    const cssH = height;
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const curve = result.survivalCurve;
    if (curve.length < 2) return;

    const pad = { left: 54, right: 24, top: 34, bottom: 36 };
    const x0 = pad.left;
    const y0 = pad.top;
    const x1 = cssW - pad.right;
    const y1 = cssH - pad.bottom;
    const w = x1 - x0;
    const h = y1 - y0;

    const maxT = curve[curve.length - 1].t || 1;
    const X = (t: number) => x0 + (t / maxT) * w;
    const Y = (r: number) => y1 - r * h;

    // Grid
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = '11px "Inter", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (const r of [0, 0.25, 0.5, 0.75, 1]) {
      const py = Math.round(Y(r)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.fillStyle = pal.textMuted;
      ctx.fillText(`${Math.round(r * 100)}%`, x0 - 8, py);
    }

    // Area under survival curve
    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, pal.isLight ? 'rgba(21, 128, 61, 0.16)' : 'rgba(62, 155, 104, 0.25)');
    grad.addColorStop(1, pal.isLight ? 'rgba(21, 128, 61, 0)' : 'rgba(62, 155, 104, 0)');
    ctx.beginPath();
    curve.forEach((pt, idx) => {
      const px = X(pt.t);
      const py = Y(pt.r);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = pal.ok;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.lineTo(X(maxT), y1);
    ctx.lineTo(x0, y1);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Empirical survival dots (1 - medianRank)
    for (const pt of result.points) {
      ctx.beginPath();
      ctx.fillStyle = pal.accentSoft;
      ctx.arc(X(pt.time), Y(1 - pt.medianRank), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // B10, B50, and Eta vertical markers with collision-free spacing
    const marks = [
      { t: result.b10, label: `B10 ${result.b10.toFixed(0)}`, color: pal.warn },
      { t: result.b50, label: `B50 ${result.b50.toFixed(0)}`, color: pal.accent },
      { t: result.eta, label: `η ${result.eta.toFixed(0)}`, color: pal.bad },
    ];
    let lastRight = -Infinity;
    ctx.font = '10px "Inter", monospace';
    for (const m of marks) {
      const px = X(m.t);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = `${m.color}AA`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px, y0);
      ctx.lineTo(px, y1);
      ctx.stroke();
      ctx.restore();

      const tw = ctx.measureText(m.label).width + 8;
      const cx = Math.min(Math.max(px, x0 + tw / 2), x1 - tw / 2);
      const tier = cx - tw / 2 < lastRight + 4 ? 1 : 0;
      const ty = tier === 0 ? y0 - 11 : y0 - 25;
      if (tier === 0) lastRight = cx + tw / 2;

      ctx.fillStyle = m.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.label, cx, ty);
    }

    // X axis
    ctx.strokeStyle = pal.axis;
    ctx.beginPath();
    ctx.moveTo(x0, y1 + 0.5);
    ctx.lineTo(x1, y1 + 0.5);
    ctx.stroke();
    ctx.fillStyle = pal.textMuted;
    ctx.font = '11px "Inter", sans-serif';
    ctx.textBaseline = 'top';
    for (let i = 0; i <= 4; i++) {
      const tv = (maxT * i) / 4;
      ctx.textAlign = i === 0 ? 'left' : i === 4 ? 'right' : 'center';
      ctx.fillText(tv.toFixed(0), X(tv), y1 + 8);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = pal.textMuted;
    ctx.font = '10px "Inter", sans-serif';
    ctx.fillText(lang === 'zh' ? '可靠度 R(t) 随时间衰减曲线' : 'Survival Probability R(t)', x1, y1 + 22);
  }, [result, lang, height, cw, theme]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full rounded-lg border border-[#2A2A2A] bg-[#141414]"
      style={{ height }}
    />
  );
};

/* ==================== 4. DOE Effects Pareto Bar Chart Canvas ==================== */

export const DOEParetoCanvas: React.FC<{
  result: DOEResult;
  lang: 'zh' | 'en';
  height?: number;
}> = ({ result, lang, height = 240 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = useResolvedTheme();
  const cw = useCanvasWidth(canvasRef);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(320, cw || cv.clientWidth || 620);
    const cssH = height;
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const rows = result.effects;
    if (rows.length === 0) return;

    const pad = { left: 64, right: 92, top: 26, bottom: 24 };
    const x0 = pad.left;
    const y0 = pad.top;
    const x1 = cssW - pad.right;
    const y1 = cssH - pad.bottom;
    const w = Math.max(80, x1 - x0);
    const h = Math.max(60, y1 - y0);

    const maxAbs = Math.max(...rows.map((r) => r.absEffect), 0.01);
    const slotH = h / rows.length;
    const barH = Math.min(22, Math.max(12, slotH * 0.62));
    const negColor = pal.isLight ? '#D97706' : '#C4922A';

    // Top legend
    ctx.font = '10.5px "Inter", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x0, 8, 9, 9);
    ctx.fillStyle = pal.textSecondary;
    ctx.fillText(lang === 'zh' ? '正向效应 (+)' : 'Positive (+)', x0 + 13, 12.5);
    ctx.fillStyle = negColor;
    ctx.fillRect(x0 + 104, 8, 9, 9);
    ctx.fillStyle = pal.textSecondary;
    ctx.fillText(lang === 'zh' ? '负向效应 (-)' : 'Negative (-)', x0 + 117, 12.5);

    rows.forEach((row, idx) => {
      const cy = y0 + slotH * (idx + 0.5);
      const bw = Math.max(2, (row.absEffect / maxAbs) * w);

      // Term label
      ctx.fillStyle = pal.textPrimary;
      ctx.font = '11px "Inter", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.term, x0 - 10, cy);

      // Bar
      ctx.fillStyle = row.effect >= 0 ? pal.accent : negColor;
      ctx.fillRect(x0, cy - barH / 2, bw, barH);

      // Value + %Contribution
      ctx.fillStyle = pal.textSecondary;
      ctx.font = '10.5px "Inter", monospace';
      ctx.textAlign = 'left';
      const sign = row.effect >= 0 ? '+' : '';
      ctx.fillText(`${sign}${row.effect.toFixed(2)} (${row.pctContribution.toFixed(1)}%)`, x0 + bw + 8, cy);
    });

    // Vertical baseline
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0 + 0.5, y0);
    ctx.lineTo(x0 + 0.5, y1);
    ctx.stroke();
  }, [result, lang, height, cw, theme]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full rounded-lg border border-[#2A2A2A] bg-[#141414]"
      style={{ height }}
    />
  );
};
