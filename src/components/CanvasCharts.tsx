import React, { useEffect, useRef, useState } from 'react';
import type { ControlSeriesResult } from '../analysis/spc';
import { normalPdf, type CapabilityResult } from '../analysis/capability';
import type { BalancedStation, ProcessStep } from '../analysis/ie';
import { getChartPalette, useResolvedTheme } from '../hooks/useTheme';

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
  const theme = useResolvedTheme();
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

    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const numericVals = series.data.filter((v): v is number => v !== null && Number.isFinite(v));
    if (numericVals.length === 0) {
      ctx.fillStyle = pal.textMuted;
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
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    for (let t = 0; t <= 4; t++) {
      const val = lo + ((hi - lo) * t) / 4;
      const py = Math.round(Y(val)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.fillStyle = pal.textMuted;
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

    drawLimitLine(usl, 'USL', pal.spec, [3, 3]);
    drawLimitLine(lsl, 'LSL', pal.spec, [3, 3]);
    drawLimitLine(series.ucl, 'UCL', pal.bad, [6, 4]);
    drawLimitLine(series.cl, 'CL', pal.ok, []);
    drawLimitLine(series.lcl, 'LCL', pal.bad, [6, 4]);

    // Data polyline
    ctx.strokeStyle = pal.accent;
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
      ctx.fillStyle = isViol ? pal.bad : pal.accent;
      ctx.arc(px, py, isViol ? 4.4 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (isViol) {
        ctx.strokeStyle = pal.dotOutline;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    });

    // Hover crosshair
    if (hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n && series.data[hoverIdx] !== null) {
      const hx = X(hoverIdx);
      const hy = Y(series.data[hoverIdx]!);
      ctx.strokeStyle = pal.crosshair;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, y0);
      ctx.lineTo(hx, y1);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hx, hy, 6, 0, Math.PI * 2);
      ctx.strokeStyle = pal.accentSoft;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // X axis baseline & ticks
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, y1 + 0.5);
    ctx.lineTo(x1, y1 + 0.5);
    ctx.stroke();

    ctx.fillStyle = pal.textMuted;
    ctx.textAlign = 'center';
    const step = Math.max(1, Math.ceil(n / 10));
    for (let i = 0; i < n; i += step) {
      ctx.fillText(String(i + 1), X(i), y1 + 15);
    }
    if ((n - 1) % step !== 0) {
      ctx.fillText(String(n), X(n - 1), y1 + 15);
    }
  }, [series, usl, lsl, height, hoverIdx, theme]);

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
          className={`pointer-events-none absolute z-20 rounded-lg border px-2.5 py-1.5 text-xs shadow-lg ${
            theme === 'light'
              ? 'border-[#D5DBE5] bg-white/95 text-[#171A21]'
              : 'border-[#333333] bg-[#181818]/95 text-[#EDEDED]'
          }`}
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
  height = 310,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = useResolvedTheme();
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const nextW = Math.round(entries[0]?.contentRect.width || 0);
      if (nextW > 0) setContainerWidth(nextW);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(320, containerWidth || canvas.clientWidth || 680);
    const cssH = height;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getChartPalette(theme);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const bins = result.histogram;
    if (bins.length === 0) return;

    const padLeft = 54;
    const padRight = 24;
    const padBottom = 32;
    const x0 = padLeft;
    const x1 = cssW - padRight;
    const w = x1 - x0;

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

    const X = (v: number) => x0 + ((v - minX) / (maxX - minX)) * w;

    // Pre-compute collision-free multi-tier layout for LSL / Target / Mean / USL annotations
    interface RefMarker {
      val: number;
      text: string;
      color: string;
      dash: number[];
      px: number;
      pillW: number;
      cx: number;
      tier: number;
    }

    const rawMarkers: Array<{ val: number | null; label: string; color: string; dash: number[] }> = [
      { val: result.lsl, label: 'LSL', color: pal.bad, dash: [5, 4] },
      { val: result.usl, label: 'USL', color: pal.bad, dash: [5, 4] },
      { val: result.target, label: 'T', color: pal.warn, dash: [3, 3] },
      { val: result.mean, label: 'μ', color: pal.ok, dash: [2, 2] },
    ];

    ctx.font = '10.5px "Inter", monospace';
    const badgePadX = 6;
    const badgeGap = 6;
    const badgeH = 18;
    const tierStep = 22;

    const markers: RefMarker[] = rawMarkers
      .filter((m): m is { val: number; label: string; color: string; dash: number[] } => m.val !== null)
      .map((m) => {
        const text = `${m.label} ${m.val.toFixed(3)}`;
        const pillW = Math.ceil(ctx.measureText(text).width) + badgePadX * 2;
        const px = X(m.val);
        const cx = Math.min(Math.max(px, x0 + pillW / 2), x1 - pillW / 2);
        return {
          val: m.val,
          text,
          color: m.color,
          dash: m.dash,
          px,
          pillW,
          cx,
          tier: 0,
        };
      })
      .sort((a, b) => a.px - b.px);

    const tierRightEdges: number[] = [];
    for (const marker of markers) {
      const left = marker.cx - marker.pillW / 2;
      let placedTier = -1;
      for (let t = 0; t < tierRightEdges.length; t++) {
        if (left >= tierRightEdges[t] + badgeGap) {
          placedTier = t;
          break;
        }
      }
      if (placedTier === -1) {
        placedTier = tierRightEdges.length;
        tierRightEdges.push(-Infinity);
      }
      marker.tier = placedTier;
      tierRightEdges[placedTier] = marker.cx + marker.pillW / 2;
    }

    const tierCount = Math.max(1, tierRightEdges.length);
    const padTop = 10 + tierCount * tierStep;
    const y0 = padTop;
    const y1 = cssH - padBottom;
    const h = Math.max(80, y1 - y0);

    const peakOverall = result.stdOverall > 0 ? normalPdf(result.mean, result.mean, result.stdOverall) : 0;
    const peakWithin = result.stdWithin > 0 ? normalPdf(result.mean, result.mean, result.stdWithin) : 0;
    const maxDensity =
      Math.max(...bins.map((b) => b.density), peakOverall, peakWithin, 0.01) * 1.15;

    const Y = (d: number) => y1 - (d / maxDensity) * h;

    // Grid
    ctx.strokeStyle = pal.grid;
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
      ctx.fillStyle = pal.textMuted;
      ctx.fillText(d.toFixed(2), x0 - 8, py);
    }

    // Out-of-spec shading
    if (result.lsl !== null) {
      const lx = X(result.lsl);
      ctx.fillStyle = pal.oosShade;
      ctx.fillRect(x0, y0, Math.max(0, lx - x0), h);
    }
    if (result.usl !== null) {
      const ux = X(result.usl);
      ctx.fillStyle = pal.oosShade;
      ctx.fillRect(ux, y0, Math.max(0, x1 - ux), h);
    }

    // Histogram bars
    for (const b of bins) {
      const bx0 = X(b.x0);
      const bx1 = X(b.x1);
      const by = Y(b.density);
      ctx.fillStyle = pal.isLight ? 'rgba(59, 96, 204, 0.20)' : 'rgba(79, 115, 220, 0.32)';
      ctx.strokeStyle = pal.accent;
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

    drawCurve(result.stdOverall, pal.accentSoft, []);
    drawCurve(result.stdWithin, pal.ok, [5, 4]);

    // 1. Draw vertical reference dashed lines across plot area
    for (const marker of markers) {
      ctx.save();
      ctx.setLineDash(marker.dash);
      ctx.strokeStyle = marker.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(marker.px, y0);
      ctx.lineTo(marker.px, y1);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Draw leader ticks behind badges (higher tiers connect cleanly down to plot top)
    for (const marker of markers) {
      const badgeBottom = y0 - 5 - marker.tier * tierStep;
      const badgeLeft = marker.cx - marker.pillW / 2;
      const badgeRight = marker.cx + marker.pillW / 2;
      const anchorX =
        marker.px >= badgeLeft + 4 && marker.px <= badgeRight - 4 ? marker.px : marker.cx;

      ctx.save();
      ctx.strokeStyle = `${marker.color}88`;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(anchorX, badgeBottom);
      ctx.lineTo(marker.px, y0);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Draw rounded dark badges with non-overlapping text on top
    const drawRoundedRect = (rx: number, ry: number, rw: number, rh: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(rx + r, ry);
      ctx.lineTo(rx + rw - r, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
      ctx.lineTo(rx + rw, ry + rh - r);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
      ctx.lineTo(rx + r, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
      ctx.lineTo(rx, ry + r);
      ctx.quadraticCurveTo(rx, ry, rx + r, ry);
      ctx.closePath();
    };

    ctx.font = '10.5px "Inter", monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (const marker of markers) {
      const badgeBottom = y0 - 5 - marker.tier * tierStep;
      const badgeTop = badgeBottom - badgeH;
      const badgeLeft = Math.round(marker.cx - marker.pillW / 2) + 0.5;

      ctx.save();
      drawRoundedRect(badgeLeft, badgeTop + 0.5, marker.pillW, badgeH, 4);
      ctx.fillStyle = pal.surface;
      ctx.fill();
      ctx.strokeStyle = `${marker.color}66`;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = marker.color;
      ctx.fillText(marker.text, marker.cx, badgeTop + badgeH / 2 + 0.5);
      ctx.restore();
    }

    // X axis with width-aware tick spacing to prevent bottom label overlap
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, y1 + 0.5);
    ctx.lineTo(x1, y1 + 0.5);
    ctx.stroke();

    ctx.fillStyle = pal.textMuted;
    ctx.font = '11px "Inter", sans-serif';
    ctx.textBaseline = 'middle';
    const xTickCount = Math.max(3, Math.min(5, Math.floor(w / 82)));
    for (let t = 0; t <= xTickCount; t++) {
      const xv = minX + ((maxX - minX) * t) / xTickCount;
      const tx = X(xv);
      ctx.textAlign = t === 0 ? 'left' : t === xTickCount ? 'right' : 'center';
      ctx.fillText(xv.toFixed(3), tx, y1 + 16);
    }
  }, [result, height, containerWidth, theme]);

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
  const theme = useResolvedTheme();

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

    const pal = getChartPalette(theme);

    const pad = { left: 46, right: 20, top: 22, bottom: 38 };
    const x0 = pad.left;
    const y0 = pad.top;
    const x1 = cssW - pad.right;
    const y1 = cssH - pad.bottom;
    const w = x1 - x0;
    const h = y1 - y0;

    ctx.fillStyle = pal.bg;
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
    ctx.strokeStyle = pal.grid;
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
      ctx.fillStyle = pal.textMuted;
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

      ctx.fillStyle = it.over
        ? pal.isLight
          ? 'rgba(220, 38, 38, 0.78)'
          : 'rgba(224, 0, 0, 0.72)'
        : mode === 'after'
          ? pal.isLight
            ? 'rgba(21, 128, 61, 0.78)'
            : 'rgba(62, 155, 104, 0.78)'
          : pal.isLight
            ? 'rgba(59, 96, 204, 0.80)'
            : 'rgba(79, 115, 220, 0.78)';
      ctx.fillRect(bx, by, barW, bh);

      ctx.fillStyle = pal.textPrimary;
      ctx.textAlign = 'center';
      ctx.font = '11px "Inter", monospace';
      ctx.fillText(`${it.value.toFixed(1)}`, cx, by - 9);

      ctx.fillStyle = pal.textSecondary;
      ctx.fillText(it.label, cx, y1 + 16);
    });

    // Takt line
    const ty = Y(takt);
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = pal.bad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x0, ty);
    ctx.lineTo(x1, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = pal.bad;
    ctx.textAlign = 'right';
    ctx.font = '11px "Inter", monospace';
    ctx.fillText(`Takt ${takt.toFixed(1)}s`, x1 - 4, ty - 9);
    ctx.restore();
  }, [mode, processes, stations, takt, height, theme]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full rounded-lg border border-[#2A2A2A] bg-[#141414] block"
      style={{ height }}
    />
  );
};
