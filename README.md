<div align="center">

<img src="docs/assets/logo.png" alt="极速工程 Logo" width="128" />

# 极速工程（Rapid-Engineering）

**面向硬件小白与工程师的纯本地 AI 硬件开发桌面端：一句话需求 → 可编辑、可校验、可下单的嘉立创 EDA 专业版工程（`.eprj3`）。**

[![Release](https://img.shields.io/github/v/release/chengximin84-cpu/Rapid-Engineering?label=%E4%B8%8B%E8%BD%BD%E6%9C%80%E6%96%B0%E7%89%88&color=1084fe)](https://github.com/chengximin84-cpu/Rapid-Engineering/releases/latest)
![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D6?logo=windows&logoColor=white)
![JLCEDA Pro](https://img.shields.io/badge/JLCEDA%20Pro-V4.1.128%2B%20(.eprj3)-1084fe)
![License](https://img.shields.io/badge/License-Apache%202.0-38d591)

**[立即下载 Windows 安装包](https://github.com/chengximin84-cpu/Rapid-Engineering/releases/latest)** · **[使用前准备](#一使用前准备只需-3-样东西)** · **[保姆级使用步骤](#三保姆级使用步骤第一次用照着做即可)** · **[注意事项与常见排障](#四重要注意事项与常见问题排查faq)** · **[完整实战案例](docs/showcase/usb-typec-3v3-psu.md)**

</div>

---

## 这是什么软件？能帮你做什么？

如果你有一个做电路板的想法（比如“做一块 Type-C 转 3.3V 小电源板”或“做一块 ESP32 温湿度采集板”），但不太会画原理图和 PCB，**极速工程**会帮你自动完成从想法到可打样工程的全过程：

- **自带 6 位中文硬件工程师团队**：打开软件直接就有「需求澄清、器件选型、原理图、PCB、BOM 采购、硬件验证与验收」6 位分工明确的 AI 工程师，不需要你自己写复杂提示词。
- **每一步都等你确认，随时能改**：默认采用 **6 步逐步确认**——每完成一个阶段都会暂停，用白话汇报做了什么、要重点核对哪 2–3 件事；你回「确认」再进下一步，不满意直接提修改意见。想省事也可以说「全自动跑完」。
- **右侧直接嵌入真实的嘉立创 EDA 专业版窗口**：不是网页版，也不是模糊录屏——直接把你电脑上安装的真实嘉立创 EDA 专业版窗口停靠在软件右侧。你可以**实时看着 AI 放器件、连线、布线**，也能随时用鼠标键盘直接接手修改。
- **纯本地运行、免费开源、不上传工程**：所有电路工程文件、对话记录、API Key 全部保存在你自己电脑上，无需注册账号、无任何会员收费。

---

## 一、使用前准备（只需 3 样东西）

在开始之前，请先确认你的电脑准备好以下 3 项：

| 序号 | 必备项 | 具体要求与说明 |
| --- | --- | --- |
| **1** | **Windows 10 / 11（64 位）电脑** | 目前 Windows 为主力完整支持版本（含右侧嘉立创窗口嵌入）。macOS / Linux 仅支持开发者源码运行，不支持窗口嵌入。 |
| **2** | **嘉立创 EDA 专业版「桌面客户端」** | **必装！** 必须安装 **专业版客户端（推荐 V4.1.128 及以上）**，**不能**用浏览器网页版，也**不能**用标准版。<br>下载地址：[嘉立创 EDA 专业版官网下载](https://lceda.cn/page/download) |
| **3** | **一个可用的 AI 模型（二选一）** | 本软件是纯本地桌面端，**不内置免费 AI 额度**，需自行配置：<br>• **方式 A（推荐新手）**：任意模型 API Key（如 DeepSeek、通义千问、智谱、Anthropic Claude、OpenAI、Google Gemini 或任意 OpenAI 兼容接口）；<br>• **方式 B（进阶用户）**：电脑已安装并登录的 AI 命令行工具（如 Claude Code、Codex、Qoder CLI、Gemini CLI、Antigravity 等）。 |

---

## 二、下载并安装「极速工程」

前往 **[GitHub Releases 最新版本页面](https://github.com/chengximin84-cpu/Rapid-Engineering/releases/latest)**，在底部的 **Assets** 中任选其一：

| 文件名 | 说明 | 推荐人群 |
| --- | --- | --- |
| **`Rapid-Engineering-0.1.204-setup.exe`** | **Windows 一键安装版**（自动装好并创建桌面快捷方式，支持后续在软件内直接增量升级） | **强烈推荐绝大多数用户** |
| **`Rapid-Engineering-0.1.204-x64.zip`** | **绿色便携版**（解压后双击 `极速工程.exe` 直接运行，新版发布时软件内会提醒并跳转下载） | 不想走安装程序的用户 |

> 💡 **首次打开看到 Windows 蓝色提示框怎么办？**
> 因为开源个人项目暂未购买商业代码签名证书，Windows 可能会弹出 **「Windows 已保护你的电脑」**：
> 1. 点击蓝框里的 **「更多信息」**；
> 2. 点击下方出现的 **「仍要运行」** 即可正常安装和启动。
>
> 💡 `latest.yml` 和 `*.blockmap` 是给软件自动升级用的校验文件，**普通用户无需手动下载**。

---

## 三、保姆级使用步骤（第一次用照着做即可）

### 第 1 步：把「嘉立创 EDA 专业版」切到「半离线模式」（非常关键！）

AI 只能在**半离线模式（本地工程模式）**下操作你电脑里的工程文件。请按下面 4 小步设置一次：

1. 先正常双击打开你电脑上的 **嘉立创 EDA 专业版**（⚠️ **不要**右键“以管理员身份运行”，用普通双击打开即可）；
2. 在嘉立创 EDA 右上角点 **设置（齿轮图标）** → 找到 **「系统设置 / 常规」** 里的 **运行模式**；
3. 将运行模式切换为 **「半离线模式（`HALF_OFFLINE` / 本地工程模式）」** 并保存；
4. **完全关闭嘉立创 EDA 专业版，再重新双击打开一次**，让半离线模式生效。

---

### 第 2 步：启动「极速工程」并配置 AI 模型

1. 双击桌面上的 **极速工程** 图标启动软件；
   - 首次启动会自动初始化左侧的 6 位中文硬件工程师，不需要手动创建机器人；
   - 顶部带 **小皇冠图标** 的是总负责人 **「需求澄清工程师」**，下面 5 位是各环节专业工程师。
2. 点击界面左下角头像/菜单 → 打开 **「设置」→「AI」**：
   - **如果你用的是 API Key（新手推荐）**：找到对应的供应商（或者选择 **OpenAI 兼容接口**），填入 **API Key**（如果是中转站或国产模型，一并填好 **Base URL** 和模型名称）并保存；
   - **如果你电脑已装 Claude Code / Codex / Qoder CLI / Gemini CLI / Antigravity**：软件会自动识别出来，直接勾选即可使用。
3. **给工程师选模型的实用建议（省钱又好用）**：
   - **需求澄清 / 器件选型 / BOM 采购 / 硬件验证**：选普通/快速模型即可（单轮约 15–45 秒）；
   - **原理图设计 / PCB 布局布线**：强烈建议选代码能力强、推理能力强的模型（直接决定放器件和走线的准确度）。

---

### 第 3 步：打开右侧「嘉立创 EDA」停靠面板并确认连上

1. 在极速工程左侧栏，点击 **「嘉立创EDA」** 按钮，右侧会展开嘉立创面板；
2. 几秒内，你电脑上打开的嘉立创 EDA 专业版窗口会**自动无缝嵌入到右侧面板里**；
3. 核对面板顶部状态栏：
   - 看到 **绿色圆点** + **`HALF_OFFLINE`** 字样 → 说明已完全就绪！
   - 如果显示 **红色圆点** 或提示「未找到客户端 / 未连接」：
     1. 先确认嘉立创 EDA 专业版客户端已打开；
     2. 如果你把嘉立创装在自定义盘符（比如 `E:\EDA`），点面板里的 **「选择 lceda-pro.exe」**，选中嘉立创安装目录下的 `lceda-pro.exe` 即可自动记住路径并连接；
     3. 如果看到黄色告警 **「检测到权限不一致（UIPI 拦截）」**，关闭嘉立创后**不要以管理员身份**重新双击打开，再点面板右上角刷新按钮即可。

---

### 第 4 步：和「需求澄清工程师」对话，6 步做完一块板子

⚠️ **记住唯一入口**：每次开新项目，**只需要跟最上面带皇冠的「需求澄清工程师」说话**，不要自己逐个去找下面 5 位工程师！

你可以直接发一句大白话（越具体越好，说不清也没关系，AI 会帮你补齐安全默认值）：

> **可以直接复制试跑的示例需求**：
> `帮我做一块 USB Type-C 转 3.3V 小电源板：Type-C 5V 输入，输出 3.3V/300mA，带自恢复保险丝、TVS 防护、电源指示灯和 2P 2.54mm 排针，板子大小 30×20mm 双层板，四角 M2 安装孔，全部优先嘉立创基础库。`

接下来软件会按 **6 个阶段逐步推进**，每一步都会停下来等你确认：

| 阶段 | AI 做什么 | 你做什么（每步耗时约 0.5–3 分钟） |
| --- | --- | --- |
| **第 1 步：需求澄清** | 输出《5 行需求确认卡》，写清尺寸、供电、接口、默认保护电路 | 看一遍没问题，回复 **「确认」**；想改尺寸/功能直接说（如「改成 40×25mm」） |
| **第 2 步：器件选型** | 优先选嘉立创基础库现货，给出带 LCSC 料号的器件表和预估成本（此阶段不动图） | 确认料号和预算没问题，回复 **「确认」** |
| **第 3 步：原理图绘制** | 在右侧嘉立创窗口自动新建 `.eprj3` 工程、放器件、连线并做 **ERC 零错误** 检查 | 可以在右侧直接看原理图，没问题回复 **「确认」** |
| **第 4 步：PCB 布局布线** | 画板框、安装孔、布局、布线、铺铜、加清晰丝印并做 **DRC 零错误** 检查 | 看着右侧 PCB 图，确认无误回复 **「确认」** |
| **第 5 步：BOM 与制版文件** | 导出 `Gerber.zip`、`BOM.xlsx`、`CPL.xlsx`，核算 5 片打样预算并揪出高价扩展库 | 查看预算和省钱建议，没问题回复 **「确认」** |
| **第 6 步：防呆验收与归档** | 检查接反/短路/漏 CC 下拉等 5 类致命坑，生成《首板防炸板 5 步检查清单》并归档 | 最终确认后，整个项目会自动收录到左侧 **「验收案例」**，随时可点开查阅 |

> 💡 **想偷懒一次性跑完？**
> 只要在你的消息里加上一句 **「全自动跑完，不用每步确认」**（或「一口气做完」），系统就会解锁全自动模式，6 步一气呵成跑完再汇总给你。

---

### 第 5 步：拿到文件去嘉立创打样 / SMT 贴片下单

1. 在左侧栏点开 **「验收案例」**（或直接在右侧嘉立创面板点 **「在文件夹中显示」**），就能找到最终的 `.eprj3` 工程文件以及 `export/` 目录里的 `Gerber.zip`、`BOM.xlsx`、`CPL.xlsx`；
2. 自己再目检确认一次原理图、PCB 丝印（如 `5V / 3.3V / GND` 正负极）与 BOM 清单；
3. 打开嘉立创下单助手，上传 `Gerber.zip`（如需贴片一并上传 `BOM` 和 `CPL`）自行下单。

---

## 四、重要注意事项与常见问题排查（FAQ）

### ⚠️ 使用中必须注意的 6 件事

1. **AI 正在画图时，不要同时在右侧嘉立创窗口里手动改图**
   - 当 AI 正在执行画图操作时，右侧面板顶部会亮起 **黄色提示条**。请等提示条消失后再手动编辑，或者先点击提示条上的 **「暂停 AI / 接管」**，避免软件与手动保存互相覆盖文件。
2. **禁止以「管理员身份」运行嘉立创 EDA 专业版**
   - Windows 安全机制（UIPI）禁止普通权限的软件控制管理员权限的窗口。如果嘉立创以管理员权限启动，极速工程就无法把它停靠到右侧面板。保持两者都用**普通权限**双击启动即可。
3. **调整宽度请拖动面板左侧竖线**
   - 停靠后想把嘉立创画布拉宽或拉窄，请把鼠标移到聊天区与嘉立创面板之间的分隔线上左右拖动，不要去拉嘉立创窗口边缘。
4. **打开「设置」或关闭右侧面板时，嘉立创窗口不会丢、不会关**
   - 点开软件设置或弹窗时，嘉立创窗口会自动临时隐藏，关掉设置后瞬间原位恢复；
   - 再次点击左侧 **「嘉立创EDA」** 关闭面板时，嘉立创窗口会自动缩小到 Windows 底部任务栏继续运行（不会关闭工程、不会丢失未保存内容）；
   - 点击面板顶部的 **「还原为独立窗口」** 可以随时把嘉立创拆出来双屏/独立使用。
5. **软件绝不会自动下单，打样前请务必人工复核**
   - 本软件只负责生成和校验工程文件，**不会代你登录嘉立创账号下单或扣款**。AI 生成的电路仍可能存在细节偏差，打样下单前请务必核对芯片方向、电源极性与封装，回板首次通电请严格按《首板防炸板 5 步检查清单》先测短路再限流上电。
6. **关于软件自动升级与本地数据安全**
   - 安装版（`*-setup.exe`）启动后会自动静默检查新版本，发现新版时在侧栏左下角与 **「设置 → 应用」** 轻提示，**默认不会自动下载或强制重启**，由你手动点击「下载更新」与「立即重启并安装」；
   - 升级或卸载重装不会删除你的聊天记录、模型配置和工程文件；重启安装前会自动安全归还嘉立创窗口。

---

### 🔧 常见问题速查（FAQ）

<details>
<summary><b>Q1：点击左侧「嘉立创EDA」后，右侧一直是空的/没停靠进来怎么办？</b></summary>

按顺序检查下面 4 项（99% 的问题都能解决）：
1. **确认装的是专业版桌面端**：打开的必须是 **嘉立创 EDA 专业版** 桌面程序，不是网页版也不是标准版；
2. **检查是否有权限告警**：看右侧面板是否提示「检测到权限不一致（UIPI 拦截）」，若是，关掉嘉立创后用**普通权限**重新打开；
3. **手动指定 `lceda-pro.exe` 路径**：点右侧面板里的 **「选择 lceda-pro.exe」** 按钮，选中你嘉立创专业版安装目录里的 `lceda-pro.exe`；
4. **还不行就一键复制诊断**：点击面板中的 **「复制诊断信息」**，把复制出来的文本直接发到 [GitHub Issues](https://github.com/chengximin84-cpu/Rapid-Engineering/issues) 反馈，作者可以一秒定位原因。
</details>

<details>
<summary><b>Q2：右侧面板显示黄色警告「模式非 HALF_OFFLINE」怎么办？</b></summary>

说明嘉立创 EDA 当前还处于纯在线云端模式，AI 的命令行无法读写本地工程。
请点击嘉立创右上角设置 → 将运行模式改为 **半离线模式（`HALF_OFFLINE`）** → **彻底退出并重启嘉立创专业版**，然后点极速工程右侧面板的刷新图标。
</details>

<details>
<summary><b>Q3：发完消息后 AI 一直转圈、超时或者没反应怎么办？</b></summary>

1. 先到左下角 **「设置 → AI」** 检查模型 API Key / Base URL 是否填对、账户余额是否充足、是否需要开启代理网络；
2. 如果某一轮偶尔因网络波动中断，可以直接点击暂停后发送 **「继续完成当前步骤」**，已保存的进度不会丢失；
3. 原理图和 PCB 步骤工具调用较多，如果模型太弱容易卡死，建议给「原理图设计工程师」和「PCB 布局布线工程师」换用更强的代码模型。
</details>

<details>
<summary><b>Q4：我只想做个小修改，需要从第 1 步重头跑吗？</b></summary>

不需要。你可以：
- 在当前阶段汇报后直接回复修改要求（如「把输出排针改成 4P，再给我确认」），系统只让当前工程师返工；
- 或者在右侧嘉立创窗口里直接手动改完并保存，再告诉需求澄清工程师「我手动改好了，继续下一步」。
</details>

<details>
<summary><b>Q5：检查更新时提示网络连接失败怎么办？</b></summary>

更新源默认连接 GitHub Releases。如果你的网络直连 GitHub 较慢或超时，可以开启系统代理后点「检查更新」重试，或直接点击提示下的 **「打开 GitHub 发布页手动下载」**。
</details>

---

## 五、实战案例：一句话生成的 USB Type-C 3.3V 电源板

> **用户输入的一句话需求**：
> “做一块简单的 USB Type-C 转 3.3V 电源板：Type-C 5V 输入，AMS1117-3.3 输出 3.3V/300mA，输入端加自恢复保险丝和 TVS，输出加 LED 指示灯与 2P 排针，板框 30×20mm、双层板、1.6mm 厚、四角 M2 安装孔，全部器件优先嘉立创基础库，5 片打样单板成本不超过 10 元，最终交付可在嘉立创 EDA 专业版打开并直接下单的 `.eprj3` 工程。”

### 实机成品截图（由内置工程师团队驱动嘉立创 EDA 专业版自动绘制并导出）

![USB Type-C 3.3V 电源板原理图](docs/assets/showcase-typec-3v3/schematic.png)

| PCB 顶层（30×20mm 双层板 1.6mm） | PCB 底层（GND 铺铜与过孔阵列） |
| --- | --- |
| ![PCB 顶层](docs/assets/showcase-typec-3v3/pcb-top.png) | ![PCB 底层](docs/assets/showcase-typec-3v3/pcb-bottom.png) |

### 完整项目执行过程一览

| 阶段 | 负责角色 | 实际产出与核验结果 |
| --- | --- | --- |
| **1. 需求澄清与排期** | 需求澄清工程师（总协调） | 约 28 秒输出《5 行需求确认卡》，识别为 ≤20 颗料小板启动**快车道**，自动补齐 CC1/CC2 下拉与双层板默认工艺，待用户确认后派单 |
| **2. 基础库选型** | 器件选型工程师 | 纯纸面选型（协议层隔离 `lceda-pro` MCP，不碰 `.eprj3`），约 90 秒输出全部 13 颗带真实 LCSC 编号的现货清单，预估器件成本 2–3 元/板 |
| **3. 原理图与 ERC** | 原理图设计工程师 | 通过内置 `lceda-pro` MCP 在嘉立创 EDA 新建 `usb_typec_3v3_psu.eprj3`，批量放件连线并绑定封装，**ERC 0 错误、0 警告** |
| **4. PCB 布局布线** | PCB 布局布线工程师 | 30×20mm 圆角板框 + 四角 M2 孔 + `AMS1117` 散热过孔阵列 + 双面 GND 覆铜 + `USB-C 3.3V PSU / 3V3 / GND / PWR` 清晰丝印，**DRC 0 违规、飞线 0** |
| **5. 制造包导出** | BOM 与采购工程师 | 自动导出 `BOM.csv/.xlsx`（11 项 13 颗料 LCSC 齐套）、`CPL.csv/.xlsx` 贴片坐标与 `Gerber.zip`（15 个制版文件，58.8 KB） |
| **6. 防呆复审与归档** | 硬件验证与验收工程师 → 需求澄清工程师 | 逐引脚只读复审 5 类致命坑全通过（**P0 缺陷 0 项**），输出《下单前防呆复审结论》《首板防炸板 5 步检查清单》并归档至侧栏 **「验收案例」** |

👉 查看完整 BOM 表、逐项复审证据与 5 步防炸板清单：[完整项目实战报告（`docs/showcase/usb-typec-3v3-psu.md`）](docs/showcase/usb-typec-3v3-psu.md)

---

## 六、目前适配的程序与环境

### 1. 操作系统与 EDA 客户端适配

| 组件 | 当前适配状态 | 版本与说明 |
| --- | --- | --- |
| **Windows 10 / 11 (x64)** | ✅ **主力完整适配** | 完整支持预编译 Win32 S2 停靠引擎、高分屏 DPI 对齐、溢出裁切、任务栏收起/恢复、一键安装包与 `.blockmap` 差量升级 |
| **macOS / Linux (x64)** | ⚠️ **源码运行可用** | 本地多 Agent 聊天、MCP 工具调用、`.eprj3` 工程编排可用；右侧面板暂不支持原生窗口停靠（可独立打开嘉立创客户端并排使用） |
| **嘉立创 EDA 专业版客户端** | ✅ **已完整适配** | 实测通过 **V4.1.128**（桌面版专业版 + `lceda-pro` CLI + `HALF_OFFLINE` 半离线模式）；不支持网页在线版或标准版 |
| **内置 `lceda-pro` MCP 服务** | ✅ **开箱自动注册** | 内置 [`packages/lceda-mcp`](packages/lceda-mcp/) 10 个工程工具 + [`skills/lceda-pro`](skills/lceda-pro/) 官方 `cli-for-ai.md` 规范与批处理范式 |

### 2. 已适配的 AI Agent CLI 与模型供应商

| 类型 | 已适配程序 / 供应商 |
| --- | --- |
| **本机 Agent CLI（ACP / SDK 驱动）** | **Google Antigravity**、**Qoder CLI** (`qodercli --acp`)、**Claude Code** (`claude`)、**OpenAI Codex** (`codex`)、**Gemini CLI**、**OpenCode**、**Qwen Code**、**Kimi CLI**、**DeepSeek Agent**、**Cline**、**GitHub Copilot CLI**、**Kiro**、**Devin**、**Droid**、**Hermes**、**MiniMax Code**、**Mistral Vibe**、**Custom ACP** |
| **外部模型 API 供应商** | **OpenAI 兼容接口（任意自定义 Base URL + Key）**、**Anthropic**、**Google Gemini**、**Grok**、**Mistral**、**MiniMax**、**Groq**、**Cerebras**、**Meta**、**Muse Code** 等 |
| **内置硬件 6 角色工具权限分工** | `需求澄清工程师`、`器件选型工程师` 默认隔离 `lceda-pro` MCP（只做高速规划与基础库选型）；`原理图 / PCB / BOM / 验证` 4 位工程师默认挂载 `lceda-pro` MCP 执行工程操作；服务端内置 6 步逐步确认硬护栏 |

---

## 七、系统架构与开发者指南

```mermaid
flowchart LR
    subgraph Desktop ["Electron 桌面端 (electron/)"]
        UI["React 19 渲染界面 (127.0.0.1:5199)"]
        DOCK["预编译 Win32 S2 停靠引擎 (lceda-window.mjs)"]
        UPD["GitHub Releases 增量升级 (app-updater.mjs)"]
    end
    subgraph Server ["本地 Harness 服务 (127.0.0.1:8799)"]
        API["HTTP API & SSE"]
        REG["多模型驱动注册表 (server/drivers/)"]
        GATE["6 角色预设 + 逐步确认护栏 + 验收案例"]
    end
    subgraph LocalEDA ["本机嘉立创 EDA 专业版"]
        CLI["lceda-pro CLI & 内置 lceda-mcp"]
        CLIENT["嘉立创 EDA 桌面客户端 (HALF_OFFLINE)"]
        EPRJ[".eprj3 工程 & Gerber/BOM/CPL"]
    end
    UI <--> API
    DOCK <--> CLIENT
    API --> REG
    API --> GATE
    REG --> CLI
    CLI <--> CLIENT
    CLIENT <--> EPRJ
```

| 目录 | 说明 |
| --- | --- |
| `src/` | React 19 + Tailwind CSS 全中文界面（`src/locales/zh.json`）、`LcedaPanel` 停靠面板、`AppUpdateSection` 升级界面与「验收案例」 |
| `server/` | 本地 HTTP/SSE 服务、多引擎驱动、`server/hardware-presets.ts` 6 角色配置、`server/hardware-stage-gate.ts` 6 步护栏与内置 `lceda-pro` MCP 引导 |
| `electron/` | Electron 主进程、`electron/lceda-window.mjs` 停靠控制器、`electron/app-updater.mjs` 升级控制器、启动屏与托盘 |
| `packages/lceda-mcp/` | 面向嘉立创 EDA 专业版的 10 工具本地 MCP Server |
| `skills/lceda-pro/` | 嘉立创 EDA `cli-for-ai.md` 执行规范与高效批处理技能 |
| `docs/` | [实战案例报告](docs/showcase/usb-typec-3v3-psu.md)、[原生停靠面板文档](docs/lceda-client-panel.md)、[角色预设说明](docs/presets.md) |

### 从源码运行与打包

- 环境要求：Windows 10/11 x64（或 macOS / Linux x64）、**Node.js 24+**、**pnpm**（`corepack pnpm`）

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

```bash
# 打包 Windows 安装版、便携版与自动升级清单（latest.yml + .blockmap）
corepack pnpm package:win

# 校验产物并发布到 GitHub Releases（支持 --dry-run）
corepack pnpm release:win -- --dry-run
```

```bash
# 常用校验命令
corepack pnpm typecheck
corepack pnpm check:electron
node --test electron/app-updater.node-test.mjs electron/lceda-window.node-test.mjs
corepack pnpm exec vitest run server/hardware-stage-gate.test.ts server/presets.test.ts src/components/LcedaPanel.test.ts
```

---

## 开源协议与致谢

本项目采用 [Apache License 2.0](LICENSE) 开源发布。

**极速工程（Rapid-Engineering）** 基于开源项目 [OpenMausBot](https://github.com/milind-soni/OpenMausBot)（Apache License 2.0）进行深度裁剪与硬件工程化重构：移除云端账号、团队云、订阅付费、远程中继与语音通话等非本地依赖，专注于纯本地多 Agent 硬件工程协同、嘉立创 EDA 专业版 `.eprj3` 交付闭环与基于 GitHub Releases 的可选增量更新能力。

上游及所有第三方开源组件的版权与许可声明完整保留于 [NOTICE](NOTICE) 与 [LICENSING.md](LICENSING.md)。
