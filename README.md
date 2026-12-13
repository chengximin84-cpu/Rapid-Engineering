<div align="center">

<img src="docs/assets/logo.png" alt="极速工程 Logo" width="128" />

# 极速工程（Rapid-Engineering）

**纯本地硬件工程 AI Agent 桌面应用：把一句话硬件需求，变成可编辑、可验证、可增量修改、可下单的嘉立创 EDA 专业版工程（`.eprj3`）。**

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Electron](https://img.shields.io/badge/Electron-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-2B2E3A?logo=electron&logoColor=9FEAF9)
![JLCEDA Pro](https://img.shields.io/badge/JLCEDA%20Pro-.eprj3-1084fe)
![License](https://img.shields.io/badge/License-Apache%202.0-38d591)

</div>

---

## 产品定位

**极速工程（Rapid-Engineering）** 是一款面向电子与硬件工程场景的纯本地多智能体协同桌面端：

- **一句话需求 → 可下单 `.eprj3` 工程**：从需求澄清、器件选型、原理图、PCB 布局布线、BOM 核算到验证验收，全链路交付物对齐可在嘉立创 EDA 专业版直接打开、编辑与下单的 `.eprj3` 工程。
- **开箱即用的 6 位硬件工程角色**：首次启动自动初始化完整硬件研发团队，支持在群聊或单聊中协同推进，也可按需新建自定义角色。
- **纯本地运行与隐私可控**：所有对话、工程文件、密钥与验收案例均保存在本机；彻底移除云账号、订阅付费、团队云、云端桌面、手机中继与自动更新等非本地依赖。

## 核心能力

### 1. 内置 6 位硬件工程协同角色

首次启动默认自动创建以下 6 位硬件工程师（以纯色圆形头像区分），也可以在预设库中随时复用或新建自己的机器人：

| 角色 | 核心职责 | 主要输出物 |
|---|---|---|
| **需求澄清工程师**（总协调） | 将一句话需求拆解为功能、性能、接口、供电、结构、成本与认证约束，组织上下游交接并在项目完成时确认归档 | 冻结版硬件需求规格书、交接确认与验收案例归档 |
| **器件选型工程师** | 主控、电源、接口与保护器件选型，兼顾库存、封装与替代料 | 带立创商城 LCSC 料号、封装、价格与替代料的选型清单 |
| **原理图设计工程师** | 分页架构、电源树、网络命名规范、原理图绘制与 ERC 自检 | `.eprj3` 原理图工程与 ERC 自检记录 |
| **PCB 布局布线工程师** | 层叠规划、关键高速/电源布线、阻抗与 DFM 规范检查 | `.eprj3` PCB 布局布线与 DRC/DFM 检查结果 |
| **BOM 与采购工程师** | BOM 汇总、立创商城库存与贴片（SMT）基础库核对、替代料与成本核算 | 可下单 BOM 表、SMT 核对清单与成本估算 |
| **硬件验证与验收工程师** | 制定上电、功能、边界与量产风险验证方案，复核整套 `.eprj3` 交付物 | 验证验收清单、风险报告与归档交接结论 |

### 2. 嘉立创 EDA 专业版与 MCP 深度集成

- 内置嘉立创 EDA 专业版面板（`LcedaPanel` / `electron/lceda-pane.mjs`），在应用内即可联动工程视图。
- 内置 [`packages/lceda-mcp`](packages/lceda-mcp/) 工具服务与 [`skills/lceda-pro`](skills/lceda-pro/) 硬件工程技能，支持 `.eprj3` 工程操作与流程编排。
- 保留立创商城（LCSC）Key 配置能力，便于器件查料与 BOM 采购核对。

### 3. 项目验收案例归档

- 整个硬件项目完成并经**需求澄清工程师**确认后，归档至侧边栏 **「验收案例」**（数据持久化在本地）。
- 支持随时查看项目摘要、需求规格、交付物清单与验收结论，一键复制 `.eprj3` 工程路径，并直接带上下文向工程师继续追问设计细节或发起增量修改。

### 4. 多模型引擎与本地扩展

- 支持接入本机已登录的 Agent CLI（如 Claude Code、Codex）以及外部模型供应商与自定义 API Key。
- 保留本地沙箱、本地浏览器控制、自定义 MCP 服务器、附件处理、定时任务与本地 TTS 语音播报。
- 默认全中文界面，支持在设置中实时切换语言而无需重启。

## 系统架构

```mermaid
flowchart LR
    subgraph Desktop ["Electron 桌面端 (electron/)"]
        UI["React + Vite 界面 (127.0.0.1:5199)"]
        EDA["嘉立创 EDA 专业版内嵌面板"]
    end
    subgraph Server ["本地 Harness 服务 (127.0.0.1:8799)"]
        API["HTTP API & WebSocket/SSE"]
        REG["模型驱动注册表 (server/drivers/)"]
        PRESET["硬件 6 角色预设与验收案例存储"]
    end
    subgraph Tools ["本地工具与模型"]
        LLM["本地 CLI / 外部模型 API"]
        MCP["lceda-mcp & 自定义 MCP"]
        FS["本地数据目录 & .eprj3 工程"]
    end
    UI <--> API
    EDA <--> Desktop
    API --> REG
    API --> PRESET
    REG --> LLM
    REG --> MCP
    PRESET --> FS
    MCP --> FS
```

### 目录结构

| 目录 | 说明 |
|---|---|
| `src/` | React 19 + Tailwind CSS 渲染层、全中文语言包（`src/locales/zh.json`）、验收案例与 EDA 面板组件 |
| `server/` | 本地 HTTP/WebSocket 服务、模型驱动、硬件预设（`server/hardware-presets.ts`）、验收案例存储与路由 |
| `electron/` | Electron 主进程、预加载桥接、启动界面（`startup-screen.mjs`）与嘉立创 EDA 面板集成（`lceda-pane.mjs`） |
| `packages/lceda-mcp/` | 面向嘉立创 EDA 专业版的本地 MCP Server |
| `skills/lceda-pro/` | 硬件工程 `.eprj3` 交付技能与规范 |
| `shared/` | 前后端共享契约与类型定义 |
| `docs/` | 预设说明、验证流程与工程设计文档 |

## 快速开始

### 环境要求

- **操作系统**：Windows 10/11（主力验证平台）、macOS 或 Linux x64
- **Node.js**：24+
- **包管理器**：pnpm（可通过 `corepack pnpm` 直接使用）
- **模型引擎**：至少配置一个可用的外部模型供应商 API Key，或本机已登录的 Agent CLI

### 从源码启动

```bash
git clone https://github.com/chengximin84-cpu/Rapid-Engineering.git
cd Rapid-Engineering
corepack pnpm install
```

分别启动本地服务、前端开发服务器与 Electron 桌面端：

```bash
# 终端 1：启动本地 Harness 服务（http://127.0.0.1:8799）
corepack pnpm dev:server

# 终端 2：启动前端 Vite 服务（http://127.0.0.1:5199）
corepack pnpm dev

# 终端 3：启动 Electron 桌面应用
corepack pnpm exec electron .
```

> 提示：如需使用隔离数据目录进行体验或测试（不读写本机默认数据目录），启动 `dev:server` 前可设置环境变量 `OMB_DATA_DIR=<临时目录路径>`。

### 常用开发与校验命令

```bash
corepack pnpm typecheck            # 前端 + 服务端 + 协议类型检查
corepack pnpm build                # 类型检查与前端生产构建
corepack pnpm check:electron       # Electron 主进程与模块语法检查
corepack pnpm exec vitest run src  # 前端单元测试
node --test electron/startup-tray.node-test.mjs  # 启动界面与托盘单测
```

## 开源协议与致谢

本项目采用 [Apache License 2.0](LICENSE) 开源发布。

**极速工程（Rapid-Engineering）** 基于开源项目 [OpenMausBot](https://github.com/milind-soni/OpenMausBot)（Apache License 2.0）进行深度裁剪与硬件工程化重构：移除了云端账号/团队/订阅/中继/语音通话模块，专注于纯本地多 Agent 硬件工程协同与嘉立创 EDA 专业版 `.eprj3` 交付闭环。

上游及所有第三方开源组件的版权与许可声明完整保留于 [NOTICE](NOTICE) 与 [LICENSING.md](LICENSING.md)。
