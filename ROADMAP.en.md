# AKIA-web Roadmap (Desktop Twin & Web Extension)

[简体中文](ROADMAP.md) | [Back to README](README.en.md)

`AKIA-web` evolves as the companion Web Twin & Extension of the AKIA local desktop suite under three principles: **unified contracts, local-first deployment, and progressive capability extension**.

## Phase 1 — Contract Freeze & Dual-Engine Mode Switch (Completed)

- **Dual Execution Mode**: One-click switch between **Browser Offline Mode (Standalone)** and **Local AKIA FastAPI Bridge Mode**, with live health/latency diagnostics.
- **Unified API Client Layer**: Introduce `src/api/akiaClient.ts` routing SPC, Capability, OEE, Line Balancing, and FMEA through the canonical `/api/v1/*` contract (`schema_version: "1.0"`), keeping UI views agnostic to local vs. bridged execution.
- **Workspace Snapshot Exchange**: Export and import structured JSON workspace snapshots (`.akia-web.json`) to move parameters and datasets cleanly between desktop and browser sessions.

## Phase 2 — Shop-Floor LAN Dashboards & Live Streaming (Completed)

- **Live WebSocket Integration**: Connect the Live SPC Dashboard directly to AKIA host `server/app.py` WebSocket streams (`ws://`/`wss://`) with schema validation, bounded reconnect backoff, and automatic fallback to the local simulator.
- **Shop-Floor TV / Tablet Kiosk View**: Borderless fullscreen TV dashboard (`Esc` to exit, `?tab=live_monitor&tv=1&readonly=1` shareable URL) plus optional session-scoped LAN access token lock (retaining the account-free local-first model with zero token leakage).
- **Structured Report Export**: Print-ready A4 HTML/PDF quality summary reports (XSS-escaped) and standardized multi-sheet Excel (`.xlsx`) / UTF-8 BOM CSV exports directly from the browser.

## Phase 3 — Advanced Statistical & Engineering Extensions (Completed)

