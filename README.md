# AKIA-web — 本地软件 Web 孪生与拓展端

[English](README.en.md) | [演进路线图](ROADMAP.md)

**AKIA-web** 是开源项目 **AKIA（Personal IE & Quality Analysis）** 桌面端软件的**独立 Web 孪生与拓展伴侣（Companion Web Twin & Extension）**，而非桌面版仓库的衍生分支或替代品。

## 项目定位与双模式架构

- **本地优先、零上传离线运行**：AKIA 桌面端继续作为完整的本地工作站与硬件/串口采集宿主；`AKIA-web` 面向浏览器、平板与车间局域网，提供免安装、可断网运行的 **PWA 交互工作台**，延续“无账号、本地优先”的开源原则，导入的 Excel/CSV 表格仅在浏览器内存本地解析。
- **双模式运行架构（离线引擎 + 可选桥接）**：
  - **纯浏览器离线模式（默认）**：内置 TypeScript 统计与工程计算引擎（`src/analysis/*`），通过 54 项回归单测保障数值与协议准确度，配合 Service Worker 预缓存与按页签 `React.lazy` 分包实现极速断网即用。
  - **本地 FastAPI 桥接模式（可选）**：统一通过 `src/api/akiaClient.ts` 对接 12 组 `/api/v1/*` REST 契约（`schema_version: "1.0"`）与 WebSocket 实时事件流，并兼容 `AKIA-local` v4.9.x 实时看板协议（`Authorization: Bearer` 鉴权、`/api/devices`、`/api/plant`、`/api/history`、`/api/downtime` 与 `/ws/stream` 批量帧）。
- **清晰宿主边界**：底层串口 / OPC-UA / Modbus / CMM 硬件采集守护进程、操作系统钥匙串与原生 MCP stdio 服务仍归属 AKIA 本地宿主；`AKIA-web` 专注于跨设备交互分析、局域网实时看板与 Web 原生协作体验。

## 内置能力与 21 个工作台视图（Phase 1–7 完整能力 · 基线 v4.9.0）

| 领域分类 | 内置工作台模块 | 核心能力与 Web 原生特色 |
| :--- | :--- | :--- |
| **数据清洗与探索** | **Data Explorer（Web 原生）** | 在线双击编辑单元格、排序筛选、均值/中位数缺失填充、1.5×IQR / `\|Z\|>3` 离群剔除、多数值列箱线图与对称 Pearson 相关性热力图；清洗结果实时生效全站并支持**一键还原原始数据**与审计日志 |
| **质量分析工具** | **SPC 控制图** · **过程能力** · **AQL 抽样检验** · **批次闭环** | I-MR / XBar-R / XBar-S 与 Nelson 八大判异；Cp/Cpk/Pp/Ppk/Cpm、PPM、Jarque-Bera 正态检验与防重叠直方图；ISO 2859-1 / GB/T 2828.1 抽样与批次判定写入；可配置 **MSA 量具门禁** 与批次/班次综合放行视图 |
| **IE 精益工具包** | **OEE 分析** · **生产线平衡** · **工时 / SMED** · **VSM 价值流图（Web 原生）** | 分组/班次加权 OEE 与时间损失分解；LPT + 前置约束自动排线与改善基线对比；标准工时/UPPH/定员一键推送至线平衡与 SMED 换模仿真；可点击 VSM 画布、WIP 库存三角、Lead Time/VA 阶梯、PCE %、瓶颈预警与 PNG/JSON 导出 |
| **工程与质量闭环** | **FMEA** · **控制计划** · **帕累托 / 6M 鱼骨图 / 8D** | PFMEA/DFMEA 实时 RPN、一键生成控制计划并绑定质量特性/量具状态；80/20 排列图、6M 因果鱼骨图与 D1–D8 闭环追踪；支持从 **SPC / 过程能力 / Data Explorer / 批次闭环异常一键带入 8D** |
| **高级统计套件** | **MSA** · **假设检验** · **回归分析** · **可靠性 Weibull** · **DOE 实验设计** | 交叉双因素 ANOVA Gage R&R（可一键绑定至质量特性）与属性 Cohen's κ；单/双样本 t 与单因素 ANOVA；线性/二次 OLS 与残差诊断；2 参数 Weibull / MTBF / B10 生存曲线；`2²`/`2³` 全因子正交矩阵与效应帕累托 |
| **看板、报告与演进** | **实时 SPC 监控** · **Dashboard 汇总** · **架构与演进** · **欢迎首页** | 产线工位拓扑、WebSocket 实时流、车间大屏 Kiosk / 只读分享；浏览器直出 A4 PDF、防 XSS HTML、多表 `.xlsx`、CSV 与 `.akia-web.json` 跨端快照；Phase 1–7 架构演进、迁移矩阵与 12 组 API 契约沙盒 |

### 交互体验与离线便携特性

- **深色 / 浅色 / 跟随系统三态热切换（含全站浅色底统计图表）**：面板与全部 12 类 Canvas/热力图统计图表（SPC、过程能力、山积图、AQL OC、帕累托、鱼骨图、SMED、MSA、回归、Weibull、DOE、实时监控、箱线图与 VSM）在浅色模式下均自动切换为高对比度浅色底与清晰网格配色，并消除首屏闪烁。
- **PWA 离线安装与静态分包**：集成 `vite-plugin-pwa` 自动预缓存与多尺寸合规图标，支持桌面/移动端应用内安装引导与断网横幅提示；通过 Rollup 依赖分包优化首屏加载体积。
- **效率工具**：中英双语热切换、`Ctrl+K` / `⌘K` 全局命令面板、内置使用指南（`guide.html`）及工作区历史记录追踪。

## 本地运行与静态 Release 打包

需要 Node.js 20+：

```bash
npm install
npm run dev
```

开发服务默认监听 `http://0.0.0.0:3000`。

运行已知值回归测试、静态检查、生产构建与通用静态部署包：

```bash
npm test
npm run lint
npm run build
npm run release:static
```

执行 `npm run release:static` 将在本地 `release/` 目录生成包含完整离线 PWA 静态产物、`LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md`、`release-manifest.json` 与 `SHA256SUMS.txt` 的通用静态部署归档（`.zip` 与 `.tar.gz`），可直接部署至任意静态 Web 服务器（Nginx / Caddy / IIS / GitHub Pages）。

## 开源合规与贡献约定

- **版本一致性**：应用版本号以 `src/analysis/constants.ts::APP_VERSION` 与 `package.json` 保持同步。
- **数据与安全边界**：仓库内严禁提交真实生产数据、个人敏感信息、密钥或访问令牌；所有示例数据均为合成测试数据。
- **文档同步**：`README.md` 与 `README.en.md`、`ROADMAP.md` 与 `ROADMAP.en.md` 同步维护。

## 许可证

本项目遵循 **Apache License 2.0** 开源协议，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
