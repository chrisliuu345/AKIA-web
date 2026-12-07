import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { OEE_GOOD, OEE_WORLD_CLASS } from '../analysis/constants';

interface LiveSample {
  t: number;
  v: number;
}

interface LiveChannel {
  id: string;
  lineId: string;
  lineZh: string;
  lineEn: string;
  stationZh: string;
  stationEn: string;
  device: string;
  channel: string;
  usl: number;
  lsl: number;
  mean: number;
  sigma: number;
  pts: LiveSample[];
}

interface LineDowntime {
  down: boolean;
  reasonId: string;
  downtimeMin: number;
  unitCost: number;
  downtimeCostPerMin: number;
}

const REASON_CODES: { id: string; zh: string; en: string }[] = [
  { id: 'changeover', zh: '换模/调机', en: 'Changeover / Setup' },
  { id: 'material', zh: '来料异常', en: 'Incoming Material' },
  { id: 'breakdown', zh: '设备故障', en: 'Equipment Breakdown' },
  { id: 'starved', zh: '待料', en: 'Material Starved' },
  { id: 'fai', zh: '首检确认', en: 'First-Article Check' },
];

function getReasonLabel(id: string, lang: 'zh' | 'en'): string {
  const found = REASON_CODES.find((r) => r.id === id);
  if (!found) return id;
  return lang === 'zh' ? found.zh : found.en;
}

function seedChannelPoints(mean: number, sigma: number, count = 48): LiveSample[] {
  const now = Math.floor(Date.now() / 1000);
  const out: LiveSample[] = [];
  for (let i = count; i > 0; i--) {
    const noise = (Math.sin(i * 1.7 + mean) + Math.cos(i * 2.9)) * 0.5 * sigma;
    out.push({ t: now - i * 2, v: Number((mean + noise).toFixed(4)) });
  }
  return out;
}

const INITIAL_CHANNELS: LiveChannel[] = [
  {
    id: 'CNC-01:diameter',
    lineId: 'line-a',
    lineZh: '产线 A · 精密轴套',
    lineEn: 'Line A · Precision Bushing',
    stationZh: 'OP10 精车',
    stationEn: 'OP10 Finish Turning',
    device: 'CNC-01',
    channel: 'diameter',
    usl: 10.2,
    lsl: 9.8,
    mean: 10.0,
    sigma: 0.06,
    pts: seedChannelPoints(10.0, 0.06),
  },
  {
    id: 'CMM-02:flatness',
    lineId: 'line-a',
    lineZh: '产线 A · 精密轴套',
    lineEn: 'Line A · Precision Bushing',
    stationZh: 'OP20 三坐标',
    stationEn: 'OP20 CMM Inspection',
    device: 'CMM-02',
    channel: 'flatness',
    usl: 0.05,
    lsl: 0.0,
    mean: 0.024,
    sigma: 0.008,
    pts: seedChannelPoints(0.024, 0.008),
  },
  {
    id: 'SMT-03:solder_temp',
    lineId: 'line-b',
    lineZh: '产线 B · 控制板回流焊',
    lineEn: 'Line B · Controller Reflow',
    stationZh: 'OP30 回流焊区',
    stationEn: 'OP30 Reflow Zone',
    device: 'SMT-03',
    channel: 'solder_temp',
    usl: 252.0,
    lsl: 238.0,
    mean: 245.0,
    sigma: 2.3,
    pts: seedChannelPoints(245.0, 2.3),
  },
];

