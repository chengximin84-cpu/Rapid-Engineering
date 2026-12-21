<div align="center">

<img src="docs/assets/logo.png" alt="极速工程 Logo" width="128" />

# 极速工程（Rapid-Engineering）

**面向硬件小白与工程师的纯本地 AI 硬件开发桌面端：一句话需求 → 可编辑、可校验、可下单的嘉立创 EDA 专业版工程（`.eprj3`）。**

[![Release](https://img.shields.io/github/v/release/chengximin84-cpu/Rapid-Engineering?label=%E4%B8%8B%E8%BD%BD%E6%9C%80%E6%96%B0%E7%89%88&color=1084fe)](https://github.com/chengximin84-cpu/Rapid-Engineering/releases/latest)
![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D6?logo=windows&logoColor=white)
![JLCEDA Pro](https://img.shields.io/badge/JLCEDA%20Pro-V4.1.128%2B%20(.eprj3)-1084fe)
![License](https://img.shields.io/badge/License-Apache%202.0-38d591)

**[立即下载 Windows 安装包（Releases）](https://github.com/chengximin84-cpu/Rapid-Engineering/releases/latest)** · **[查看完整实战案例](docs/showcase/usb-typec-3v3-psu.md)** · **[使用步骤](#快速上手使用步骤)** · **[已适配程序清单](#目前适配的程序与环境)**

</div>

---

## 为什么做「极速工程」？

把“许愿式硬件”落到真正能打样焊出来的板子：

- **开箱即用的 6 位硬件工程团队 + 逐步确认护栏**：首次打开软件即自带 6 位中文硬件角色（需求澄清、器件选型、原理图、PCB、BOM 采购、硬件验证与验收）。默认每完成一步都会暂停向你汇报产出并等待你确认或提出修改意见；若想一次性跑完，只需在对话里写明「全自动 / 不用每步确认」即可开启全自动直通模式。
- **右侧原生停靠真实嘉立创 EDA 专业版窗口（预编译 Win32 S2 停靠引擎）**：不是网页版，也不是录屏画面——直接把本机 `lceda-pro.exe` 真实窗口停靠在应用右侧，**实时观看 AI 放器件、连线、布局布线**，同时鼠标键盘随时可以直接接手修改。内置构建期预编译 Win32 停靠助手（无运行时编译、不触发杀毒误拦）、自动探测常见安装目录、支持手动选择 `lceda-pro.exe` 与权限冲突诊断。
- **纯本地运行、零云端绑定**：所有工程文件、对话、API Key 与验收案例全部保存在本机，无账号登录、无订阅收费、无云端中继，全程可断网操作本地 `.eprj3` 工程。

---

## 实战案例：一句话生成的 USB Type-C 3.3V 电源板

> **用户输入的一句话需求**：
> “做一块简单的 USB Type-C 转 3.3V 电源板：Type-C 5V 输入，AMS1117-3.3 输出 3.3V/300mA，输入端加自恢复保险丝和 TVS，输出加 LED 指示灯与 2P 排针，板框 30×20mm、双层板、1.6mm 厚、四角 M2 安装孔，全部器件优先嘉立创基础库，5 片打样单板成本不超过 10 元，最终交付可在嘉立创 EDA 专业版打开并直接下单的 `.eprj3` 工程。”

### 实机成品截图（由内置 Agent 驱动嘉立创 EDA 专业版自动绘制并导出）

![USB Type-C 3.3V 电源板原理图](docs/assets/showcase-typec-3v3/schematic.png)

| PCB 顶层（30×20mm 双层板 1.6mm） | PCB 底层（GND 铺铜与过孔阵列） |
| --- | --- |
| ![PCB 顶层](docs/assets/showcase-typec-3v3/pcb-top.png) | ![PCB 底层](docs/assets/showcase-typec-3v3/pcb-bottom.png) |

### 完整项目执行过程一览

| 阶段 | 负责角色 | 实际产出与核验结果 |
| --- | --- | --- |
| **1. 需求澄清与排期** | 需求澄清工程师（总协调） | 约 28 秒输出《5 行需求确认卡》，识别为 ≤20 颗料小板启动**快车道**，自动补齐 CC1/CC2 下拉与双层板默认工艺并派单下游 |
| **2. 基础库选型** | 器件选型工程师 | 纯纸面选型（协议层隔离 `lceda-pro` MCP，不碰 `.eprj3`），约 90 秒输出全部 13 颗带真实 LCSC 编号的现货清单，预估器件成本 2–3 元/板 |
| **3. 原理图与 ERC** | 原理图设计工程师 | 通过内置 `lceda-pro` MCP 在嘉立创 EDA 新建 `usb_typec_3v3_psu.eprj3`，批量放件连线并绑定封装，**ERC 0 错误、0 警告** |
| **4. PCB 布局布线** | PCB 布局布线工程师 | 30×20mm 圆角板框 + 四角 M2 孔 + `AMS1117` 散热过孔阵列 + 双面 GND 覆铜 + `USB-C 3.3V PSU / 3V3 / GND / PWR` 清晰丝印，**DRC 0 违规、飞线 0** |
| **5. 制造包导出** | BOM 与采购工程师 | 自动导出 `BOM.csv/.xlsx`（11 项 13 颗料 LCSC 齐套）、`CPL.csv/.xlsx` 贴片坐标与 `Gerber.zip`（15 个制版文件，58.8 KB） |
| **6. 防呆复审与归档** | 硬件验证与验收工程师 → 需求澄清工程师 | 逐引脚只读复审 5 类致命坑全通过（**P0 缺陷 0 项**），输出《下单前防呆复审结论》《首板防炸板 5 步检查清单》并自动归档至侧栏 **「验收案例」** |

👉 查看完整 BOM 表、逐项复审证据与 5 步防炸板清单：[完整项目实战报告（`docs/showcase/usb-typec-3v3-psu.md`）](docs/showcase/usb-typec-3v3-psu.md)

---

## 下载程序（开箱即用）

前往 **[GitHub Releases 最新版本](https://github.com/chengximin84-cpu/Rapid-Engineering/releases/latest)** 下载 Windows 桌面端程序：

| 安装包 | 说明 | 适用人群 |
| --- | --- | --- |
| **`Rapid-Engineering-0.1.204-setup.exe`** | Windows x64 一键安装版（支持应用内自动检查与 `.blockmap` 差量更新，自动创建快捷方式） | 推荐大多数用户 |
| **`Rapid-Engineering-0.1.204-x64.zip`** | Windows x64 免安装绿色便携版（解压运行 `极速工程.exe`，支持检查新版本并一键跳转下载） | 喜欢免安装/便携使用 |

> 提示：由于开源安装包暂未购买商业代码签名证书，Windows Defender SmartScreen 首次运行时可能会提示「Windows 已保护你的电脑」，点击 **「更多信息」→「仍要运行」** 即可。安装版后续升级可在「设置 → 应用」或「关于」中点击检查更新（默认先提醒、点击后再差量下载，重启前自动归还嘉立创窗口且保留全部本地数据）。

---

## 快速上手使用步骤

### 第 1 步：安装并配置「嘉立创 EDA 专业版」客户端（必装）

1. 前往 [嘉立创 EDA 专业版官网](https://lceda.cn/page/download) 下载并安装桌面端专业版（推荐 **V4.1.128 及以上**，需自带 `lceda-pro` CLI）。
2. 打开嘉立创 EDA 专业版，在设置中将工程模式切换为 **`HALF_OFFLINE`（半离线本地工程模式）** 并重启客户端（注意以**普通用户权限**运行，避免与非管理员权限的极速工程发生 Windows UIPI 拦截）。
3. 应用会自动探测常见安装目录与 `PATH` 中的 `lceda-pro.exe`；若安装在自定义路径，打开右侧「嘉立创EDA」面板后点 **「选择 lceda-pro.exe」** 即可一键绑定并持久化生效。

### 第 2 步：启动「极速工程」并配置 AI 模型

1. 启动桌面端 **极速工程**，首次打开会自动初始化 6 位中文硬件工程师与内置 `lceda-pro` MCP 服务。
2. 点击左下角 **「设置」→「AI」**：
   - 若本机已安装并登录 **Antigravity / Qoder CLI / Claude Code / Codex / OpenCode / Gemini CLI** 等代理 CLI，系统会自动识别；
   - 或直接填入任意外部模型供应商的 API Key（OpenAI 兼容接口 / DeepSeek / Anthropic / Gemini / MiniMax / Mistral / Groq 等）。
3. **推荐模型档位搭配（又快又稳）**：
   - `需求澄清 / 器件选型 / BOM / 验证验收`：选默认或中低推理档（响应快、单轮 15–45 秒）；
   - `原理图设计 / PCB 布局布线`：选高推理/强代码模型（保证 `lceda_invoke` 坐标与布线准确）。

### 第 3 步：打开右侧「嘉立创 EDA」停靠面板

- 点击左侧栏 **「嘉立创EDA」**，本机嘉立创专业版窗口会自动无缝停靠到右侧面板内；
- 可拖动面板左侧分隔条自由调整宽度；打开「设置」或弹窗时会自动临时隐藏，再次点击左侧「嘉立创EDA」关闭时会自动缩小到任务栏（不关工程、不丢未保存改动）。

### 第 4 步：向「需求澄清工程师」发一句话许愿

- 选中顶部带皇冠标志的 **「需求澄清工程师」**，直接输入你想做的板子（例如：`做一块 Type-C 5V 转 3.3V 小电源板，30×20mm，带保险丝、电源灯和 2P 排针`）。
- 默认采用 **6 步逐步确认**：需求澄清 → 器件选型 → 原理图 → PCB → BOM 采购 → 硬件验证与验收，每完成一步都会暂停给你汇报本步产出与 2–3 个核对要点，你回复「确认」进入下一步，或直接提修改意见由当前工程师返工；如果你希望一次性跑完，直接说「全自动跑完 / 不用每步确认」即可。
- 当 AI 正在操作工程时，面板顶部会亮起黄色提示条并提供 **「暂停 AI / 接管」** 按钮，随时可暂停并直接在右侧原生窗口手动修改。

### 第 5 步：前往嘉立创打样 / SMT 下单

- 在「验收案例」或工程输出目录找到生成的 `.eprj3` 及 `export/` 下的 `Gerber.zip`、`BOM.xlsx`、`CPL.xlsx`；
- 核对无误后上传至嘉立创下单助手完成打样与贴片下单（软件绝不会替用户自动下单）。

---

## 目前适配的程序与环境

### 1. 操作系统与 EDA 客户端适配

| 组件 | 当前适配状态 | 版本与说明 |
| --- | --- | --- |
| **Windows 10 / 11 (x64)** | ✅ **主力完整适配** | 完整支持 Win32 S2 所有者窗口停靠、Per-Monitor-V2 高分屏 DPI 对齐、溢出裁切、任务栏收起/恢复与一键安装包 |
| **macOS / Linux (x64)** | ⚠️ **源码运行可用** | 本地多 Agent 聊天、MCP 工具调用、`.eprj3` 工程编排可用；右侧面板暂不支持原生窗口停靠（可独立打开嘉立创客户端并排使用） |
| **嘉立创 EDA 专业版客户端** | ✅ **已完整适配** | 实测通过 **V4.1.128**（桌面版专业版 + `lceda-pro` CLI + `HALF_OFFLINE` 半离线模式）；不支持网页在线版 |
| **内置 `lceda-pro` MCP 服务** | ✅ **开箱自动注册** | 内置 [`packages/lceda-mcp`](packages/lceda-mcp/) 10 个工程工具 + [`skills/lceda-pro`](skills/lceda-pro/) 官方 `cli-for-ai.md` 规范与批处理范式 |

### 2. 已适配的 AI Agent CLI 与模型供应商

| 类型 | 已适配程序 / 供应商 |
| --- | --- |
| **本机 Agent CLI（ACP / SDK 驱动）** | **Google Antigravity**、**Qoder CLI** (`qodercli --acp`)、**Claude Code** (`claude`)、**OpenAI Codex** (`codex`)、**Gemini CLI**、**OpenCode**、**Qwen Code**、**Kimi CLI**、**DeepSeek Agent**、**Cline**、**GitHub Copilot CLI**、**Kiro**、**Devin**、**Droid**、**Hermes**、**MiniMax Code**、**Mistral Vibe**、**Custom ACP** |
| **外部模型 API 供应商** | **OpenAI 兼容接口（任意自定义 Base URL + Key）**、**Anthropic**、**Google Gemini**、**Grok**、**Mistral**、**MiniMax**、**Groq**、**Cerebras**、**Meta**、**Muse Code** 等 |
| **内置硬件 6 角色工具权限分工** | `需求澄清工程师`、`器件选型工程师` 默认 `mcpServers: []`（只做高速规划与基础库选型）；`原理图 / PCB / BOM / 验证` 4 位工程师默认挂载 `lceda-pro` MCP 执行工程操作 |

---

## 系统架构与目录结构

```mermaid
flowchart LR
    subgraph Desktop ["Electron 桌面端 (electron/)"]
        UI["React 19 渲染界面 (127.0.0.1:5199)"]
        DOCK["Win32 S2 原生窗口停靠 (lceda-window.mjs)"]
    end
    subgraph Server ["本地 Harness 服务 (127.0.0.1:8799)"]
        API["HTTP API & SSE"]
        REG["多模型驱动注册表 (server/drivers/)"]
        PRESET["硬件 6 角色预设与验收案例存储"]
    end
    subgraph LocalEDA ["本机嘉立创 EDA 专业版"]
        CLI["lceda-pro CLI & 内置 lceda-mcp"]
        CLIENT["嘉立创 EDA 桌面客户端 (HALF_OFFLINE)"]
        EPRJ[".eprj3 工程 & Gerber/BOM/CPL"]
    end
    UI <--> API
    DOCK <--> CLIENT
    API --> REG
    API --> PRESET
    REG --> CLI
    CLI <--> CLIENT
    CLIENT <--> EPRJ
```

| 目录 | 说明 |
| --- | --- |
| `src/` | React 19 + Tailwind CSS 全中文界面（`src/locales/zh.json`）、`LcedaPanel` 停靠面板与「验收案例」交互 |
| `server/` | 本地 HTTP/SSE 服务、多引擎驱动、`server/hardware-presets.ts` 6 角色配置与内置 `lceda-pro` MCP 引导 |
| `electron/` | Electron 主进程、`electron/lceda-window.mjs` Win32 S2 停靠控制器、启动屏与托盘 |
| `packages/lceda-mcp/` | 面向嘉立创 EDA 专业版的 10 工具本地 MCP Server |
| `skills/lceda-pro/` | 嘉立创 EDA `cli-for-ai.md` 执行规范与高效批处理技能 |
| `docs/` | [实战案例报告](docs/showcase/usb-typec-3v3-psu.md)、[原生停靠面板文档](docs/lceda-client-panel.md)、[角色预设说明](docs/presets.md) |

---

## 从源码构建与打包（开发者）

### 环境要求

- Windows 10/11 x64（或 macOS / Linux x64）、**Node.js 24+**、**pnpm**（`corepack pnpm`）

### 开发模式运行

```bash
git clone https://github.com/chengximin84-cpu/Rapid-Engineering.git
cd Rapid-Engineering
corepack pnpm install

# 终端 1：启动本地服务（http://127.0.0.1:8799）
corepack pnpm dev:server

# 终端 2：启动前端 Vite（http://127.0.0.1:5199）
corepack pnpm dev

# 终端 3：启动 Electron 桌面应用
corepack pnpm exec electron .
```

### 打包 Windows 安装包与便携版

```bash
corepack pnpm package:win
# 产物输出到 release/ 目录：
#   release/Rapid-Engineering-0.1.202-setup.exe
#   release/Rapid-Engineering-0.1.202-x64.zip
```

### 常用校验命令

```bash
corepack pnpm typecheck                         # 前端 + 服务端 + 协议类型检查
corepack pnpm check:electron                    # Electron 主进程语法检查
node --test electron/lceda-window.node-test.mjs # 原生停靠控制器单测
corepack pnpm exec vitest run server/presets.test.ts src/components/LcedaPanel.test.ts
```

---

## 开源协议与致谢

本项目采用 [Apache License 2.0](LICENSE) 开源发布。

**极速工程（Rapid-Engineering）** 基于开源项目 [OpenMausBot](https://github.com/milind-soni/OpenMausBot)（Apache License 2.0）进行深度裁剪与硬件工程化重构：移除云端账号、团队云、订阅付费、远程中继、语音通话与自动更新等非本地依赖，专注于纯本地多 Agent 硬件工程协同与嘉立创 EDA 专业版 `.eprj3` 交付闭环。

上游及所有第三方开源组件的版权与许可声明完整保留于 [NOTICE](NOTICE) 与 [LICENSING.md](LICENSING.md)。
