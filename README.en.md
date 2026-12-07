# AKIA-web — Web Twin & Extension Companion

[简体中文](README.md) | [Roadmap](ROADMAP.en.md)

**AKIA-web** is an independent **Web Twin & Extension Companion** for the open-source **AKIA (Personal IE & Quality Analysis)** desktop application—not a fork or branch replacement of the desktop repository.

## Positioning & Relationship with AKIA Desktop

- **Local-First Digital Twin**: AKIA Desktop remains the full-featured local workstation and hardware/device acquisition host; `AKIA-web` extends AKIA into browsers, tablets, and shop-floor LAN screens with zero-install access while preserving the account-free, local-first philosophy.
- **Shared Contract & Numeric Parity**: `AKIA-web` follows AKIA's unified `schema_version: "1.0"` contract. It runs core analyses locally in the browser for instant offline evaluation and ships with `/api/v1/*` contract definitions ready to bridge directly into AKIA's local Python `analysis/` and `core/` engines via the planned `v4.8` FastAPI Web Adapter.
- **Clear Host Boundary**: Serial/OPC-UA/Modbus/CMM connectors, OS secret storage, and native file watchers remain on the AKIA local host; `AKIA-web` focuses on cross-device interactive analysis, LAN live dashboards, and browser-native workflow extensions.

## Included Modules (Baseline v4.7.0)

- **SPC Control Charts**: I-MR, XBar-R, and XBar-S charts with all 8 Nelson special-cause rules on high-DPI HTML5 Canvas.
- **Process Capability**: Cp, Cpk, Pp, Ppk, Cpm, PPM, Expected Yield, Sigma Level, Jarque-Bera normality test, and distribution histogram.
- **IE Toolkit**:
  - **OEE Analysis**: Weighted Availability × Performance × Quality with group/shift bucketing and time-loss decomposition.
  - **Line Balancing**: LPT automatic station balancing with precedence constraints and before/after Yamazumi charts.
- **Engineering Workflow**: Live PFMEA / DFMEA RPN scoring, risk grading, and one-click **FMEA → Control Plan** generation.
- **Live SPC Dashboard**: Shop-floor station topology, manual downtime logging, live OEE, cost loss estimation, and streaming control charts.
- **v4.8 Web Adapter Planner & API Contract Sandbox**: Dual-entry architecture view, dynamic effort estimator, live `/api/v1/*` JSON contract sandbox, plus Markdown plan & OpenAPI 3.1 draft export.
- **Client-Side Spreadsheet Import**: Browser-local `.xlsx` / `.xls` / `.csv` parsing via SheetJS (no external data upload) with built-in synthetic sample datasets.

## Run Locally

Requires Node.js 20+:

```bash
npm install
npm run dev
```

The development server listens on `http://0.0.0.0:3000`.

Lint and production build:

```bash
npm run lint
npm run build
```

## Open-Source & Contribution Standards

- **Version Single Source of Truth**: Keep `src/analysis/constants.ts::APP_VERSION` and `package.json` synchronized.
- **Data & Security Hygiene**: Never commit real production data, sensitive personal data, secrets, or access tokens; all bundled datasets are synthetic.
- **Bilingual Documentation**: Maintain `README.md` / `README.en.md` and `ROADMAP.md` / `ROADMAP.en.md` in sync.

## License

Licensed under the **Apache License 2.0** — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