const LiveMiniCanvas: React.FC<{ channel: LiveChannel }> = ({ channel }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(260, cv.clientWidth || 440);
    const cssH = 175;
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = { left: 52, right: 12, top: 14, bottom: 22 };
    const x0 = pad.left;
    const y0 = pad.top;
    const x1 = cssW - pad.right;
    const y1 = cssH - pad.bottom;
    const w = x1 - x0;
    const h = y1 - y0;

    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, cssW, cssH);

    const pts = channel.pts;
    if (pts.length === 0) return;

    const vs = pts.map((p) => p.v);
    vs.push(channel.usl, channel.lsl);
    let lo = Math.min(...vs);
    let hi = Math.max(...vs);
    if (hi === lo) {
      hi += 1;
      lo -= 1;
    }
    const yPad = (hi - lo) * 0.12;
    lo -= yPad;
    hi += yPad;

    const X = (i: number) => x0 + (pts.length <= 1 ? w / 2 : (i / (pts.length - 1)) * w);
    const Y = (v: number) => y1 - ((v - lo) / (hi - lo)) * h;

    // Grid
    ctx.strokeStyle = '#2A2A2A';
    ctx.lineWidth = 1;
    ctx.font = '11px "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let t = 0; t <= 4; t++) {
      const val = lo + ((hi - lo) * t) / 4;
      const py = Math.round(Y(val)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.fillStyle = '#737373';
      ctx.fillText(val.toFixed(Math.abs(hi - lo) < 2 ? 3 : 1), x0 - 6, py);
    }

    // Spec shading & lines matching server/dashboard.html
    ctx.fillStyle = 'rgba(224,0,0,0.07)';
    ctx.fillRect(x0, y0, w, Math.max(0, Y(channel.usl) - y0));
    ctx.fillRect(x0, Y(channel.lsl), w, Math.max(0, y1 - Y(channel.lsl)));

    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#9A3A62';
    ctx.lineWidth = 1.4;
    for (const [val, lbl] of [
      [channel.usl, 'USL'],
      [channel.lsl, 'LSL'],
    ] as const) {
      const py = Y(val);
      ctx.beginPath();
      ctx.moveTo(x0, py);
      ctx.lineTo(x1, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(154,58,98,0.88)';
      const txt = `${lbl} ${val}`;
      const tw = ctx.measureText(txt).width + 10;
      ctx.fillRect(x1 - tw, py - 8, tw, 16);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(txt, x1 - tw / 2, py);
      ctx.setLineDash([5, 4]);
    }
    ctx.restore();

    // Area + line
    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, 'rgba(79,115,220,0.28)');
    grad.addColorStop(1, 'rgba(79,115,220,0)');
    ctx.beginPath();
    pts.forEach((p, i) => {
      const px = X(i);
      const py = Y(p.v);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = '#4F73DC';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.lineTo(X(pts.length - 1), y1);
    ctx.lineTo(X(0), y1);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // OOS dots
    pts.forEach((p, i) => {
      if (p.v > channel.usl || p.v < channel.lsl) {
        ctx.beginPath();
        ctx.fillStyle = '#E00000';
        ctx.arc(X(i), Y(p.v), 4, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Latest point pulse
    const last = pts[pts.length - 1];
    const lx = X(pts.length - 1);
    const ly = Y(last.v);
    const oos = last.v > channel.usl || last.v < channel.lsl;
    ctx.beginPath();
    ctx.fillStyle = oos ? '#E00000' : '#4F73DC';
    ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }, [channel]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full rounded-lg border border-[#2A2A2A] bg-[#141414]"
      style={{ height: 175 }}
    />
  );
};

export const LiveMonitorTab: React.FC<{ lang: 'zh' | 'en' }> = ({ lang }) => {
  const [running, setRunning] = useState(true);
  const [channels, setChannels] = useState<LiveChannel[]>(INITIAL_CHANNELS);
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('zh-CN', { hour12: false }));
  const [selectedReason, setSelectedReason] = useState<Record<string, string>>({
    'line-a': REASON_CODES[0].id,
    'line-b': REASON_CODES[0].id,
  });
  const [downtime, setDowntime] = useState<Record<string, LineDowntime>>({
    'line-a': { down: false, reasonId: '', downtimeMin: 3.5, unitCost: 28, downtimeCostPerMin: 45 },
    'line-b': { down: false, reasonId: '', downtimeMin: 1.2, unitCost: 62, downtimeCostPerMin: 80 },
  });

  useEffect(() => {
    const t = setInterval(() => {
      setClock(new Date().toLocaleTimeString('zh-CN', { hour12: false }));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      const now = Math.floor(Date.now() / 1000);
      setChannels((prev) =>
        prev.map((ch) => {
          const isLineDown = downtime[ch.lineId]?.down;
          if (isLineDown) return ch;
          const u1 = Math.max(1e-6, Math.random());
          const u2 = Math.random();
          const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
          // Occasional out-of-spec excursion (~4%)
          const spike = Math.random() < 0.04 ? (Math.random() > 0.5 ? 3.5 : -3.5) * ch.sigma : 0;
          const val = Number((ch.mean + z * ch.sigma + spike).toFixed(4));
          const nextPts = [...ch.pts.slice(-79), { t: now, v: val }];
          return { ...ch, pts: nextPts };
        }),
      );
      setDowntime((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(next)) {
          if (next[k].down) {
            next[k] = { ...next[k], downtimeMin: Number((next[k].downtimeMin + 0.05).toFixed(2)) };
          }
        }
        return next;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, [running, downtime]);

  const lineIds = Array.from(new Set(channels.map((c) => c.lineId)));

  const lineStats = lineIds.map((lineId) => {
    const chs = channels.filter((c) => c.lineId === lineId);
    const lineName = lang === 'zh' ? chs[0].lineZh : chs[0].lineEn;
    const totalSamples = chs.reduce((s, c) => s + c.pts.length, 0);
    const totalOos = chs.reduce(
      (s, c) => s + c.pts.filter((p) => p.v > c.usl || p.v < c.lsl).length,
      0,
    );
    const dt = downtime[lineId];
    const avail = Math.max(0.4, Math.min(1, 1 - dt.downtimeMin / 60));
    const perf = dt.down ? 0 : 0.92;
    const qual = totalSamples > 0 ? (totalSamples - totalOos) / totalSamples : 1;
    const oee = avail * perf * qual;
    const scrapLoss = totalOos * dt.unitCost;
    const downLoss = dt.downtimeMin * dt.downtimeCostPerMin;
    return {
      lineId,
      lineName,
      chs,
      dt,
      totalSamples,
      totalOos,
      avail,
      perf,
      qual,
      oee,
      scrapLoss,
      downLoss,
      totalLoss: scrapLoss + downLoss,
    };
  });

  const avgOee = lineStats.reduce((s, l) => s + l.oee, 0) / Math.max(1, lineStats.length);
  const totalCost = lineStats.reduce((s, l) => s + l.totalLoss, 0);
  const alertStations = channels.filter((c) => {
    const last = c.pts[c.pts.length - 1];
    return last && (last.v > c.usl || last.v < c.lsl);
  }).length;

  return (
    <div className="h-full overflow-y-auto bg-[#141414]">
      {/* Sticky Topbar matching server/dashboard.html */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-4 border-b border-[#333333] bg-[#181818] px-5 py-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`h-3 w-3 rounded-full ${
              running ? 'bg-[#3E9B68] shadow-[0_0_0_4px_rgba(62,155,104,0.18)]' : 'bg-[#C4922A]'
            }`}
          />
          <div>
            <div className="text-sm font-medium text-[#EDEDED]">
              {lang === 'zh' ? 'AKIA 实时 SPC 云看板' : 'AKIA Real-Time SPC Cloud Dashboard'}
            </div>
            <div className="text-[11px] text-[#737373]">
              {lang === 'zh' ? 'Real-Time Quality Dashboard · 模拟工厂数据流' : 'Simulated Factory Telemetry Stream'}
            </div>
          </div>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          {[
            [lang === 'zh' ? '产线' : 'Lines', String(lineIds.length)],
            [lang === 'zh' ? '工位在线' : 'Online', `${channels.length}/${channels.length}`],
            [lang === 'zh' ? '平均 OEE' : 'Avg OEE', `${(avgOee * 100).toFixed(1)}%`],
            [lang === 'zh' ? '告警工位' : 'Alerts', String(alertStations)],
            [lang === 'zh' ? '成本损失' : 'Cost Loss', `¥${totalCost.toFixed(0)}`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3 py-1">
              <div className="text-[10px] text-[#737373]">{k}</div>
              <div className="text-sm font-semibold text-[#EDEDED] tabular-nums">{v}</div>
            </div>
          ))}

          <span className="font-mono text-xs text-[#A3A3A3] tabular-nums">{clock}</span>
          <button
            onClick={() => setRunning((r) => !r)}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#242424]"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? (lang === 'zh' ? '暂停流' : 'Pause') : lang === 'zh' ? '继续流' : 'Resume'}
          </button>
          <button
            onClick={() => setChannels(INITIAL_CHANNELS)}
            className="akia-btn-secondary rounded-lg border border-[#333333] bg-[#1C1C1C] p-1.5 text-[#A3A3A3] hover:border-[#5C5C5C] hover:bg-[#242424] hover:text-[#EDEDED]"
            title={lang === 'zh' ? '重置模拟数据流' : 'Reset telemetry stream'}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-4 p-5">
        {/* Plant Topology */}
        <section className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
          <div className="mb-3 flex flex-wrap items-baseline gap-3">
            <h3 className="border-l-4 border-[#5C5C5C] pl-2.5 text-sm font-semibold text-[#EDEDED]">
              {lang === 'zh' ? '产线拓扑' : 'Plant Topology'}
            </h3>
            <span className="text-xs text-[#737373]">
              {lang === 'zh'
                ? '工位状态灯：绿=正常 · 黄=超规格告警 · 红=产线停机'
                : 'Lamps: Green = Normal · Yellow = Out-of-Spec · Red = Line Down'}
            </span>
          </div>

          <div className="space-y-3">
            {lineStats.map((ls) => (
              <div key={ls.lineId} className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-3">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-semibold text-[#EDEDED]">{ls.lineName}</span>
                    <span className="text-xs text-[#737373] tabular-nums">
                      {lang === 'zh'
                        ? `单位成本 ¥${ls.dt.unitCost} · 停机 ¥${ls.dt.downtimeCostPerMin}/min`
                        : `Unit Cost ¥${ls.dt.unitCost} · Downtime ¥${ls.dt.downtimeCostPerMin}/min`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <select
                      value={selectedReason[ls.lineId] ?? REASON_CODES[0].id}
                      onChange={(e) =>
                        setSelectedReason((prev) => ({ ...prev, [ls.lineId]: e.target.value }))
                      }
                      className="rounded-md border border-[#333333] bg-[#1C1C1C] px-2 py-1 text-xs text-[#EDEDED]"
                    >
                      {REASON_CODES.map((rc) => (
                        <option key={rc.id} value={rc.id}>
                          {lang === 'zh' ? rc.zh : rc.en}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() =>
                        setDowntime((prev) => ({
                          ...prev,
                          [ls.lineId]: {
                            ...prev[ls.lineId],
                            down: true,
                            reasonId: selectedReason[ls.lineId] ?? REASON_CODES[0].id,
                          },
                        }))
                      }
                      className="akia-btn-primary rounded-lg bg-[#E8E8E8] px-2.5 py-1 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
                    >
                      {lang === 'zh' ? '停机' : 'Stop'}
                    </button>
                    <button
                      onClick={() =>
                        setDowntime((prev) => ({
                          ...prev,
                          [ls.lineId]: { ...prev[ls.lineId], down: false, reasonId: '' },
                        }))
                      }
                      className="akia-btn-secondary rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1 text-xs text-[#A3A3A3] hover:border-[#5C5C5C] hover:bg-[#242424] hover:text-[#EDEDED]"
                    >
                      {lang === 'zh' ? '恢复' : 'Resume'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {ls.chs.map((ch) => {
                    const last = ch.pts[ch.pts.length - 1];
                    const oos = last && (last.v > ch.usl || last.v < ch.lsl);
                    const state = ls.dt.down ? 'red' : oos ? 'yellow' : 'green';
                    const borderCls =
                      state === 'red'
                        ? 'border-l-[#E00000]'
                        : state === 'yellow'
                          ? 'border-l-[#C4922A]'
                          : 'border-l-[#3E9B68]';
                    const dotCls =
                      state === 'red'
                        ? 'bg-[#E00000] lamp-pulse'
                        : state === 'yellow'
                          ? 'bg-[#C4922A] lamp-pulse'
                          : 'bg-[#3E9B68]';
                    return (
                      <div
                        key={ch.id}
                        className={`min-w-[200px] rounded-lg border border-[#333333] border-l-4 bg-[#222222] px-3 py-2 ${borderCls}`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`h-2.5 w-2.5 rounded-full ${dotCls}`} />
                          <span className="text-xs font-semibold text-[#EDEDED]">
                            {lang === 'zh' ? ch.stationZh : ch.stationEn}
                          </span>
                          <span
                            className={`ml-auto text-[11px] ${
                              state === 'red'
                                ? 'text-[#E00000]'
                                : state === 'yellow'
                                  ? 'text-[#C4922A]'
                                  : 'text-[#3E9B68]'
                            }`}
                          >
                            {state === 'red'
                              ? lang === 'zh'
                                ? '停机'
                                : 'Down'
                              : state === 'yellow'
                                ? lang === 'zh'
                                  ? '超规格'
                                  : 'OOS'
                                : lang === 'zh'
                                  ? '正常'
                                  : 'OK'}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#A3A3A3]">
                          {ch.device} · {ch.channel}
                        </div>
                        <div className="mt-1.5 inline-block rounded border border-[#9A3A62]/45 bg-[#9A3A62]/15 px-1.5 py-0.5 text-[10px] text-[#F4A3C0] tabular-nums">
                          USL {ch.usl} / LSL {ch.lsl}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Live OEE + Cost Loss */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
            <h3 className="mb-3 border-l-4 border-[#5C5C5C] pl-2.5 text-sm font-semibold text-[#EDEDED]">
              {lang === 'zh' ? '实时 OEE' : 'Live OEE'}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {lineStats.map((ls) => {
                const color =
                  ls.oee >= OEE_WORLD_CLASS
                    ? 'text-[#3E9B68]'
                    : ls.oee >= OEE_GOOD
                      ? 'text-[#C4922A]'
                      : 'text-[#E00000]';
                return (
                  <div
                    key={ls.lineId}
                    className={`rounded-lg border bg-[#141414] p-3 ${
                      ls.dt.down ? 'border-[#E00000]/60' : 'border-[#2A2A2A]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-semibold text-[#EDEDED]">{ls.lineName}</span>
                      <span className="text-[11px] text-[#737373]">
                        {ls.dt.down
                          ? lang === 'zh'
                            ? `停机 (${getReasonLabel(ls.dt.reasonId, 'zh')})`
                            : `Down (${getReasonLabel(ls.dt.reasonId, 'en')})`
                          : lang === 'zh'
                            ? '运行中'
                            : 'Running'}
                      </span>
                    </div>
                    <div className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>
                      {(ls.oee * 100).toFixed(1)}%
                    </div>
                    <div className="mt-2 space-y-1.5 text-[11px] tabular-nums">
                      {[
                        ['A', ls.avail, '#4F73DC'],
                        ['P', ls.perf, '#8E7CFF'],
                        ['Q', ls.qual, '#3E9B68'],
                      ].map(([k, v, c]) => (
                        <div key={String(k)} className="grid grid-cols-[16px_1fr_42px] items-center gap-1.5">
                          <span className="text-[#A3A3A3]">{k}</span>
                          <div className="h-2 overflow-hidden rounded bg-[#222222]">
                            <div
                              className="h-full rounded"
                              style={{ width: `${(Number(v) * 100).toFixed(1)}%`, backgroundColor: String(c) }}
                            />
                          </div>
                          <span className="text-right text-[#EDEDED]">{(Number(v) * 100).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
            <h3 className="mb-3 border-l-4 border-[#5C5C5C] pl-2.5 text-sm font-semibold text-[#EDEDED]">
              {lang === 'zh' ? '成本损失估算' : 'Quality & Downtime Cost Loss'}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {lineStats.map((ls) => (
                <div key={ls.lineId} className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-[#EDEDED]">{ls.lineName}</span>
                    <span className="text-[11px] text-[#737373]">CNY</span>
                  </div>
                  <div
                    className={`mt-1 text-2xl font-semibold tabular-nums ${
                      ls.totalLoss > 0 ? 'text-[#E00000]' : 'text-[#3E9B68]'
                    }`}
                  >
                    ¥{ls.totalLoss.toFixed(1)}
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] text-[#A3A3A3] tabular-nums">
                    <div>
                      {lang === 'zh'
                        ? `超规格 ${ls.totalOos} 件 · 废品损失 ¥${ls.scrapLoss.toFixed(1)}`
                        : `OOS ${ls.totalOos} pcs · Scrap ¥${ls.scrapLoss.toFixed(1)}`}
                    </div>
                    <div>
                      {lang === 'zh'
                        ? `停机 ${ls.dt.downtimeMin.toFixed(1)} min · 停机损失 ¥${ls.downLoss.toFixed(1)}`
                        : `Downtime ${ls.dt.downtimeMin.toFixed(1)} min · Loss ¥${ls.downLoss.toFixed(1)}`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Real-Time Control Charts */}
        <section className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
          <div className="mb-3 flex flex-wrap items-baseline gap-3">
            <h3 className="border-l-4 border-[#5C5C5C] pl-2.5 text-sm font-semibold text-[#EDEDED]">
              {lang === 'zh' ? '实时控制图' : 'Real-Time Control Charts'}
            </h3>
            <span className="text-xs text-[#737373]">
              {lang === 'zh' ? '虚线 = USL/LSL 规格限 · 红点 = 超规格样本' : 'Dashed = USL/LSL · Red dot = Out-of-Spec'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            {channels.map((ch) => {
              const last = ch.pts[ch.pts.length - 1];
              const oos = last && (last.v > ch.usl || last.v < ch.lsl);
              const oosCount = ch.pts.filter((p) => p.v > ch.usl || p.v < ch.lsl).length;
              return (
                <div
                  key={ch.id}
                  className={`rounded-lg border bg-[#141414] p-3 ${
                    oos ? 'border-[#E00000]/60' : 'border-[#2A2A2A]'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-[#EDEDED]">{ch.device}</span>
                      <span className="ml-1.5 text-[11px] text-[#737373]">{ch.channel}</span>
                    </div>
                    <span
                      className={`text-base font-medium tabular-nums ${
                        oos ? 'text-[#E00000]' : 'text-[#EDEDED]'
                      }`}
                    >
                      {last ? last.v.toFixed(3) : '—'}
                    </span>
                  </div>
                  <div className="mb-2 flex flex-wrap gap-1.5 text-[10px]">
                    <span className="rounded border border-[#9A3A62]/45 bg-[#9A3A62]/15 px-1.5 py-0.5 text-[#F4A3C0] tabular-nums">
                      USL {ch.usl} · LSL {ch.lsl}
                    </span>
                    <span className="rounded border border-[#333333] bg-[#222222] px-1.5 py-0.5 text-[#A3A3A3]">
                      {lang === 'zh' ? `窗口 ${ch.pts.length} 点` : `Window ${ch.pts.length} pts`}
                    </span>
                    {oosCount > 0 && (
                      <span className="rounded border border-[#E00000]/40 bg-[#E00000]/15 px-1.5 py-0.5 text-[#FF6B6B]">
                        {lang === 'zh' ? `超规格 ${oosCount}` : `OOS ${oosCount}`}
                      </span>
                    )}
                  </div>
                  <LiveMiniCanvas channel={ch} />
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
