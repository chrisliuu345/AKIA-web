# AKIA Web — Personal IE & Quality Analysis

Web-based port of **AKIA v4.7.0** (originally a Python/PySide6 desktop application) migrated to **React + TypeScript + Vite** to run directly in the browser on Node.js.

## Ported Modules

- **SPC Control Charts**: I-MR, XBar-R, and XBar-S charts with all 8 Nelson special-cause detection rules and interactive Canvas charts.
- **Process Capability**: Normal capability analysis (Cp, Cpk, Pp, Ppk, Cpm, PPM, Expected Yield, Sigma Level, Jarque-Bera normality check, and distribution histogram).
- **IE Toolkit**:
  - **OEE Analysis**: Weighted Availability × Performance × Quality with group/shift bucketing and time-loss breakdown.
  - **Line Balancing**: LPT automatic station balancing with precedence constraints and before/after Yamazumi charts.
- **Engineering Workflow**:
  - **FMEA (PFMEA / DFMEA)**: Live RPN (S × O × D) scoring, risk grading, and one-click **FMEA → Control Plan** generation.
- **Live SPC Cloud Dashboard**: Real-time plant topology with station status lamps, manual downtime recording, live OEE, cost loss estimation, and streaming control charts.
- **Spreadsheet Import**: Client-side `.xlsx` / `.xls` / `.csv` worksheet loading via SheetJS plus built-in reproducible sample datasets.

## Run Locally

```bash
npm install
npm run dev
```

The development server runs on `http://0.0.0.0:3000`.

## License

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
