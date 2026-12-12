import React, { useEffect, useRef, useState } from 'react';
import type { ColumnStatsProfile, CorrelationMatrixResult } from '../analysis/dataExplorer';
import type { ResolvedTheme } from '../hooks/useTheme';

interface BoxplotCanvasProps {
  profiles: ColumnStatsProfile[];
  normalized: boolean;
  theme: ResolvedTheme;
  lang: 'zh' | 'en';
  height?: number;
}

export const BoxplotCanvas: React.FC<BoxplotCanvasProps> = ({
  profiles,
  normalized,
  theme,
  lang,
  height = 290,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(640);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setWidth(Math.max(320, Math.floor(entry.contentRect.width)));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isLight = theme === 'light';
    const bg = isLight ? '#F8F9FB' : '#101010';
    const gridColor = isLight ? '#E2E6EE' : '#242424';
    const axisColor = isLight ? '#CBD5E1' : '#333333';
    const textMuted = isLight ? '#64748B' : '#8C8C8C';
    const textMain = isLight ? '#171A21' : '#EDEDED';
    const boxFill = isLight ? 'rgba(59, 96, 204, 0.16)' : 'rgba(79, 115, 220, 0.24)';
    const boxStroke = isLight ? '#3B60CC' : '#8EABEA';
    const medianColor = isLight ? '#15803D' : '#3E9B68';
    const meanColor = isLight ? '#C27803' : '#E5B85C';
    const outlierColor = isLight ? '#DC2626' : '#FF5A5A';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const valid = profiles.filter((p) => p.count > 0 && Number.isFinite(p.min) && Number.isFinite(p.max));
    if (valid.length === 0) {
      ctx.fillStyle = textMuted;
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        lang === 'zh' ? '当前工作表没有可绘制的数值列' : 'No numeric columns available for boxplot',
        width / 2,
        height / 2,
      );
      return;
    }

    const pad = { top: 24, right: 20, bottom: 48, left: 60 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    let globalMin = 0;
    let globalMax = 100;
    if (!normalized) {
      globalMin = Math.min(...valid.map((p) => p.min));
      globalMax = Math.max(...valid.map((p) => p.max));
      if (Math.abs(globalMax - globalMin) < 1e-9) {
        globalMin -= 1;
        globalMax += 1;
      } else {
        const margin = (globalMax - globalMin) * 0.08;
        globalMin -= margin;
        globalMax += margin;
      }
    }

    const toY = (val: number, p: ColumnStatsProfile): number => {
      if (normalized) {
        const span = p.max - p.min;
        const pct = span > 1e-12 ? ((val - p.min) / span) * 100 : 50;
        return pad.top + plotH - (pct / 100) * plotH;
      }
      return pad.top + plotH - ((val - globalMin) / (globalMax - globalMin)) * plotH;
    };

    // Horizontal gridlines & Y ticks
    const ticks = 5;
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= ticks; i++) {
      const frac = i / ticks;
      const y = pad.top + plotH * (1 - frac);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      const tickVal = normalized ? frac * 100 : globalMin + frac * (globalMax - globalMin);
      ctx.fillStyle = textMuted;
      ctx.fillText(normalized ? `${tickVal.toFixed(0)}%` : tickVal.toFixed(2), pad.left - 8, y);
    }

    // Axes
    ctx.strokeStyle = axisColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(pad.left + plotW, pad.top + plotH);
    ctx.stroke();

    const step = plotW / valid.length;
    const boxW = Math.min(48, Math.max(18, step * 0.44));

    valid.forEach((p, idx) => {
      const cx = pad.left + step * (idx + 0.5);
      const yQ1 = toY(p.q1, p);
      const yQ3 = toY(p.q3, p);
      const yMed = toY(p.median, p);
      const yMean = toY(p.mean, p);
      const yLow = toY(p.whiskerLow, p);
      const yHigh = toY(p.whiskerHigh, p);

      // Whisker line
      ctx.strokeStyle = boxStroke;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, yHigh);
      ctx.lineTo(cx, yQ3);
      ctx.moveTo(cx, yQ1);
      ctx.lineTo(cx, yLow);
      ctx.stroke();

      // Whisker caps
      const capW = boxW * 0.48;
      ctx.beginPath();
      ctx.moveTo(cx - capW / 2, yHigh);
      ctx.lineTo(cx + capW / 2, yHigh);
      ctx.moveTo(cx - capW / 2, yLow);
      ctx.lineTo(cx + capW / 2, yLow);
      ctx.stroke();

      // IQR Box
      const boxTop = Math.min(yQ3, yQ1);
      const boxH = Math.max(2, Math.abs(yQ1 - yQ3));
      ctx.fillStyle = boxFill;
      ctx.fillRect(cx - boxW / 2, boxTop, boxW, boxH);
      ctx.strokeStyle = boxStroke;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - boxW / 2, boxTop, boxW, boxH);

      // Median line
      ctx.strokeStyle = medianColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - boxW / 2, yMed);
      ctx.lineTo(cx + boxW / 2, yMed);
      ctx.stroke();

      // Mean diamond
      ctx.fillStyle = meanColor;
      ctx.beginPath();
      ctx.moveTo(cx, yMean - 4);
      ctx.lineTo(cx + 4, yMean);
      ctx.lineTo(cx, yMean + 4);
      ctx.lineTo(cx - 4, yMean);
      ctx.closePath();
      ctx.fill();

      // Outlier points
      p.iqrOutlierValues.forEach((ov) => {
        const oy = toY(ov, p);
        ctx.fillStyle = outlierColor;
        ctx.beginPath();
        ctx.arc(cx, oy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      });

      // X-axis label
      ctx.fillStyle = textMain;
      ctx.font = '11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const label = p.column.length > 12 ? `${p.column.slice(0, 11)}…` : p.column;
      ctx.fillText(label, cx, pad.top + plotH + 10);

      ctx.fillStyle = textMuted;
      ctx.font = '9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`n=${p.count}${p.iqrOutlierIndices.length ? ` · !${p.iqrOutlierIndices.length}` : ''}`, cx, pad.top + plotH + 26);
    });
  }, [profiles, normalized, theme, lang, width, height]);

  return (
    <div ref={containerRef} className="w-full overflow-hidden rounded-lg border border-[#2A2A2A]">
      <canvas ref={canvasRef} style={{ width: '100%', height: `${height}px`, display: 'block' }} />
    </div>
  );
};

