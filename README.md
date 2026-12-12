# AKIA-web — 本地软件 Web 孪生与拓展端

[English](README.en.md) | [路线图](ROADMAP.md)

**AKIA-web** 是开源项目 **AKIA（Personal IE & Quality Analysis）** 桌面端软件的**独立 Web 孪生与拓展伴侣（Companion Web Twin & Extension）**，而非桌面版仓库的衍生分支或替代品。

## 项目定位与协作关系

- **本地优先、双端孪生**：AKIA 桌面端继续作为完整的本地工作站与硬件/串口采集宿主；`AKIA-web` 面向浏览器、平板与车间局域网，提供免安装、可断网运行的 PWA 交互工作台，延续无账号、本地优先的开源原则。
- **统一契约与 Web 原生特色**：遵循 AKIA 统一的 `schema_version: "1.0"` 数据契约，既支持纯浏览器离线运行全部核心分析，又预留可选 `/api/v1/*` 本地 FastAPI 桥接接入能力，并打造了 Data Explorer 交互清洗台、VSM 价值流图画布、跨模块异常一键带入 8D 闭环及深/浅/跟随系统热切换等网页端特色体验。
- **清晰边界**：底层串口/OPC-UA/Modbus/CMM 采集守护进程、本地系统钥匙串与原生 MCP stdio 服务仍归属 AKIA 本地宿主；`AKIA-web` 专注于跨设备交互分析、局域网实时看板与离线便携工作流。

## 当前内置能力（Phase 1–5 完整能力 · 基线 v4.7.0）

- **Data Explorer 数据清洗与探索台（Web 原生）**：在线双击编辑单元格、列排序筛选、缺失值均值/中位数填充与删除、1.5×IQR / |Z|>3 离群值检测与剔除、多数值列箱线图与对称 Pearson 相关性热力图；清洗结果直接生效全站并支持**一键还原原始数据**与清洗审计日志。
- **质量分析工具**：
  - **SPC 控制图**：I-MR、XBar-R、XBar-S 控制图、Nelson 八大判异规则，支持判异点**一键带入 8D 闭环**。
  - **过程能力分析**：Cp、Cpk、Pp、Ppk、Cpm、PPM、良率、Sigma 水平、Jarque-Bera 正态性检验、防重叠直方图及 Cpk 失格一键带入 8D。
  - **AQL 抽样检验**：ISO 2859-1 / GB/T 2828.1 字码查表、正常/加严/放宽箭头重定向与精确二项 OC 曲线。
- **IE 工具包**：
  - **OEE 分析**：按分组/班次加权计算 A×P×Q 及时间损失分解。
  - **生产线平衡（Line Balance）**：LPT + 前置约束自动排线与改善前后山积图对比。
  - **工时研究 & SMED 快速换模**：标准工时 / UPPH / 班次定员核算与 SMED 内外作业转换仿真。
  - **VSM 价值流图交互画布（Web 原生）**：可点击工序卡片、WIP 库存三角、推/拉物流与信息流箭头、自动绘制交付周期阶梯（Lead Time vs VA Time）、PCE % 与瓶颈预警，支持导出 PNG/JSON。
- **工程与质量改善闭环**：PFMEA / DFMEA 实时 RPN 与一键生成控制计划（Control Plan）；帕累托 80/20、6M 因果鱼骨图与 D1–D8 闭环追踪（接收 SPC / 能力 / Data Explorer 异常上下文）。
- **高级统计套件**：MSA（交叉双因素 ANOVA Gage R&R / 属性 Cohen's κ）、假设检验（单/双样本 t / 单因素 ANOVA）、回归分析（线性/二次 OLS 与残差诊断）、可靠性（Weibull / MTBF / B10 生存曲线）及 DOE（`2²`/`2³` 全因子实验设计）。
- **实时看板、报告与离线便携体验**：
  - **实时 SPC 云看板**：产线工位拓扑、停机与成本损失监控、WebSocket 实时流与无侧栏车间大屏 Kiosk / 只读模式。
  - **汇总报告与跨端快照**：浏览器直出 A4 PDF、防 XSS HTML、多表 `.xlsx` 与 CSV；支持 `.akia-web.json` 跨端工作区快照。
  - **主题热切换与 PWA 离线安装**：支持深色 / 浅色 / 跟随系统面板热切换、中英双语热切换、`Ctrl+K`/`⌘K` 命令面板、内置使用指南（`guide.html`）以及 Service Worker 自动缓存与 PWA 桌面/移动端安装。
  - **Web 孪生架构与 API 契约沙盒**：完整 Phase 1–5 模块迁移矩阵与 12 组 `/api/v1/*` 契约实时联调沙盒，支持导出规划书与 OpenAPI 3.1 草案。

## 本地运行与静态 Release 打包

需要 Node.js 20+：

```bash
npm install
npm run dev
```

开发服务默认监听 `http://0.0.0.0:3000`。

测试、检查、构建与通用静态部署 Release 打包：

```bash
npm test
npm run lint
npm run build
npm run release:static
```

执行 `npm run release:static` 将在本地 `release/` 目录生成包含完整离线 PWA 静态资源、`LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md`、`release-manifest.json` 与 `SHA256SUMS.txt` 的通用静态部署包（`.zip` 与 `.tar.gz`），可直接部署至任意静态 Web 服务器（Nginx / Caddy / IIS / GitHub Pages）。

## 开源合规与贡献约定

- **版本一致性**：应用版本号以 `src/analysis/constants.ts` 中的 `APP_VERSION` 与 `package.json` 保持同步。
- **数据与安全边界**：仓库内严禁提交真实生产数据、个人敏感信息、密钥或访问令牌；所有示例数据均为合成测试数据。
- **文档同步**：`README.md` 与 `README.en.md`、`ROADMAP.md` 与 `ROADMAP.en.md` 同步维护。

## 许可证

本项目遵循 **Apache License 2.0** 开源协议，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
