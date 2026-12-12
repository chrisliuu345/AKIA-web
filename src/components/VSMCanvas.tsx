import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { VSMAnalysisResult, VSMConfig } from '../analysis/vsmEngine';
import type { ResolvedTheme } from '../hooks/useTheme';

export interface VSMCanvasHandle {
  exportPng: (filename: string) => void;
}

interface VSMCanvasProps {
  config: VSMConfig;
  analysis: VSMAnalysisResult;
  selectedProcessId: string | null;
  onSelectProcess: (id: string) => void;
  theme: ResolvedTheme;
  lang: 'zh' | 'en';
}

interface HitRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const VSMCanvas = React.forwardRef<VSMCanvasHandle, VSMCanvasProps>(
  ({ config, analysis, selectedProcessId, onSelectProcess, theme, lang }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const hitRectsRef = useRef<HitRect[]>([]);
    const [containerW, setContainerW] = useState(860);

    const n = config.processes.length;
    const minNeededW = Math.max(820, 140 + n * 195 + 150);
    const canvasW = Math.max(containerW, minNeededW);
    const canvasH = 440;

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          setContainerW(Math.max(480, Math.floor(entry.contentRect.width)));
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    useImperativeHandle(ref, () => ({
      exportPng(filename: string) {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvasW * dpr;
      canvas.height = canvasH * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isLight = theme === 'light';
      const bg = isLight ? '#F8F9FB' : '#101010';
      const gridDot = isLight ? '#E2E6EE' : '#202020';
      const cardBg = isLight ? '#FFFFFF' : '#1A1A1A';
      const cardHeader = isLight ? '#EEF2F7' : '#232323';
      const border = isLight ? '#CBD5E1' : '#333333';
      const textMain = isLight ? '#171A21' : '#EDEDED';
      const textMuted = isLight ? '#64748B' : '#8C8C8C';
      const accent = isLight ? '#3B60CC' : '#4F73DC';
      const accentSoft = isLight ? '#2F54C4' : '#8EABEA';
      const ok = isLight ? '#15803D' : '#3E9B68';
      const warn = isLight ? '#C27803' : '#E5B85C';
      const bad = isLight ? '#DC2626' : '#E03636';

      // Background + subtle dot grid
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvasW, canvasH);
      ctx.fillStyle = gridDot;
      for (let gx = 20; gx < canvasW; gx += 24) {
        for (let gy = 20; gy < canvasH; gy += 24) {
          ctx.fillRect(gx, gy, 1.2, 1.2);
        }
      }

      const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
      };

      const drawFactoryIcon = (x: number, y: number, w: number, h: number, title: string, sub: string) => {
        // Sawtooth roof
        ctx.fillStyle = cardBg;
        ctx.strokeStyle = border;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y + 14);
        ctx.lineTo(x + w * 0.33, y);
        ctx.lineTo(x + w * 0.33, y + 14);
        ctx.lineTo(x + w * 0.66, y);
        ctx.lineTo(x + w * 0.66, y + 14);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = textMain;
        ctx.font = '600 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title.slice(0, 14), x + w / 2, y + h * 0.56);
        ctx.fillStyle = textMuted;
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(sub, x + w / 2, y + h * 0.8);
      };

      const drawArrow = (x1: number, y1: number, x2: number, y2: number, color: string, dashed = false) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1.4;
        if (dashed) ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const head = 6;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      const drawWipTriangle = (cx: number, cy: number, qty: number, days: number) => {
        const size = 14;
        ctx.fillStyle = isLight ? 'rgba(194, 120, 3, 0.14)' : 'rgba(229, 184, 92, 0.18)';
        ctx.strokeStyle = warn;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - size);
        ctx.lineTo(cx + size, cy + size * 0.78);
        ctx.lineTo(cx - size, cy + size * 0.78);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = warn;
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('I', cx, cy + 2);

        ctx.fillStyle = textMain;
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`${qty}`, cx, cy + size + 12);
        ctx.fillStyle = warn;
        ctx.font = '9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`${days.toFixed(2)}d`, cx, cy + size + 24);
      };

      // Top tier: Supplier (left), Production Control (center), Customer (right)
      const topY = 20;
      const factoryW = 112;
      const factoryH = 56;
      const supplierX = 24;
      const customerX = canvasW - factoryW - 24;
      const erpW = 210;
      const erpH = 48;
      const erpX = (canvasW - erpW) / 2;
      const erpY = topY + 6;

      drawFactoryIcon(
        supplierX,
        topY,
        factoryW,
        factoryH,
        config.supplierName,
        lang === 'zh' ? '供应商' : 'Supplier',
      );
      drawFactoryIcon(
        customerX,
        topY,
        factoryW,
        factoryH,
        config.customerName,
        `${config.dailyDemand}/d · T=${analysis.taktTimeSec.toFixed(1)}s`,
      );

      // Production Control / ERP Box
      drawRoundedRect(erpX, erpY, erpW, erpH, 6);
      ctx.fillStyle = cardBg;
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = accentSoft;
      ctx.font = '600 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lang === 'zh' ? '生产计划与控制 (ERP / MRP)' : 'Production Control (ERP)', erpX + erpW / 2, erpY + 17);
      ctx.fillStyle = textMuted;
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        `Takt = ${analysis.taktTimeSec.toFixed(1)}s  |  PCE = ${analysis.pcePct.toFixed(2)}%`,
        erpX + erpW / 2,
        erpY + 34,
      );

      // Information arrows: Customer -> ERP -> Supplier
      drawArrow(customerX, topY + 28, erpX + erpW + 4, erpY + 24, accent, true);
      drawArrow(erpX, erpY + 24, supplierX + factoryW + 4, topY + 28, accent, true);

      // Middle tier: Process boxes & WIP triangles
      const hitRects: HitRect[] = [];
      const procY = 148;
      const procW = 128;
      const procH = 126;
      const startX = 64;
      const endX = canvasW - 140;
      const usableW = Math.max(200, endX - startX);
      const stride = n > 0 ? usableW / n : usableW;

      const ladderTopY = 332; // NVA (Wait)
      const ladderBotY = 368; // VA (Cycle Time)
      const ladderPoints: { xStart: number; xEnd: number; type: 'nva' | 'va'; label: string }[] = [];

      let prevRight = supplierX + factoryW * 0.5;

      config.processes.forEach((proc, idx) => {
        const pm = analysis.processMetrics[idx];
        const centerX = startX + stride * (idx + 0.5) + 18;
        const boxX = centerX - procW / 2;
        const wipX = boxX - Math.min(34, (stride - procW) * 0.45);
        const wipY = procY + 56;

        // Material flow line from previous node to WIP
        const flowColor = proc.flowMode === 'pull' ? ok : textMuted;
        if (idx === 0) {
          drawArrow(prevRight, topY + factoryH + 2, wipX - 16, wipY - 6, flowColor, false);
        } else {
          drawArrow(prevRight + 4, procY + 56, wipX - 18, wipY, flowColor, proc.flowMode === 'push');
        }

        // WIP triangle before process
        drawWipTriangle(wipX, wipY, proc.wipBefore, pm.wipWaitDays);
        drawArrow(wipX + 16, wipY, boxX - 4, procY + 56, flowColor, false);

        // Info flow arrow from ERP down to process
        drawArrow(erpX + erpW / 2, erpY + erpH + 2, centerX, procY - 6, accent, true);

        // Process card
        const isSelected = proc.id === selectedProcessId;
        const isBottle = pm.isBottleneck;
        drawRoundedRect(boxX, procY, procW, procH, 7);
        ctx.fillStyle = cardBg;
        ctx.fill();
        ctx.strokeStyle = isSelected ? accent : isBottle ? bad : border;
        ctx.lineWidth = isSelected ? 2.4 : isBottle ? 2 : 1.3;
        ctx.stroke();

        // Card header band
        drawRoundedRect(boxX + 1, procY + 1, procW - 2, 26, 6);
        ctx.fillStyle = isBottle
          ? isLight
            ? 'rgba(220, 38, 38, 0.12)'
            : 'rgba(224, 54, 54, 0.22)'
          : cardHeader;
        ctx.fill();

        ctx.fillStyle = isBottle ? bad : textMain;
        ctx.font = '600 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const title = proc.name.length > 13 ? `${proc.name.slice(0, 12)}…` : proc.name;
        ctx.fillText(title, centerX, procY + 14);

        // Data box rows inside process card
        const rows = [
          { k: 'C/T', v: `${proc.cycleTimeSec}s`, color: isBottle ? bad : ok },
          { k: 'C/O', v: `${proc.changeoverMin}m`, color: textMain },
          { k: 'Uptime', v: `${proc.uptimePct}%`, color: textMain },
          { k: 'FPY', v: `${proc.fpyPct}%`, color: textMain },
          { k: lang === 'zh' ? '人员' : 'Ops', v: `${proc.operators}`, color: accentSoft },
        ];
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        rows.forEach((r, rIdx) => {
          const ry = procY + 40 + rIdx * 16;
          ctx.fillStyle = textMuted;
          ctx.textAlign = 'left';
          ctx.fillText(r.k, boxX + 9, ry);
          ctx.fillStyle = r.color;
          ctx.textAlign = 'right';
          ctx.fillText(r.v, boxX + procW - 9, ry);
        });

        // Bottleneck badge
        if (isBottle) {
          ctx.fillStyle = bad;
          ctx.font = '700 9px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(lang === 'zh' ? '▲ 瓶颈 > Takt' : '▲ BOTTLENECK', centerX, procY - 12);
        }

        // Flow mode label
        ctx.fillStyle = proc.flowMode === 'pull' ? ok : textMuted;
        ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(proc.flowMode.toUpperCase(), wipX, wipY - 22);

        hitRects.push({ id: proc.id, x: boxX, y: procY, w: procW, h: procH });

        // Register time ladder segments
        ladderPoints.push({
          xStart: wipX - 24,
          xEnd: boxX,
          type: 'nva',
          label: `${pm.wipWaitDays.toFixed(2)}d`,
        });
        ladderPoints.push({
          xStart: boxX,
          xEnd: boxX + procW,
          type: 'va',
          label: `${proc.cycleTimeSec}s`,
        });

        prevRight = boxX + procW;
      });

      // Finished goods WIP triangle -> Customer
      const fgX = Math.min(canvasW - 90, prevRight + 44);
      const fgY = procY + 56;
      if (n > 0) {
        drawArrow(prevRight + 4, procY + 56, fgX - 18, fgY, ok, false);
        drawWipTriangle(fgX, fgY, config.finishedWip, analysis.finishedWaitDays);
        drawArrow(fgX + 12, fgY - 14, customerX + factoryW * 0.5, topY + factoryH + 4, ok, false);
        ladderPoints.push({
          xStart: fgX - 24,
          xEnd: fgX + 26,
          type: 'nva',
          label: `${analysis.finishedWaitDays.toFixed(2)}d`,
        });
      }

      // Bottom tier: Sawtooth Lead Time vs VA Time Ladder
      if (ladderPoints.length > 0) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ladderPoints.forEach((seg, i) => {
          const y = seg.type === 'nva' ? ladderTopY : ladderBotY;
          if (i === 0) {
            ctx.moveTo(seg.xStart, y);
          } else {
            ctx.lineTo(seg.xStart, y);
          }
          ctx.lineTo(seg.xEnd, y);
        });
        ctx.stroke();

        // Ladder segment labels
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ladderPoints.forEach((seg) => {
          const midX = (seg.xStart + seg.xEnd) / 2;
          if (seg.type === 'nva') {
            ctx.fillStyle = warn;
            ctx.textBaseline = 'bottom';
            ctx.fillText(seg.label, midX, ladderTopY - 5);
          } else {
            ctx.fillStyle = ok;
            ctx.textBaseline = 'top';
            ctx.fillText(seg.label, midX, ladderBotY + 6);
          }
        });

        // Right-side summary ladder box
        const sumW = 148;
        const sumH = 66;
        const sumX = canvasW - sumW - 20;
        const sumY = ladderTopY - 12;
        drawRoundedRect(sumX, sumY, sumW, sumH, 6);
        ctx.fillStyle = cardBg;
        ctx.fill();
        ctx.strokeStyle = border;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = warn;
        ctx.fillText(`Lead Time: ${analysis.totalLeadTimeDays.toFixed(2)} d`, sumX + 10, sumY + 16);
        ctx.fillStyle = ok;
        ctx.fillText(`VA Time:   ${analysis.totalVaSec.toFixed(0)} s`, sumX + 10, sumY + 34);
        ctx.fillStyle = accentSoft;
        ctx.fillText(`PCE:       ${analysis.pcePct.toFixed(2)}%`, sumX + 10, sumY + 52);
      }

      // Legend at bottom-left
      ctx.fillStyle = textMuted;
      ctx.font = '10px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        lang === 'zh'
          ? '提示：点击画布中的任意工序卡片即可在右侧编辑参数 · 虚线=信息流 · 黄色三角=WIP在制品库存'
          : 'Tip: Click any process box on canvas to edit parameters · Dashed = Info Flow · Triangle = WIP Inventory',
        24,
        canvasH - 16,
      );

      hitRectsRef.current = hitRects;
    }, [config, analysis, selectedProcessId, theme, lang, canvasW, canvasH]);

    const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvasW;
      const y = ((e.clientY - rect.top) / rect.height) * canvasH;
      const hit = hitRectsRef.current.find(
        (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h,
      );
      if (hit) {
        onSelectProcess(hit.id);
      }
    };

    return (
      <div
        ref={containerRef}
        className="w-full overflow-x-auto rounded-xl border border-[#2A2A2A] bg-[#101010]"
      >
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          style={{ width: `${canvasW}px`, height: `${canvasH}px`, display: 'block' }}
          className="cursor-pointer"
        />
      </div>
    );
  },
);

VSMCanvas.displayName = 'VSMCanvas';
