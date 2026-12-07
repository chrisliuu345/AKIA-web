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

## Phase 3 — Advanced Statistical & Engineering Extensions (Next)

- **Bridge-First Module Expansion**: Progressively expose MSA (Gage R&R / Attribute Agreement), Hypothesis Testing, Regression, Reliability (Weibull / MTBF), and DOE views backed by AKIA's Python engines.
- **Known-Value Parity Test Expansion**: Continuously expand the Vitest known-value regression suite to guarantee numeric parity between browser-local and Python engines across new modules.
