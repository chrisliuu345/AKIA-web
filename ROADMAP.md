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

## Phase 4 — 质量工程闭环、AQL 抽样与 IE 深度工具拓展（已完成）

- **ISO 2859-1 / GB/T 2828.1 AQL 抽样检验**：完整实现样本量字码查表、正常/加严/放宽严格度与标准箭头重定向规则、精确二项分布 OC 特性曲线、AOQL/LTPD 风险指标及现场批量判定试算。
- **质量改善闭环（帕累托 · 6M 鱼骨图 · 8D）**：新增 80/20 关键少数排列图与质量成本估算、可实时编辑的 6M 因果鱼骨图 Canvas 渲染及 D1–D8 闭环进度追踪与报告导出。
- **IE 深度工具与全局命令面板**：新增秒表工时研究（标准工时 / UPPH / 班次定员核算）与 SMED 快速换模停机压缩仿真，并接入全局 `Ctrl+K` / `⌘K` 命令面板与全站使用指南（`guide.html`）。
- **Phase 4 已知值单测**：新增 `src/analysis/__tests__/phase4.test.ts`，覆盖 ISO 2859-1 标准查表与箭头重定向、精确二项分布 CDF、帕累托 80/20、标准工时与 SMED 换模指标回归验证。

## Phase 5 — Web 原生交互台、价值流画布与离线便携升级（已完成）

- **Data Explorer 完整交互台**：支持高密度表格排序筛选、单元格双击在线编辑、列级均值/中位数缺失填充、1.5×IQR 与 `|Z|>3` 离群剔除、多数值列箱线图及对称 Pearson 相关性矩阵热力图；清洗结果实时同步至全站分析引擎并保留不可变原始快照支持**一键还原原始数据**。
- **跨模块异常一键带入 8D 闭环**：在 SPC Nelson 判异、过程能力 Cpk 失格及 Data Explorer 离群检测处新增一键流转入口，自动非破坏性预填 6M 鱼骨图问题头与 8D（D2/D3/D4）异常证据并跳转闭环视图。
- **交互式 VSM 价值流图画布**：支持工序节点（C/T、C/O、Uptime、FPY、人数）与前置 WIP 库存三角可视化编辑、推/拉物流与信息流绘制、自动计算客户节拍 Takt、交付周期 Lead Time、增值时间 VA、过程周期效率 PCE % 及节拍瓶颈预警，支持高清 PNG 与 JSON 导出。
- **深/浅/跟随系统热切换、浅色统计图表与 PWA 离线安装**：新增三态面板风格热切换（深色 / 浅色 / 跟随系统）及全站 12 类统计图表浅色底高对比度自适应重绘、`vite-plugin-pwa` 离线缓存与合规多尺寸 PNG 图标、应用内安装按钮与 iOS 安装引导弹窗、离线状态横幅，以及 Rollup 依赖分包优化静态 Release 包体验。
- **架构与演进页、契约沙盒与双语文档同步**：将“架构与演进”页、Web 孪生迁移矩阵与 API 契约沙盒同步更新至 Phase 1–5 实际架构与 12 个实时联调端点，并同步更新中英文 README、路线图与 `phase5.test.ts` 已知值测试。

## Phase 6 — Phase 5 闭环补全、AKIA-local v4.9 实时流协议对齐与工程加固（已完成 · v4.8.0）

- **跨端工作区快照完整化与类型加固**：向后兼容扩展 `.akia-web.json`（`schema_version: "1.0"`），持久化原始数据表 `original_dataset`、清洗日志 `cleaning_log`、`vsm_config`、6M `fishbone` 与 `eight_d` 进度；修复 `ControlPlanRow.specLimit` 字段解析缺失问题并保留旧快照 `specification` 兼容回退。
- **动态规格限与 Dashboard/报告闭环**：新增 `inferDefaultSpecLimits` 按量纲自动推导自定义数据集默认规格限（示例数据保留精密轴套基准）；在 Dashboard 新增 VSM PCE % 与 8D 闭环进度卡片及智能诊断，并在 HTML/PDF 与多表 `.xlsx` 报告中补充 VSM 工序表及 8D/6M 鱼骨图章节（全量 XSS 转义）；统一消除硬编码版本号。
- **对齐 `AKIA-local` v4.9.x 实时看板协议**：鉴权头同时发送 `Authorization: Bearer` 与 `X-AKIA-Token`；健康探测兼容 `/api/devices` 与 HTTP 401 诊断；WebSocket 支持 `/ws/stream` 批量帧（`{"type":"batch","samples":[...]}`）及 `1008`/`1013` 关闭码识别，并在配置弹窗提供 `/ws/live` 与 `/ws/stream` 一键预设；实时看板支持 `/api/plant` 与 `/api/history` 初始化及 `/api/downtime` 停机同步。
- **工程基础设施与 CI 加固**：补充 `package-lock.json` 与 GitHub Actions CI（`tsc --noEmit`、`lint`、`test`、`build`、`release:static`），新增 `src/analysis/__tests__/phase6.test.ts` 回归测试并同步双语文档至 `v4.8.0`。

## Phase 7 — 质量特性闭环、可配置 MSA 门禁、批次视图与懒加载分包（已完成 · v4.9.0）

- **质量特性绑定与可配置量具门禁（`src/analysis/qualityClosure.ts`）**：串联控制计划行、测量列、规格限（USL/LSL/Target）、SPC 控制限（UCL/CL/LCL）与最近一次 MSA Gage R&R 结论；默认遵循 AIAG 第 4 版阈值（`%StudyVar ≤ 30%`、`ndc ≥ 5`，可实时调整）；门禁未通过时保留能力与 SPC 数值供复核，但在 UI、Dashboard、HTML/PDF 与 Excel 报告中显式标记「不得作为放行依据」及降级原因。
- **批次 / 班次综合判定闭环视图（`LotClosureTab.tsx`）**：新增第 21 个工作台视图，按批次/班次聚合样本量、均值/标准差、OOS、SPC Nelson 判异、批次 Cpk、AQL 抽样判定（可从 `AQLTab` 一键写入）及未关闭 8D 步骤数，自动判定「可放行 / 挂起复核 / 拒收隔离」并支持异常批次一键带入 8D 及 CSV/Excel 导出。
- **IE 工时 → 线平衡链路与基线对比**：`IEExtendedTab` 工时研究支持一键将确认的标准工时与推荐节拍推送至 `LineBalanceTab`；`LineBalanceTab` 新增基线保存与改善前后（平衡率 / 工位数 / 瓶颈周期）对比条。
- **快照扩展与 `React.lazy` 代码分割**：向后兼容扩展 `.akia-web.json` 持久化 `characteristics`、`msa_gate_config`、`lot_aql_records` 与 `line_balance_baseline`；将 21 个视图与 3 个弹窗全面改为 `React.lazy` 按需加载，消除 Vite `>500 kB` chunk 体积警告并新增 `src/analysis/__tests__/phase7.test.ts`。

