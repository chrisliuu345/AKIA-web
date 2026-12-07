# AKIA-web — 本地软件 Web 孪生与拓展端

[English](README.en.md) | [路线图](ROADMAP.md)

**AKIA-web** 是开源项目 **AKIA（Personal IE & Quality Analysis）** 桌面端软件的**独立 Web 孪生与拓展伴侣（Companion Web Twin & Extension）**，而非桌面版仓库的衍生分支或替代品。

## 项目定位与协作关系

- **本地优先、双端孪生**：AKIA 桌面端继续作为完整的本地工作站与硬件/串口采集宿主；`AKIA-web` 作为面向浏览器、平板与车间局域网的免安装交互孪生端与拓展载体，延续无账号、本地优先的开源原则。
- **统一契约、算法一致**：`AKIA-web` 遵循 AKIA 统一的 `schema_version: "1.0"` 数据契约，既支持纯浏览器离线运行核心分析（便于快速演示、数据初筛与脱离安装环境使用），又面向 AKIA `v4.8` FastAPI 桥接层预留标准 `/api/v1/*` 接入协议，可无缝直连本地 Python `analysis/` 与 `core/` 引擎。
- **清晰边界**：底层串口/OPC-UA/Modbus/CMM 采集守护进程、本地系统钥匙串与原生文件监控仍归属 AKIA 本地宿主；`AKIA-web` 专注于跨设备交互分析、局域网实时看板与 Web 端拓展工作流。

## 当前内置能力（对应基线 v4.7.0）

- **SPC 控制图**：I-MR、XBar-R、XBar-S 控制图与 Nelson 八大判异规则，基于 Canvas 高清渲染。
- **过程能力分析**：Cp、Cpk、Pp、Ppk、Cpm、PPM、良率、Sigma 水平、Jarque-Bera 正态性检验与直方图分布。
- **IE 工具包**：
  - **OEE 分析**：按分组/班次加权计算时间开动率 × 性能开动率 × 良品率及时间损失分解。
  - **线平衡（Line Balance）**：基于 LPT 与前置约束的自动排线与改善前后山积图对比。
- **工程工具链**：PFMEA / DFMEA 实时 RPN 计算、风险分级与一键生成控制计划（Control Plan）。
- **实时 SPC 看板**：产线工位拓扑、停机与损失记录、实时 OEE 及流式控制图视图。
- **v4.8 Web 适配规划与 API 契约沙盒**：双端孪生架构拓扑、动态工程量测算器、5 组 `/api/v1/*` 契约实时联调沙盒，支持导出 Markdown 规划书与 OpenAPI 3.1 草案。
- **纯本地表格导入**：基于 SheetJS 在浏览器本地解析 `.xlsx` / `.xls` / `.csv`（数据不上传至任何外部服务器），并内置合成示例数据集。

## 本地运行

需要 Node.js 20+：

```bash
npm install
npm run dev
```

开发服务默认监听 `http://0.0.0.0:3000`。

构建与静态检查：

```bash
npm run lint
npm run build
```

## 开源合规与贡献约定

- **版本一致性**：应用版本号以 `src/analysis/constants.ts` 中的 `APP_VERSION` 与 `package.json` 保持同步。
- **数据与安全边界**：仓库内严禁提交真实生产数据、个人敏感信息、密钥或访问令牌；所有示例数据均为合成测试数据。
- **文档同步**：`README.md` 与 `README.en.md`、`ROADMAP.md` 与 `ROADMAP.en.md` 同步维护。

## 许可证

本项目遵循 **Apache License 2.0** 开源协议，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