- **Bridge-First + Offline-Parity Advanced Suite**: Delivered **MSA** (Crossed Two-Way ANOVA Gage R&R & Attribute Cohen's Kappa), **Hypothesis Testing** (One-Sample t, Welch Two-Sample t, One-Way ANOVA), **Regression Analysis** (Linear & Quadratic OLS with residual diagnostics), **Reliability Analysis** (2-Parameter Weibull via Benard median ranks, MTBF, and B10/B50/B90 survival curve), and **DOE** (`2^2`/`2^3` Full Factorial orthogonal matrices, Pareto effect ranking, and optimal setting recommendation)—all unified under `/api/v1/*` (`schema_version: "1.0"`).
- **Known-Value Parity Test Expansion**: Added `src/analysis/__tests__/phase3.test.ts` validating special distribution p-values (Gamma / Student-t / F), AIAG Gage R&R, Cohen's Kappa, t-test & ANOVA known sums of squares, linear/quadratic OLS recovery, synthetic Weibull parameter recovery, and exact `2^k` orthogonal contrasts.

## Phase 4 — Quality Engineering Loop, ISO 2859-1 AQL & IE Deep Toolkit (Completed)

- **ISO 2859-1 / GB/T 2828.1 AQL Acceptance Sampling**: Implemented full code-letter lookup, Normal/Tightened/Reduced inspection plans with standard arrow redirection, exact Binomial OC curves, LTPD/AOQL risk metrics, and instant lot accept/reject simulation.
- **Quality Improvement Loop (Pareto · 6M Fishbone · 8D)**: Delivered 80/20 Pareto ranking with cost impact, live-rendered 6M Ishikawa Fishbone canvas diagram, and D1–D8 closed-loop tracking with JSON export.
- **IE Deep Toolkit & Global Command Palette**: Added stopwatch Time Study (Normal/Standard Time, UPPH, operator headcount) and SMED changeover optimizer (Internal-to-External conversion & annual recovered hours), unified with a global `Ctrl+K` / `⌘K` Command Palette and built-in User Guide (`guide.html`).
- **Phase 4 Known-Value Tests**: Added `src/analysis/__tests__/phase4.test.ts` verifying ISO 2859-1 reference tables and arrow redirection, exact Binomial CDF, Pareto 80/20, Time Study, SMED savings, and `/api/v1/*` contract envelopes.

## Phase 5 — Web-Native Workbench, VSM Canvas & Offline Portability (Completed)

- **Data Explorer Interactive Workbench**: Added high-density sortable/filterable grid with inline double-click editing, column-level mean/median imputation, 1.5×IQR and `|Z|>3` outlier removal, multi-column boxplots, and symmetric Pearson correlation heatmap—cleaning changes propagate live across all downstream modules with an immutable snapshot for **one-click Restore Original Data**.
- **Cross-Module Anomaly-to-8D Handoff**: Added one-click escalation triggers in SPC (Nelson rule violations), Capability (Cpk/Ppk failure), and Data Explorer (IQR outliers) that non-destructively pre-populate the 6M Fishbone head and 8D steps D2/D3/D4.
- **Interactive VSM Value Stream Canvas**: Delivered a clickable high-DPI Canvas VSM editor with process cards (C/T, C/O, Uptime, FPY, operators), WIP inventory triangles, push/pull & info arrows, automatic sawtooth Lead Time vs. VA Time ladder, PCE %, bottleneck highlighting, and PNG/JSON export.
- **Dark/Light/System Theme, Light-Mode Charts & Offline PWA**: Added 3-mode panel theme switching (Dark / Light / Follow System) with reactive light-background rendering across all 12 statistical chart canvases, `vite-plugin-pwa` Service Worker caching with compliant PNG icons, in-app install prompt & iOS guide, offline status banner, and Rollup dependency chunk splitting for leaner static release bundles.
- **Architecture Page, Sandbox & Bilingual Docs Sync**: Synchronized the Architecture & Evolution view, Web Twin parity matrix, and 12-endpoint live API Contract Sandbox to reflect Phases 1–5, updated `README.md`/`README.en.md` and `ROADMAP.md`/`ROADMAP.en.md`, and added `src/analysis/__tests__/phase5.test.ts`.

## Phase 6 — Phase 5 Closure, AKIA-local v4.9 Live Stream Alignment & Engineering Hardening (Completed · v4.8.0)

- **Workspace Snapshot Completeness & Type Fix**: Backward-compatibly extended `.akia-web.json` (`schema_version: "1.0"`) to persist `original_dataset`, `cleaning_log`, `vsm_config`, 6M `fishbone`, and `eight_d` progress; fixed `ControlPlanRow.specLimit` parsing with legacy `specification` fallback and explicit row typing.
- **Dynamic Spec Limits & Dashboard/Report Integration**: Added `inferDefaultSpecLimits` to infer scale-aware reference specs for custom datasets (preserving precision bushing defaults for sample data); added VSM PCE % and 8D closure KPI cards and smart findings to `DashboardTab`; added XSS-safe VSM & 8D/Fishbone sections to HTML/PDF and `.xlsx` reports; centralized hardcoded version labels to `APP_VERSION`.
- **`AKIA-local` v4.9.x Live Dashboard Compatibility**: Dual auth headers (`Authorization: Bearer` + `X-AKIA-Token`), `/api/devices` health probe fallback with explicit `HTTP 401` diagnostics, `/ws/stream` batch frame parsing (`{"type":"batch","samples":[...]}`) with `1008`/`1013` close-code handling, one-click `/ws/live` & `/ws/stream` presets in Bridge Settings, plus `/api/plant` & `/api/history` hydration and `/api/downtime` synchronization in `LiveMonitorTab`.
- **Engineering & CI Hardening**: Committed `package-lock.json` and GitHub Actions CI (`tsc --noEmit`, `lint`, `test`, `build`, `release:static`), added `src/analysis/__tests__/phase6.test.ts`, and synchronized bilingual documentation to `v4.8.0`.

## Phase 7 — Quality Characteristic Closure, Configurable MSA Gate, Lot View & Lazy Code Splitting (Completed · v4.9.0)

- **Quality Characteristic Binding & Configurable MSA Gate (`src/analysis/qualityClosure.ts`)**: Links Control Plan rows, measurement columns, specs (USL/LSL/Target), live SPC control limits (UCL/CL/LCL), and latest MSA Gage R&R snapshots. Defaults to AIAG 4th Ed thresholds (`%StudyVar ≤ 30%`, `ndc ≥ 5`, configurable live); when blocked, SPC/capability metrics remain computed for review while UI banners, Dashboard findings, and HTML/PDF/Excel reports explicitly downgrade them as **not valid for release**.
- **Batch / Shift Lot Closure View (`LotClosureTab.tsx`)**: Added the 21st workbench view aggregating per-lot N, mean/std, OOS, SPC Nelson violations, lot Cpk, linked AQL verdicts (recorded directly from `AQLTab`), and open 8D steps into `Release / Hold / Reject` verdicts with one-click 8D escalation and CSV/Excel export.
- **IE Time Study → Line Balance Chain & Baseline Delta**: `IEExtendedTab` pushes confirmed Standard Time elements and recommended Takt directly into `LineBalanceTab`, which adds baseline capture and before/after delta tracking (`Δ` balance rate, stations, bottleneck CT).
- **Snapshot Persistence & `React.lazy` Code Splitting**: Backward-compatibly extended `.akia-web.json` with `characteristics`, `msa_gate_config`, `lot_aql_records`, and `line_balance_baseline`; converted all 21 views and 3 modals to `React.lazy` chunks (eliminating Vite's `>500 kB` chunk warning) and added `src/analysis/__tests__/phase7.test.ts`.

