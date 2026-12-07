import React, { useEffect, useRef, useState } from 'react';
import type { ControlSeriesResult } from '../analysis/spc';
import { normalPdf, type CapabilityResult } from '../analysis/capability';
import type { BalancedStation, ProcessStep } from '../analysis/ie';

/* ==================== 1. SPC Control Chart Canvas ==================== */

interface ControlChartCanvasProps {
  series: ControlSeriesResult;
  usl?: number | null;
  lsl?: number | null;
  height?: number;
  lang?: 'zh' | 'en';
}

export const ControlChartCanvas: React.FC<ControlChartCanvasProps> = ({
  series,
  usl = null,
  lsl = null,
  height = 230,
  lang = 'zh',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const violationMap = new Map<number, string[]>();
  for (const v of series.violations) {
    const arr = violationMap.get(v.point - 1) ?? [];
    arr.push(
      typeof v.rule === 'number'
        ? `R${v.rule}: ${lang === 'zh' ? v.descZh : v.descEn}`
        : `${v.rule}`,
    );
    violationMap.set(v.point - 1, arr);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(320, canvas.clientWidth || 680);
    const cssH = height;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = { left: 62, right: 86, top: 18, bottom: 28 };
    const x0 = pad.left;
    const y0 = pad.top;
    const x1 = cssW - pad.right;
    const y1 = cssH - pad.bottom;
    const w = x1 - x0;
    const h = y1 - y0;

    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, cssW, cssH);

    const numericVals = series.data.filter((v): v is number => v !== null && Number.isFinite(v));
    if (numericVals.length === 0) {
      ctx.fillStyle = '#737373';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lang === 'zh' ? '暂无数据' : 'No data', cssW / 2, cssH / 2);
      return;
    }

    const allBounds = [...numericVals, series.ucl, series.lcl, series.cl];
    if (usl !== null) allBounds.push(usl);
    if (lsl !== null) allBounds.push(lsl);
    let lo = Math.min(...allBounds);
    let hi = Math.max(...allBounds);
    if (hi === lo) {
      hi += 1;
      lo -= 1;
    }
    const yPad = (hi - lo) * 0.12;
    lo -= yPad;
    hi += yPad;

    const n = series.data.length;
    const X = (i: number) => x0 + (n <= 1 ? w / 2 : (i / (n - 1)) * w);
    const Y = (v: number) => y1 - ((v - lo) / (hi - lo)) * h;

    // Horizontal grid & Y axis labels
    ctx.font = '11px "Inter", "Microsoft YaHei", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.strokeStyle = '#242424';
    ctx.lineWidth = 1;
    for (let t = 0; t <= 4; t++) {
      const val = lo + ((hi - lo) * t) / 4;
      const py = Math.round(Y(val)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.fillStyle = '#737373';
      ctx.fillText(val.toFixed(Math.abs(hi - lo) < 5 ? 3 : 2), x0 - 8, py);
    }

    // Spec limit lines (if provided)
    const drawLimitLine = (
      val: number | null,
      label: string,
      color: string,
      dash: number[],
    ) => {
      if (val === null || !Number.isFinite(val)) return;
      const py = Y(val);
      if (py < y0 - 4 || py > y1 + 4) return;
      ctx.save();
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.font = '11px "Inter", monospace';
      ctx.fillText(`${label} ${val.toFixed(3)}`, x1 + 6, py);
      ctx.restore();
    };

    drawLimitLine(usl, 'USL', '#9A3A62', [3, 3]);
    drawLimitLine(lsl, 'LSL', '#9A3A62', [3, 3]);
    drawLimitLine(series.ucl, 'UCL', '#E00000', [6, 4]);
    drawLimitLine(series.cl, 'CL', '#3E9B68', []);
    drawLimitLine(series.lcl, 'LCL', '#E00000', [6, 4]);

    // Data polyline
    ctx.strokeStyle = '#4F73DC';
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let started = false;
    series.data.forEach((v, i) => {
      if (v === null) {
        started = false;
        return;
      }
      const px = X(i);
      const py = Y(v);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    });
    ctx.stroke();

    // Points + violations
    series.data.forEach((v, i) => {
      if (v === null) return;
      const px = X(i);
      const py = Y(v);
      const isViol = violationMap.has(i);
      ctx.beginPath();
      ctx.fillStyle = isViol ? '#E00000' : '#4F73DC';
      ctx.arc(px, py, isViol ? 4.4 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (isViol) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    });

    // Hover crosshair
    if (hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n && series.data[hoverIdx] !== null) {
      const hx = X(hoverIdx);
      const hy = Y(series.data[hoverIdx]!);
      ctx.strokeStyle = 'rgba(237,237,237,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, y0);
      ctx.lineTo(hx, y1);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hx, hy, 6, 0, Math.PI * 2);
      ctx.strokeStyle = '#8EABEA';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // X axis baseline & ticks
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, y1 + 0.5);
    ctx.lineTo(x1, y1 + 0.5);
    ctx.stroke();

    ctx.fillStyle = '#737373';
    ctx.textAlign = 'center';
    const step = Math.max(1, Math.ceil(n / 10));
    for (let i = 0; i < n; i += step) {
      ctx.fillText(String(i + 1), X(i), y1 + 15);
    }
    if ((n - 1) % step !== 0) {
      ctx.fillText(String(n), X(n - 1), y1 + 15);
    }
  }, [series, usl, lsl, height, hoverIdx]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || series.data.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const x0 = 62;
    const x1 = rect.width - 86;
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left - x0) / Math.max(1, x1 - x0)));
    const idx = Math.round(frac * (series.data.length - 1));
    setHoverIdx(idx);
    setTooltipPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const hoveredVal = hoverIdx !== null ? series.data[hoverIdx] : null;
  const hoveredViol = hoverIdx !== null ? violationMap.get(hoverIdx) : undefined;

  return (
    <div className="relative w-full">
      <canvas
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => {
          setHoverIdx(null);
          setTooltipPos(null);
        }}
        className="w-full rounded-lg border border-[#2A2A2A] bg-[#141414] cursor-crosshair block"
        style={{ height }}
      />
      {hoverIdx !== null && hoveredVal !== null && tooltipPos && (
        <div
          className="pointer-events-none absolute z-20 rounded-lg border border-[#333333] bg-[#181818]/95 px-2.5 py-1.5 text-xs text-[#EDEDED] shadow-lg"
          style={{
            left: Math.min(tooltipPos.x + 12, 420),
            top: Math.max(8, tooltipPos.y - 54),
          }}
        >
          <div className="font-medium text-[#A3A3A3]">
            #{hoverIdx + 1} · <span className="tabular-nums text-[#EDEDED]">{hoveredVal.toFixed(4)}</span>
          </div>
          {hoveredViol && (
            <div className="mt-0.5 text-[#E00000]">
              {hoveredViol.join(' | ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ==================== 2. Process Capability Histogram Canvas ==================== */

interface CapabilityHistogramCanvasProps {
  result: CapabilityResult;
  height?: number;
}

export const CapabilityHistogramCanvas: React.FC<CapabilityHistogramCanvasProps> = ({
  result,
  height = 290,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(320, canvas.clientWidth || 680);
    const cssH = height;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = { left: 54, right: 24, top: 28, bottom: 32 };
    const x0 = pad.left;
    const y0 = pad.top;
    const x1 = cssW - pad.right;
    const y1 = cssH - pad.bottom;
    const w = x1 - x0;
    const h = y1 - y0;

    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, cssW, cssH);

    const bins = result.histogram;
    if (bins.length === 0) return;

    let minX = bins[0].x0;
    let maxX = bins[bins.length - 1].x1;
    if (result.lsl !== null) minX = Math.min(minX, result.lsl);
    if (result.usl !== null) maxX = Math.max(maxX, result.usl);
    if (result.target !== null) {
      minX = Math.min(minX, result.target);
      maxX = Math.max(maxX, result.target);
    }
    const xPad = (maxX - minX) * 0.08 || 0.1;
    minX -= xPad;
    maxX += xPad;

    const peakOverall = result.stdOverall > 0 ? normalPdf(result.mean, result.mean, result.stdOverall) : 0;
    const peakWithin = result.stdWithin > 0 ? normalPdf(result.mean, result.mean, result.stdWithin) : 0;
    const maxDensity = Math.max(
      ...bins.map((b) => b.density),
      peakOverall,
      peakWithin,
      0.01,
    ) * 1.15;

    const X = (v: number) => x0 + ((v - minX) / (maxX - minX)) * w;
    const Y = (d: number) => y1 - (d / maxDensity) * h;

    // Grid
    ctx.strokeStyle = '#242424';
    ctx.lineWidth = 1;
    ctx.font = '11px "Inter", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (let t = 0; t <= 4; t++) {
      const d = (maxDensity * t) / 4;
      const py = Math.round(Y(d)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.fillStyle = '#737373';
      ctx.fillText(d.toFixed(2), x0 - 8, py);
    }

    // Out-of-spec shading
    if (result.lsl !== null) {
      const lx = X(result.lsl);
      ctx.fillStyle = 'rgba(224,0,0,0.06)';
      ctx.fillRect(x0, y0, Math.max(0, lx - x0), h);
    }
    if (result.usl !== null) {
      const ux = X(result.usl);
      ctx.fillStyle = 'rgba(224,0,0,0.06)';
      ctx.fillRect(ux, y0, Math.max(0, x1 - ux), h);
    }

    // Histogram bars
    for (const b of bins) {
      const bx0 = X(b.x0);
      const bx1 = X(b.x1);
      const by = Y(b.density);
      ctx.fillStyle = 'rgba(79, 115, 220, 0.32)';
      ctx.strokeStyle = '#4F73DC';
      ctx.lineWidth = 1;
      ctx.fillRect(bx0 + 1, by, Math.max(1, bx1 - bx0 - 2), y1 - by);
      ctx.strokeRect(bx0 + 1, by, Math.max(1, bx1 - bx0 - 2), y1 - by);
    }

    // Normal PDF curves: Overall (solid bright blue) & Within (dashed green)
    const drawCurve = (std: number, color: string, dash: number[]) => {
      if (std <= 0) return;
      ctx.save();
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const steps = 140;
      for (let i = 0; i <= steps; i++) {
        const xv = minX + ((maxX - minX) * i) / steps;
        const yv = normalPdf(xv, result.mean, std);
        const px = X(xv);
        const py = Y(yv);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawCurve(result.stdOverall, '#8EABEA', []);
    drawCurve(result.stdWithin, '#3E9B68', [5, 4]);

    // Vertical reference lines (LSL, Target, Mean, USL)
    const drawVLine = (val: number | null, label: string, color: string, dash: number[]) => {
      if (val === null) return;
      const px = X(val);
      ctx.save();
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, y0);
      ctx.lineTo(px, y1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = '11px "Inter", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${label} ${val.toFixed(3)}`, px, y0 - 11);
      ctx.restore();
    };

    drawVLine(result.lsl, 'LSL', '#E00000', [5, 4]);
    drawVLine(result.usl, 'USL', '#E00000', [5, 4]);
    drawVLine(result.target, 'T', '#C4922A', [3, 3]);
    drawVLine(result.mean, 'μ', '#3E9B68', [2, 2]);

    // X axis
    ctx.strokeStyle = '#333333';
    ctx.beginPath();
    ctx.moveTo(x0, y1 + 0.5);
    ctx.lineTo(x1, y1 + 0.5);
    ctx.stroke();
    ctx.fillStyle = '#737373';
    ctx.textAlign = 'center';
    for (let t = 0; t <= 5; t++) {
      const xv = minX + ((maxX - minX) * t) / 5;
      ctx.fillText(xv.toFixed(3), X(xv), y1 + 16);
    }
  }, [result, height]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full rounded-lg border border-[#2A2A2A] bg-[#141414] block"
      style={{ height }}
    />
  );
};

/* ==================== 3. Yamazumi Line Balance Bar Chart ==================== */

interface YamazumiChartProps {
  mode: 'before' | 'after';
  processes?: ProcessStep[];
  stations?: BalancedStation[];
  takt: number;
  height?: number;
}

export const YamazumiChartCanvas: React.FC<YamazumiChartProps> = ({
  mode,
  processes = [],
  stations = [],
  takt,
  height = 240,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(280, canvas.clientWidth || 500);
    const cssH = height;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = { left: 46, right: 20, top: 22, bottom: 38 };
    const x0 = pad.left;
    const y0 = pad.top;
    const x1 = cssW - pad.right;
    const y1 = cssH - pad.bottom;
    const w = x1 - x0;
    const h = y1 - y0;

    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, cssW, cssH);

    const items =
      mode === 'before'
        ? processes.map((p) => ({
            label: p.processId,
            value: p.cycleTime,
            over: p.cycleTime > takt + 1e-9,
          }))
        : stations.map((s) => ({
            label: `S${s.stationId}`,
            value: s.totalTime,
            over: s.overTakt,
          }));

    if (items.length === 0) return;

    const maxVal = Math.max(...items.map((i) => i.value), takt, 1) * 1.18;
    const Y = (v: number) => y1 - (v / maxVal) * h;

    // Grid
    ctx.strokeStyle = '#242424';
    ctx.font = '11px "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let t = 0; t <= 4; t++) {
      const val = (maxVal * t) / 4;
      const py = Math.round(Y(val)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.fillStyle = '#737373';
      ctx.fillText(`${val.toFixed(0)}s`, x0 - 6, py);
    }

    // Bars
    const slotW = w / items.length;
    const barW = Math.min(44, slotW * 0.62);
    items.forEach((it, idx) => {
      const cx = x0 + slotW * (idx + 0.5);
      const bx = cx - barW / 2;
      const by = Y(it.value);
      const bh = y1 - by;

      ctx.fillStyle = it.over ? 'rgba(224, 0, 0, 0.72)' : mode === 'after' ? 'rgba(62, 155, 104, 0.78)' : 'rgba(79, 115, 220, 0.78)';
      ctx.fillRect(bx, by, barW, bh);

      ctx.fillStyle = '#EDEDED';
      ctx.textAlign = 'center';
      ctx.font = '11px "Inter", monospace';
      ctx.fillText(`${it.value.toFixed(1)}`, cx, by - 9);

      ctx.fillStyle = '#A3A3A3';
      ctx.fillText(it.label, cx, y1 + 16);
    });

    // Takt line
    const ty = Y(takt);
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#E00000';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x0, ty);
    ctx.lineTo(x1, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#E00000';
    ctx.textAlign = 'right';
    ctx.font = '11px "Inter", monospace';
    ctx.fillText(`Takt ${takt.toFixed(1)}s`, x1 - 4, ty - 9);
    ctx.restore();
  }, [mode, processes, stations, takt, height]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full rounded-lg border border-[#2A2A2A] bg-[#141414] block"
      style={{ height }}
    />
  );
};
