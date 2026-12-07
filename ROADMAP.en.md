# AKIA-web Roadmap (Desktop Twin & Web Extension)

[简体中文](ROADMAP.md) | [Back to README](README.en.md)

`AKIA-web` evolves as the companion Web Twin & Extension of the AKIA local desktop suite under three principles: **unified contracts, local-first deployment, and progressive capability extension**.

## Phase 1 — Contract Freeze & Dual-Engine Mode Switch (Next Priority)

- **Dual Execution Mode**: One-click switch between **Browser Offline Mode (Standalone)** and **Local AKIA FastAPI Bridge Mode**, with live health/latency diagnostics.
- **Unified API Client Layer**: Introduce `src/api/akiaClient.ts` routing SPC, Capability, OEE, Line Balancing, and FMEA through the canonical `/api/v1/*` contract (`schema_version: "1.0"`), keeping UI views agnostic to local vs. bridged execution.
- **Workspace Snapshot Exchange**: Export and import structured JSON workspace snapshots (`.akia-web.json`) to move parameters and datasets cleanly between desktop and browser sessions.

## Phase 2 — Shop-Floor LAN Dashboards & Live Streaming

- **Live WebSocket Integration**: Connect the Live SPC Dashboard directly to AKIA host `server/app.py` WebSocket streams for real-time station measurements, downtime events, and live OEE.
- **Shop-Floor TV / Tablet Kiosk View**: Full-screen borderless dashboard mode plus optional read-only LAN access passcode (retaining the account-free local-first model).
- **Structured Report Export**: Printable HTML/PDF quality summary reports and standardized Excel/CSV data exports directly from the browser.

## Phase 3 — Advanced Statistical & Engineering Extensions

- **Bridge-First Module Expansion**: Progressively expose MSA (Gage R&R / Attribute Agreement), Hypothesis Testing, Regression, Reliability (Weibull / MTBF), and DOE views backed by AKIA's Python engines.
- **Known-Value Parity Test Suite**: Add automated Vitest unit tests aligned with AKIA's known-value benchmarks to guarantee numeric parity between browser-local and Python engines.