interface CorrelationHeatmapCanvasProps {
  result: CorrelationMatrixResult;
  theme: ResolvedTheme;
  lang: 'zh' | 'en';
}

export const CorrelationHeatmapCanvas: React.FC<CorrelationHeatmapCanvasProps> = ({
  result,
  theme,
  lang,
}) => {
  const [hovered, setHovered] = useState<{ i: number; j: number } | null>(null);
  const { columns, matrix, counts } = result;

  if (columns.length < 2) {
    return (
      <div className="flex h-[240px] items-center justify-center rounded-lg border border-dashed border-[#2A2A2A] bg-[#101010] text-xs text-[#737373]">
        {lang === 'zh'
          ? '至少需要 2 个数值列才能计算 Pearson 相关性热力图'
          : 'At least 2 numeric columns are required for a Pearson correlation heatmap'}
      </div>
    );
  }

  const getCellStyle = (r: number | null, isDiag: boolean): React.CSSProperties => {
    const isLight = theme === 'light';
    if (r === null) {
      return {
        backgroundColor: isLight ? '#F1F3F6' : '#181818',
        color: isLight ? '#9CA3AF' : '#5C5C5C',
      };
    }
    if (isDiag) {
      return {
        backgroundColor: isLight ? 'rgba(59, 96, 204, 0.22)' : 'rgba(79, 115, 220, 0.32)',
        color: isLight ? '#1E3A8A' : '#EDEDED',
      };
    }
    const mag = Math.min(1, Math.abs(r));
    if (r >= 0) {
      const alpha = 0.08 + mag * 0.72;
      return {
        backgroundColor: isLight
          ? `rgba(47, 84, 196, ${alpha.toFixed(2)})`
          : `rgba(79, 115, 220, ${alpha.toFixed(2)})`,
        color: mag > 0.45 ? '#FFFFFF' : isLight ? '#171A21' : '#EDEDED',
      };
    }
    const alpha = 0.08 + mag * 0.72;
    return {
      backgroundColor: isLight
        ? `rgba(220, 38, 38, ${alpha.toFixed(2)})`
        : `rgba(224, 54, 54, ${alpha.toFixed(2)})`,
      color: mag > 0.45 ? '#FFFFFF' : isLight ? '#171A21' : '#EDEDED',
    };
  };

  const hoveredInfo =
    hovered && matrix[hovered.i]?.[hovered.j] !== undefined
      ? {
          colA: columns[hovered.i],
          colB: columns[hovered.j],
          r: matrix[hovered.i][hovered.j],
          n: counts[hovered.i][hovered.j],
        }
      : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A3A3A3]">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#E03636]" />
            <span>-1.0 ({lang === 'zh' ? '强负相关' : 'Neg'})</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-xs border border-[#333333] bg-[#1C1C1C]" />
            <span>0.0</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#4F73DC]" />
            <span>+1.0 ({lang === 'zh' ? '强正相关' : 'Pos'})</span>
          </span>
        </div>
        <div className="font-mono text-[#8EABEA] tabular-nums">
          {hoveredInfo
            ? `${hoveredInfo.colA} × ${hoveredInfo.colB} : r = ${
                hoveredInfo.r !== null ? hoveredInfo.r.toFixed(4) : 'N/A'
              } (n=${hoveredInfo.n})`
            : lang === 'zh'
              ? '悬停单元格查看精确相关系数'
              : 'Hover a cell to inspect exact Pearson r'}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#101010] p-3">
        <table className="border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-[11px] font-medium text-[#737373]">Pearson r</th>
              {columns.map((col) => (
                <th
                  key={col}
                  className="max-w-[96px] truncate px-2 py-1.5 text-center text-[11px] font-medium text-[#A3A3A3]"
                  title={col}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {columns.map((rowCol, i) => (
              <tr key={rowCol}>
                <td
                  className="max-w-[120px] truncate pr-2.5 font-sans text-[11px] font-medium text-[#A3A3A3]"
                  title={rowCol}
                >
                  {rowCol}
                </td>
                {columns.map((col, j) => {
                  const r = matrix[i][j];
                  const isHovered = hovered?.i === i && hovered?.j === j;
                  return (
                    <td
                      key={col}
                      onMouseEnter={() => setHovered({ i, j })}
                      onMouseLeave={() => setHovered(null)}
                      style={getCellStyle(r, i === j)}
                      className={`h-11 min-w-[68px] cursor-default rounded text-center text-[11px] font-medium transition-transform ${
                        isHovered ? 'ring-2 ring-[#4F73DC]' : ''
                      }`}
                    >
                      {r !== null ? r.toFixed(2) : '—'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
