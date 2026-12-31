# AKIA-web — Web Twin & Extension Companion

[简体中文](README.md) | [Roadmap](ROADMAP.en.md)

**AKIA-web** is an independent **Web Twin & Extension Companion** for the open-source **AKIA (Personal IE & Quality Analysis)** desktop application—not a fork or branch replacement of the desktop repository.

## Positioning & Dual-Mode Architecture

- **Local-First, Zero-Upload Offline Workbench**: AKIA Desktop remains the full-featured local workstation and hardware acquisition host; `AKIA-web` extends AKIA to browsers, tablets, and shop-floor LAN screens as an offline-ready installable **PWA**, preserving the account-free, local-first philosophy where uploaded Excel/CSV files are parsed strictly in browser memory.
- **Dual-Mode Execution (Offline Engine + Optional Bridge)**:
  - **Browser Offline Mode (Default)**: Ships with native TypeScript statistical and engineering engines (`src/analysis/*`) verified by 54 regression unit tests, Service Worker precaching, and per-tab `React.lazy` code splitting for fast zero-network startup.
  - **Local FastAPI Bridge Mode (Optional)**: Routes through a unified client (`src/api/akiaClient.ts`) supporting 12 `/api/v1/*` REST contracts (`schema_version: "1.0"`) and WebSocket live streams, plus compatibility with `AKIA-local` v4.9.x live dashboard protocols (`Authorization: Bearer` auth, `/api/devices`, `/api/plant`, `/api/history`, `/api/downtime`, and `/ws/stream` batch frames).
- **Clear Host Boundary**: Serial / OPC-UA / Modbus / CMM acquisition daemons, OS keyrings, and native MCP stdio services stay on the AKIA local host; `AKIA-web` focuses on cross-device interactive analysis, shop-floor LAN dashboards, and web-native workflows.

## Built-In Capabilities & 21 Workbench Views (Phases 1–7 · Baseline v4.9.0)

| Domain | Included Views | Core Capabilities & Web-Native Highlights |
| :--- | :--- | :--- |
| **Data & EDA** | **Data Explorer (Web Native)** | Inline double-click cell editing, sorting/filtering, mean/median imputation, 1.5×IQR & `\|Z\|>3` outlier removal, multi-column boxplots, and symmetric Pearson correlation heatmap—edits sync live across every module with **one-click Restore Original Data** and an audit log |
| **Quality Tools** | **SPC Charts** · **Process Capability** · **AQL Sampling** · **Lot Closure** | I-MR / XBar-R / XBar-S with all 8 Nelson rules; Cp/Cpk/Pp/Ppk/Cpm, PPM, Jarque-Bera normality check, and collision-free histogram; ISO 2859-1 / GB/T 2828.1 sampling with lot verdict recording; configurable **MSA Release Gate** & batch/shift closure table |
| **IE Toolkit** | **OEE Analysis** · **Line Balance** · **Time Study / SMED** · **VSM Canvas (Web Native)** | Weighted group/shift OEE & time-loss breakdown; LPT precedence line balancing with baseline vs. retest comparison; Standard Time / UPPH push-to-Line-Balance & SMED simulation; clickable VSM canvas with WIP triangles, Lead Time vs. VA ladder, PCE %, bottleneck alerts, and PNG/JSON export |
| **Engineering & Loop** | **FMEA** · **Control Plan** · **Pareto / 6M Fishbone / 8D** | Live PFMEA/DFMEA RPN scoring & Control Plan characteristic/MSA binding; 80/20 Pareto, 6M Ishikawa Fishbone canvas, and D1–D8 closed-loop tracking wired for **one-click anomaly handoff from SPC, Capability, Data Explorer, and Lot Closure** |
| **Advanced Suite** | **MSA** · **Hypothesis Testing** · **Regression** · **Weibull Reliability** · **DOE Factorial** | Crossed 2-Way ANOVA Gage R&R (bindable to quality characteristics) & Attribute Cohen's Kappa; 1-sample/Welch 2-sample t & 1-Way ANOVA; Linear/Quadratic OLS with residuals; 2-parameter Weibull / MTBF / B10 survival curve; `2²`/`2³` Full Factorial orthogonal matrix & Pareto effects |
| **Monitoring, Reports & Architecture** | **Live SPC Cloud** · **Dashboard** · **Architecture & Evolution** · **Welcome** | Shop-floor topology, WebSocket streaming, borderless TV Kiosk & read-only share; A4 PDF, XSS-safe HTML, multi-sheet `.xlsx`, CSV & `.akia-web.json` snapshots; Phase 1–7 evolution roadmap, parity matrix & 12-endpoint API Contract Sandbox |

### UX & Offline Portability Highlights

- **Dark / Light / System Theme Hot-Switch (Including Light-Mode Statistical Charts)**: Both UI panels and all 12 statistical canvas/heatmap visualizations (SPC, Capability, Yamazumi, AQL OC, Pareto, Fishbone, SMED, MSA, Regression, Weibull, DOE, Live Monitor, Boxplot, and VSM) reactively switch to crisp light backgrounds with high-contrast grids and inks in light mode, with zero initial flash.
- **Installable Offline PWA & Code-Split Releases**: Integrated `vite-plugin-pwa` precaching with compliant PNG icons, in-app install prompt (plus iOS Safari instructions), offline banner, and Rollup dependency chunk splitting.
- **Productivity Features**: ZH/EN bilingual hot-switch, `Ctrl+K` / `⌘K` Command Palette, built-in User Guide (`guide.html`), and session analysis history.

## Run Locally & Build Static Release

Requires Node.js 20+:

```bash
npm install
npm run dev
```

The development server listens on `http://0.0.0.0:3000`.

Run known-value unit tests, lint, production build, and static release packaging:

```bash
npm test
npm run lint
npm run build
npm run release:static
```

Running `npm run release:static` creates generic static deployment archives (`.zip` and `.tar.gz`) in `release/` bundling the code-split PWA `dist/` output alongside `LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md`, `release-manifest.json`, and `SHA256SUMS.txt`—ready for Nginx, Caddy, IIS, or GitHub Pages.

## Open-Source & Contribution Standards

- **Version Single Source of Truth**: Keep `src/analysis/constants.ts::APP_VERSION` and `package.json` synchronized.
- **Data & Security Hygiene**: Never commit real production data, sensitive personal data, secrets, or access tokens; all bundled datasets are synthetic.
- **Bilingual Documentation**: Maintain `README.md` / `README.en.md` and `ROADMAP.md` / `ROADMAP.en.md` in sync.

## License

Licensed under the **Apache License 2.0** — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
