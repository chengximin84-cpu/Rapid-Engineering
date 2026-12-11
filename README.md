# lceda-agent

把一句自然语言硬件需求，变成**可编辑、可校验、可增量迭代、最终能下单打板**的嘉立创 EDA 专业版工程。

面向硬件创客、初创团队和需要快速验证的工程师：减少查资料选型、核对封装库存、画原理图、跑 DRC、导制造文件的重复劳动，让"一个想法到一块板"变成一条可复现、可回滚的流水线。

## 现状（v0.1，请先读这一段）

这个仓库目前是**可运行的软件骨架**，不是成品：

- 已完成：`lceda-pro` 的 CLI 封装（`packages/eda-cli`）、受控写层快照/回滚（`packages/write-gate`）、六个 Bot 契约、桌面端三栏壳（`apps/desktop`）、环境检查与会话工具桥、可配置的 OpenAI 兼容模型循环。
- 未完成：三个验收案例都还没有开始跑；**仓库里没有任何"可下单"的工程产物**。
- 验收表见 [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)。什么时候表里的证据齐了，什么时候才配得上 README 第一句话。

## 核心闭环

```
一句话需求
  → 需求解析：功能模块 / 接口 / 供电 / 尺寸 / 成本上限
  → 智能选型：基础库优先、SMT 可贴、实时库存、BOM + 替代料
  → 工程生成：原理图 + PCB，布局建议、布线、丝印
  → 闭环校验：DRC / 可购性 / DFM 不过就定位修复，直到通过
  → 增量改版：在原工程上 diff，锁定器件与布局，只重算受影响区域
  → 一键打板：Gerber / BOM / 坐标文件 + 下单信息 + 费用预估
```

## 架构

```
┌──────────────────── apps/desktop ───────────────────────────┐
│ Bot 栏 │ 会话与任务时间线 │ EDA 面板（打开/聚焦 + 实时画面）   │
│        │ 每个闸门都可确认  │ 产物抽屉：DRC / BOM / Gerber     │
└───────────────────────────────┬─────────────────────────────┘
                                │ 类型化工具调用
┌───────────────────────────────▼─────────────────────────────┐
│ packages/eda-cli    lceda-pro 封装：JSON 解析、ok 与 value 双判定、
│                     超时、会话池、审计、产物存在性校验          │
│ packages/write-gate 计划 → diff → 校验 → 应用 → 复核 → 快照回滚 │
│ packages/agent-core 6 个 Bot：提示词、工具白名单、验收闸门      │
│ skills/             可移植的 SKILL.md / Workflow 形态          │
│ cases/              三个验收案例与运行记录                     │
└──────────────────────────────────────────────────────────────┘
```

## 内置 Bot

| Bot | 职责 | 出口闸门 |
| --- | --- | --- |
| `orchestrator` | 需求解析、规格 JSON、调度其他 Bot、向人要确认 | 规格四要素齐全 |
| `sourcing` | 基础库/SMT/库存优先，生成 BOM 与替代料 | 现货率 100% |
| `schematic` | 加件、电源标志、正交连线、ERC | 原理图 DRC 0 |
| `pcb` | 板框、导入变更、布局、自动布线、丝印 | PCB DRC 0 |
| `verify` | 违例分类、修复策略、重跑；不过升级给人 | 连续两轮 0 违例 |
| `revision` | 解析工程建模块索引，锁件，只重算受影响区域 | 改版 ≤ 5 分钟并复验 |

Bot 定义在 [packages/agent-core/bots](packages/agent-core/bots)。

## 快速开始

前置条件：

1. 安装嘉立创 EDA 专业版（本项目以 **4.1.128** 为基线），并把安装目录加入 `PATH`；
2. 客户端切到**半离线**模式并重启，工程落到本地 `.eprj3` 文件夹；
3. Node.js ≥ 20（工具包是无构建的 ESM，桌面端用 Vite）。

```bash
# 1. 环境体检：端点、运行模式、会话
npm run doctor

# 2. 单元测试（不依赖 EDA 客户端）
npm test
```

空工程竖切（建工程 → 建原理图/PCB/板 → 导出 → 关会话）属于 M0 执行内容，会在确认工程名与目录后运行，脚本随 M0 一起提交。

`doctor` 期望看到：

```
mode      HALF_OFFLINE
connected true
version   4.1.128.eafc08c8
```

## 桌面端

```bash
cd apps/desktop
npm install          # 已配置 npmmirror 与 Electron 镜像

# 终端 A：渲染层
npm run dev

# 终端 B：Electron 壳（Git Bash）
VITE_DEV_SERVER_URL=http://localhost:5173 npm run electron
```

浏览器打开 `http://localhost:5173` 只能预览界面，页面上会标注"浏览器预览"，所有 EDA 调用都是模拟的；真实工具链只在 Electron 里可用。

桌面端当前具备：

- 三栏布局：左侧 Bot 列表与三个验收案例（点击把需求填入输入框），中间对话，右侧内嵌嘉立创EDA；
- 右侧用 Electron `WebContentsView` 加载 `pro.lceda.cn/editor`，登录态走独立 `persist:lceda` 分区，可拖动分隔条调整宽度；
- 右侧"会话"页签显示端点、模式、版本匹配与会话列表；"唤起桌面客户端"调用 `lceda-pro activate`，会话区分 `user` / `cli`，用户会话不提供关闭入口；
- 设置里填 OpenAI 兼容的 Base URL、模型与 Key（只存本机 `userData/config.json`），内嵌编辑器地址也可改；
- 对话真实调用 `env_check` / `list_sessions` 等工具，工具结果以卡片展示，失败会回传原因。

## 受控写层的四条铁律

1. 大模型不直接改工程；所有写操作先产出计划与 diff，人确认后经 `invoke` 执行。
2. `ok:true` 不等于成功：`invoke` 必须再看 `value`，写完必须验磁盘产物。
3. 每批器件 20–25 个；大于 32 KB 的脚本走 `--code-file`，不拼命令行。
4. 每次应用前 `git` 快照，失败或复核不过直接回滚；用户自己打开的会话绝不主动关闭。

## 目录结构

```
apps/desktop/             Electron + Vite + React 三栏桌面端
packages/eda-cli/         lceda-pro 封装（ESM，无构建）
packages/write-gate/      快照、回滚、差异统计
packages/agent-core/      Bot 定义
skills/lceda-agent/       SKILL.md（可移植工作流）
docs/                     方案、验收表、操作手册
cases/                    三个验收案例
scripts/                  doctor
```

## 验收目标

常规小板首版 **30 分钟**内产出可下单工程；改版 **5 分钟**内完成并复验；运行时刻 BOM 现货率 **100%**。三个案例覆盖纯模拟、MCU、电源三类场景，明细与证据要求见 [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)。

## 安全与合规边界

- 不自动下单：只返回下单链接与费用预估，打开页面必须人工确认。
- 凭据不入库：模型 Key 只存 Electron `userData/config.json`，商城 Key 只放本地 `.env`；提交前检查 diff。
- 不接管用户窗口：只管理自己用 `open` 创建的会话，退出时 `session close --destroy`。
- 物理焊接、点亮与回板测试是人工节点，Agent 只交付到"可下单 + 测试点清单"。

## License

Apache-2.0，见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
