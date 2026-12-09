# AKIA-web 演进路线图（桌面端孪生与拓展）

[English](ROADMAP.en.md) | [返回 README](README.md)

`AKIA-web` 作为 AKIA 本地桌面软件的 Web 孪生与拓展端，围绕“**双端契约统一、本地优先部署、渐进能力拓展**”分阶段演进。

## Phase 1 — 双端契约冻结与运行模式切换（已完成）

- **双运行引擎开关**：支持在「浏览器离线本地计算（Standalone）」与「直连本地 AKIA FastAPI 桥接（Bridge Mode）」之间一键切换，实时显示连通状态与延迟。
- **统一数据客户端层**：抽象 `src/api/akiaClient.ts`，将 SPC、过程能力、OEE、线平衡、FMEA 统一收口到 `/api/v1/*` 契约接口（`schema_version: "1.0"`），前端页面代码对离线计算与后端桥接保持零感知。
- **工作区项目快照导入/导出**：支持导入导出标准 JSON 项目包（`.akia-web.json`），便于桌面端与 Web 端互传分析上下文与参数配置。

## Phase 2 — 车间局域网协同与实时看板增强（已完成）

- **WebSocket 实时数据流接入**：实时 SPC 看板支持在内置模拟流与 AKIA 本地 `server/app.py` WebSocket 实时事件总线之间一键切换，内置协议校验、断线退避重连与自动回退机制。
- **只读分享视图与大屏模式**：提供无侧栏车间 TV/平板全屏看板模式（支持 `Esc` 退出及 `?tab=live_monitor&tv=1&readonly=1` 直达链接），以及可选的会话级局域网访问令牌校验（延续无账号本地优先，不写入 URL 或快照）。
- **报告导出能力补齐**：在浏览器端支持直接打印/另存为 A4 PDF 质量汇总报告、导出防 XSS 独立 HTML 报告、多表标准化 Excel 工作簿（`.xlsx`）及 UTF-8 BOM CSV 表格。

## Phase 3 — 高级统计与工程模块拓展（已完成）

- **桥接优先 + 离线对等五大高级模块**：新增 **MSA 测量系统分析**（交叉双因素 ANOVA Gage R&R 与属性一致性 Cohen's κ）、**假设检验**（单样本 t / Welch 双样本 t / 单因素 ANOVA）、**回归分析**（线性与二次多项式 OLS 拟合及残差诊断）、**可靠性分析**（2 参数 Weibull 中位秩拟合、MTBF 与 B10/B50/B90 寿命曲线）及 **DOE 实验设计**（`2^2`/`2^3` 全因子正交矩阵、主效应/交互效应帕累托分析与最优工艺推荐），全部统一收口至 `/api/v1/*`（`schema_version: "1.0"`）契约。
- **已知值一致性回归测试扩展**：新增 `src/analysis/__tests__/phase3.test.ts`，覆盖特殊分布精确检验（Gamma / t / F）、AIAG Gage R&R、Cohen's κ、单/双样本 t 检验与单因素 ANOVA、线性/二次 OLS、Benard 中位秩 Weibull 及 `2^k` 全因子正交对比已知值基准。
