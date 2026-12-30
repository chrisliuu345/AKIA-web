import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Server,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_BRIDGE_CONFIG,
  probeBridgeHealth,
  validateBridgeUrl,
  type BridgeConfig,
  type BridgeHealthResult,
} from '../api/akiaClient';
import { NumberInput } from './NumberInput';

interface BridgeSettingsModalProps {
  open: boolean;
  config: BridgeConfig;
  health: BridgeHealthResult | null;
  lang: 'zh' | 'en';
  onClose: () => void;
  onSaveConfig: (next: BridgeConfig) => void;
  onHealthUpdate: (res: BridgeHealthResult) => void;
  onExportSnapshot: () => void;
  onImportSnapshotFile: (file: File) => void;
}

export const BridgeSettingsModal: React.FC<BridgeSettingsModalProps> = ({
  open,
  config,
  health,
  lang,
  onClose,
  onSaveConfig,
  onHealthUpdate,
  onExportSnapshot,
  onImportSnapshotFile,
}) => {
  const [mode, setMode] = useState(config.mode);
  const [baseUrl, setBaseUrl] = useState(config.baseUrl);
  const [wsPath, setWsPath] = useState(config.wsPath || DEFAULT_BRIDGE_CONFIG.wsPath || '/ws/live');
  const [timeoutMs, setTimeoutMs] = useState(config.timeoutMs);
  const [autoFallback, setAutoFallback] = useState(config.autoFallback);
  const [accessToken, setAccessToken] = useState(config.accessToken ?? '');
  const [showToken, setShowToken] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(config.mode);
    setBaseUrl(config.baseUrl);
    setWsPath(config.wsPath || DEFAULT_BRIDGE_CONFIG.wsPath || '/ws/live');
    setTimeoutMs(config.timeoutMs);
    setAutoFallback(config.autoFallback);
    setAccessToken(config.accessToken ?? '');
    setShowToken(false);
    setUrlError(null);
  }, [open, config]);

  if (!open) return null;

  const buildDraftConfig = (): BridgeConfig | null => {
    try {
      const normalized = validateBridgeUrl(baseUrl);
      setUrlError(null);
      return {
        mode,
        baseUrl: normalized,
        wsPath: wsPath.trim() ? (wsPath.trim().startsWith('/') ? wsPath.trim() : `/${wsPath.trim()}`) : '/ws/live',
        timeoutMs: Math.max(500, Math.min(30000, Number(timeoutMs) || 4000)),
        autoFallback,
        accessToken: accessToken.trim(),
      };
    } catch (err: any) {
      setUrlError(err?.message ?? 'Invalid URL');
      return null;
    }
  };

  const handleProbe = async () => {
    const draft = buildDraftConfig();
    if (!draft) return;
    setProbing(true);
    try {
      const res = await probeBridgeHealth(draft);
      onHealthUpdate(res);
    } finally {
      setProbing(false);
    }
  };

  const handleSave = () => {
    const draft = buildDraftConfig();
    if (!draft) return;
    onSaveConfig(draft);
    onClose();
  };

  const handleReset = () => {
    setMode(DEFAULT_BRIDGE_CONFIG.mode);
    setBaseUrl(DEFAULT_BRIDGE_CONFIG.baseUrl);
    setWsPath(DEFAULT_BRIDGE_CONFIG.wsPath ?? '/ws/live');
    setTimeoutMs(DEFAULT_BRIDGE_CONFIG.timeoutMs);
    setAutoFallback(DEFAULT_BRIDGE_CONFIG.autoFallback);
    setAccessToken('');
    setUrlError(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <div className="akia-modal-enter w-full max-w-[540px] rounded-xl border border-[#333333] bg-[#181818] text-[#EDEDED]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2A2A2A] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-medium text-[#EDEDED]">
              {lang === 'zh' ? '运行引擎与本地桥接配置' : 'Execution Engine & FastAPI Bridge'}
            </h3>
            <p className="mt-0.5 text-xs text-[#737373]">
              {lang === 'zh'
                ? '统一走 /api/v1/* (schema_version 1.0) · 离线计算与本地 Python 引擎无缝切换'
                : 'Unified /api/v1/* (schema_version 1.0) · Switch between browser and local Python bridge'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-[#737373] hover:bg-[#242424] hover:text-[#EDEDED]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 p-5">
          {/* Mode selector */}
          <div>
            <div className="mb-2 text-xs font-medium text-[#A3A3A3]">
              {lang === 'zh' ? '计算执行模式' : 'Execution Mode'}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('standalone')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  mode === 'standalone'
                    ? 'border-[#4F73DC] bg-[#1E2436]'
                    : 'border-[#2A2A2A] bg-[#1C1C1C] hover:border-[#444444]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-medium text-[#EDEDED]">
                  <Cpu className="h-3.5 w-3.5 text-[#8EABEA]" />
                  <span>{lang === 'zh' ? '离线本地引擎 (Standalone)' : 'Browser Standalone'}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#A3A3A3]">
                  {lang === 'zh'
                    ? '零依赖纯浏览器执行核心统计，适合单机离线演示与快速分析。'
                    : 'Runs directly in the browser with zero backend setup.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('bridge')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  mode === 'bridge'
                    ? 'border-[#4F73DC] bg-[#1E2436]'
                    : 'border-[#2A2A2A] bg-[#1C1C1C] hover:border-[#444444]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-medium text-[#EDEDED]">
                  <Server className="h-3.5 w-3.5 text-[#3E9B68]" />
                  <span>{lang === 'zh' ? '本地 FastAPI 桥接 (Bridge)' : 'Local FastAPI Bridge'}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#A3A3A3]">
                  {lang === 'zh'
                    ? '直连本地/局域网 AKIA Python 引擎，与桌面端 100% 数值同源。'
                    : 'Connects to local/LAN AKIA Python bridge for full desktop parity.'}
                </p>
              </button>
            </div>
          </div>

          {/* Bridge Endpoint Configuration */}
          <div className="space-y-3 rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[#A3A3A3]">
                  {lang === 'zh' ? 'FastAPI 桥接服务地址' : 'FastAPI Bridge Base URL'}
                </label>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => {
                    setBaseUrl(e.target.value);
                    if (urlError) setUrlError(null);
                  }}
                  placeholder="http://127.0.0.1:8000"
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] px-3 py-1.5 font-mono text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A3]">
                  {lang === 'zh' ? '超时 (ms)' : 'Timeout (ms)'}
                </label>
                <NumberInput
                  min={500}
                  max={30000}
                  step={500}
                  mono
                  value={timeoutMs}
                  onValueChange={(v) => setTimeoutMs(Number(v) || 4000)}
                />
              </div>
            </div>

            {/* WebSocket path & Optional LAN Access Token */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A3]">
                  {lang === 'zh' ? 'WebSocket 实时总线路径' : 'WebSocket Stream Path'}
                </label>
                <input
                  type="text"
                  value={wsPath}
                  onChange={(e) => setWsPath(e.target.value)}
                  placeholder="/ws/live"
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] px-3 py-1.5 font-mono text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWsPath('/ws/live')}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                      wsPath.trim() === '/ws/live'
                        ? 'border-[#4F73DC]/70 bg-[#1E2436] text-[#8EABEA]'
                        : 'border-[#333333] bg-[#141414] text-[#737373] hover:text-[#EDEDED]'
                    }`}
                  >
                    /ws/live ({lang === 'zh' ? '通用桥接' : 'Generic'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setWsPath('/ws/stream')}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                      wsPath.trim() === '/ws/stream'
                        ? 'border-[#3E9B68]/70 bg-[#1B2922] text-[#3E9B68]'
                        : 'border-[#333333] bg-[#141414] text-[#737373] hover:text-[#EDEDED]'
                    }`}
                  >
                    /ws/stream (AKIA-local)
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs text-[#A3A3A3]">
                  <KeyRound className="h-3 w-3 text-[#737373]" />
                  <span>
                    {lang === 'zh' ? '局域网访问令牌（可选）' : 'LAN Access Token (Optional)'}
                  </span>
                </label>
                <div className="flex items-center overflow-hidden rounded-lg border border-[#333333] bg-[#101010] focus-within:border-[#4F73DC]">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    placeholder={lang === 'zh' ? '无账号模式可留空' : 'Leave blank if open'}
                    autoComplete="off"
                    className="min-w-0 flex-1 bg-transparent px-3 py-1.5 font-mono text-xs text-[#EDEDED] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((s) => !s)}
                    className="px-2 py-1.5 text-[#737373] hover:text-[#EDEDED]"
                    aria-label={showToken ? 'Hide token' : 'Show token'}
                  >
                    {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <p className="mt-1 text-[10px] text-[#737373]">
                  {lang === 'zh'
                    ? '同时发送 Bearer 与 X-AKIA-Token；仅存 sessionStorage，不写入快照'
                    : 'Sends Bearer & X-AKIA-Token; sessionStorage only, never exported'}
                </p>
              </div>
            </div>

            {urlError && <div className="text-xs text-[#FF8080]">{urlError}</div>}

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#D4D4D4]">
              <input
                type="checkbox"
                checked={autoFallback}
                onChange={(e) => setAutoFallback(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#444444] bg-[#101010] accent-[#4F73DC]"
              />
              <span>
                {lang === 'zh'
                  ? '桥接不可达时自动回退至浏览器离线计算引擎（推荐）'
                  : 'Automatically fall back to standalone browser engine if bridge is unreachable'}
              </span>
            </label>

            {/* Probe Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2A2A2A] pt-3">
              <div className="flex items-center gap-2 text-xs">
                {health ? (
                  health.reachable ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#3E9B68]" />
                      <span className="text-[#3E9B68]">
                        {lang === 'zh' ? '已连通' : 'Reachable'}
                      </span>
                      <span className="font-mono text-[11px] text-[#A3A3A3] tabular-nums">
                        · {health.latencyMs}ms
                        {health.version ? ` · v${health.version}` : ''}
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-[#C4922A]" />
                      <span className="text-[#C4922A]">{health.detail}</span>
                      <span className="font-mono text-[11px] text-[#737373] tabular-nums">
                        · {health.checkedAt}
                      </span>
                    </>
                  )
                ) : (
                  <span className="text-[#737373]">
                    {lang === 'zh' ? '尚未探测本地桥接连通性' : 'Not probed yet'}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleProbe}
                disabled={probing}
                className="flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#242424] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${probing ? 'animate-spin' : ''}`} />
                <span>{lang === 'zh' ? '检测连接' : 'Test Connection'}</span>
              </button>
            </div>
          </div>

          {/* Cross-device Workspace Snapshot Exchange */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-4 py-3">
            <div>
              <div className="text-xs font-medium text-[#EDEDED]">
                {lang === 'zh' ? '跨端工作区快照 (.akia-web.json)' : 'Workspace Snapshot (.akia-web.json)'}
              </div>
              <div className="mt-0.5 text-[11px] text-[#737373]">
                {lang === 'zh'
                  ? '打包数据表、清洗历史、OEE、线平衡基线、FMEA/控制计划、质量特性/MSA 门禁/批次判定、VSM、鱼骨图与 8D 进度。'
                  : 'Bundle dataset, cleaning history, OEE, LB baseline, FMEA/CP, characteristics/MSA gate/AQL lots, VSM, Fishbone & 8D.'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportSnapshot}
                className="flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C]"
              >
                <Download className="h-3.5 w-3.5 text-[#A3A3A3]" />
                <span>{lang === 'zh' ? '导出快照' : 'Export'}</span>
              </button>
              <label className="flex cursor-pointer whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C]">
                <Upload className="h-3.5 w-3.5 text-[#A3A3A3]" />
                <span>{lang === 'zh' ? '导入快照' : 'Import'}</span>
                <input
                  type="file"
                  accept=".json,.akia-web.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      onImportSnapshotFile(f);
                      e.target.value = '';
                      onClose();
                    }
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#2A2A2A] px-5 py-3">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs text-[#737373] hover:text-[#EDEDED]"
          >
            {lang === 'zh' ? '恢复默认' : 'Reset defaults'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="akia-btn-secondary rounded-lg border border-[#333333] bg-[#1C1C1C] px-3.5 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#242424]"
            >
              {lang === 'zh' ? '取消' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="akia-btn-primary rounded-lg bg-[#E8E8E8] px-4 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
            >
              {lang === 'zh' ? '应用配置' : 'Apply'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
