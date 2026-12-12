# AKIA-web — Web Twin & Extension Companion

[简体中文](README.md) | [Roadmap](ROADMAP.en.md)

**AKIA-web** is an independent **Web Twin & Extension Companion** for the open-source **AKIA (Personal IE & Quality Analysis)** desktop application—not a fork or branch replacement of the desktop repository.

## Positioning & Relationship with AKIA Desktop

- **Local-First Digital Twin**: AKIA Desktop remains the full-featured local workstation and hardware/device acquisition host; `AKIA-web` extends AKIA into browsers, tablets, and shop-floor LAN screens as an offline-ready installable PWA while preserving the account-free, local-first philosophy.
- **Shared Contract & Web-Native Differentiation**: Follows AKIA's unified `schema_version: "1.0"` contract for seamless offline computation and optional `/api/v1/*` FastAPI bridging, while adding browser-native workflows such as the interactive Data Explorer, visual VSM Value Stream Canvas, one-click Anomaly-to-8D escalation, and Dark/Light/System theme hot-switching.
- **Clear Host Boundary**: Serial/OPC-UA/Modbus/CMM connectors, OS secret storage, and native MCP stdio services remain on the AKIA local host; `AKIA-web` focuses on cross-device interactive analysis, LAN dashboards, and portable offline workflows.

## Included Modules (Phases 1–5 · Baseline v4.7.0)

- **Data Explorer Interactive Workbench (Web Native)**: Inline double-click cell editing, sorting/filtering, mean/median missing-value imputation, 1.5×IQR & |Z|>3 outlier removal, multi-column boxplots, and symmetric Pearson correlation heatmap—edits sync live across every downstream module with **one-click Restore Original Data** and a cleaning audit log.
- **Quality Tools**:
  - **SPC Control Charts**: I-MR, XBar-R, and XBar-S charts with all 8 Nelson rules and **one-click anomaly handoff to 8D**.
  - **Process Capability**: Cp, Cpk, Pp, Ppk, Cpm, PPM, Expected Yield, Sigma Level, Jarque-Bera normality check, collision-free histogram, and one-click Cpk failure escalation to 8D.
  - **AQL Acceptance Sampling**: ISO 2859-1 / GB/T 2828.1 code-letter lookup, Normal/Tightened/Reduced arrow redirection, and exact Binomial OC curves.
- **IE Toolkit**:
  - **OEE Analysis**: Weighted A × P × Q with group/shift bucketing and time-loss decomposition.
  - **Line Balancing**: LPT automatic station assignment with precedence constraints and Yamazumi comparison.
  - **Time Study & SMED**: Standard Time, UPPH, headcount planning, and SMED internal-to-external changeover simulation.
  - **Interactive VSM Canvas (Web Native)**: Clickable process cards, WIP inventory triangles, push/pull & info arrows, sawtooth Lead Time vs. VA Time ladder, PCE %, bottleneck highlighting, and PNG/JSON export.
- **Engineering & Quality Loop**: Live PFMEA / DFMEA RPN scoring with one-click **FMEA → Control Plan** generation; 80/20 Pareto, 6M Fishbone diagram, and D1–D8 closed-loop tracking wired to receive live anomalies from SPC, Capability, and Data Explorer.
- **Advanced Statistical Suite**: MSA (Crossed 2-Way ANOVA Gage R&R & Attribute Cohen's Kappa), Hypothesis Testing (1-sample/Welch 2-sample t & 1-Way ANOVA), Regression (Linear/Quadratic OLS with residual diagnostics), Reliability (2-parameter Weibull, MTBF, B10/B50/B90 survival curve), and DOE (`2²`/`2³` Full Factorial).
- **Live Board, Reporting & Offline Portability**:
  - **Live SPC Dashboard**: Shop-floor topology, downtime & cost loss tracking, WebSocket streaming, and borderless TV Kiosk / Read-Only mode.
  - **Reports & Snapshots**: Print-ready A4 PDF, XSS-safe HTML, multi-sheet `.xlsx`, CSV, and portable `.akia-web.json` snapshots.
  - **Theme Hot-Switch & PWA Installability**: Dark / Light / Follow-System theme switcher, ZH/EN hot-switch, `Ctrl+K` / `⌘K` Command Palette, built-in User Guide (`guide.html`), and auto-updating offline Service Worker PWA support.
  - **Web Twin Planner & API Sandbox**: Synchronized Phase 1–5 parity matrix, 12 live-executable `/api/v1/*` contract endpoints, plus Markdown plan & OpenAPI 3.1 draft export.

## Run Locally & Build Static Release

Requires Node.js 20+:

```bash
npm install
npm run dev
```

The development server listens on `http://0.0.0.0:3000`.

Tests, lint, production build, and static release packaging:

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
