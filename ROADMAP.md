# AKIA-web 演进路线图（桌面端孪生与拓展）

[English](ROADMAP.en.md) | [返回 README](README.md)

`AKIA-web` 作为 AKIA 本地桌面软件的 Web 孪生与拓展端，围绕“**双端契约统一、本地优先部署、渐进能力拓展**”分阶段演进。

## Phase 1 — 双端契约冻结与运行模式切换（下一阶段优先）

- **双运行引擎开关**：支持在「浏览器离线本地计算（Standalone）」与「直连本地 AKIA FastAPI 桥接（Bridge Mode）」之间一键切换，实时显示连通状态与延迟。
- **统一数据客户端层**：抽象 `src/api/akiaClient.ts`，将 SPC、过程能力、OEE、线平衡、FMEA 统一收口到 `/api/v1/*` 契约接口（`schema_version: "1.0"`），前端页面代码对离线计算与后端桥接保持零感知。
- **工作区项目快照导入/导出**：支持导入导出标准 JSON 项目包（`.akia-web.json`），便于桌面端与 Web 端互传分析上下文与参数配置。

## Phase 2 — 车间局域网协同与实时看板增强

- **WebSocket 实时数据流接入**：将实时 SPC 看板从内置演示流扩展为可直连 AKIA 本地 `server/app.py` WebSocket 实时事件总线，展示真实设备采集的 SPC 点位、停机与 OEE 状态。
- **只读分享视图与大屏模式**：提供无侧栏车间 TV/平板全屏看板模式，以及可选的局域网只读访问令牌校验（延续无账号体系）。
- **报告导出能力补齐**：在浏览器端支持直接导出可打印 HTML / PDF 质量汇总报告与标准化 CSV/Excel 表格。

## Phase 3 — 高级统计与工程模块拓展

- **桥接优先扩展**：通过本地 AKIA Python 引擎桥接，低边际成本逐步拓展 MSA（Gage R&R / 属性一致）、假设检验（t 检验 / ANOVA）、回归分析、可靠性（Weibull / MTBF）及 DOE 实验设计页面。
- **已知值一致性回归测试**：在 `AKIA-web` 中引入 Vitest 单元测试，对齐 AKIA 原项目已知值基准，确保离线计算端与 Python 引擎数值完全一致。
