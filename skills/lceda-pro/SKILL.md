---
name: lceda-pro
description: "严格遵循官方 cli-for-ai.md 规范，通过内置 lceda-pro MCP 工具或本机 lceda-pro CLI 驱动嘉立创EDA专业版完成设计任务：动手前先 doctor 检查连接并向用户确认工程名与目录，动态查 API/格式文档，关键命令后校验 ok 与磁盘产物，完工后关闭 CLI 会话并汇报工程目录、导出路径与会话关闭情况。"
---

# 嘉立创EDA 专业版命令行与 MCP 工作流

本技能将嘉立创 EDA 专业版（`.eprj3`）的自动化操作收敛到内置 MCP 服务 `lceda-pro`（底层调用本机 `lceda-pro` CLI），并**严格遵循官方指南** `https://prodocs.lceda.cn/storage/texts/api/guide/cli-for-ai.md`。若文档与本机客户端版本存在差异，一律以已安装客户端的 `--help`、`doc api`、`doc format` 实时输出为准。

> 绝不绕过客户端直接手改 `.eprj3` 内部文件（编辑器与磁盘双向同步，并发手改会损坏工程）；也不支持网页在线版。

## 一、动手前必做（硬闸门）

1. **端点与模式诊断**：调用 `lceda_env_check`（对应 `lceda-pro doctor`、`lceda-pro mode query`、`lceda-pro session list`），检查：
   - `doctorOk: true`、`connected: true`、`versionMatch: true`；
   - `mode === "HALF_OFFLINE"`（半离线本地工程模式）。
   - 若 `connected: false`，请先提示用户打开本机桌面版嘉立创 EDA 专业版客户端（或经确认调用 `lceda_activate`）；若模式不是 `HALF_OFFLINE`，立即停下请用户手动切换并重启客户端，绝不自动切换。
2. **向用户确认工程关键信息（严禁擅自臆造）**：
   - 目标工程目录（或要打开的已有 `.eprj3` 工程路径）；
   - 新建工程还是在已有工程上增量修改；
   - 工程名称、友好名称（friendly name）、描述等需用户拍板的字段；
   - 本次需要生成或导出的目标产物清单（原理图、PCB、网表、BOM、Gerber、STEP、截图等）。

## 二、内置 MCP 工具清单

| 工具 | 对应 CLI / 能力 | 用途 |
| --- | --- | --- |
| `lceda_env_check` | `doctor` + `mode query` + `session list` | 确认端点连接状态、版本匹配、半离线模式与当前会话 |
| `lceda_list_sessions` | `session list` | 列出会话（含 `sessionId`、`origin: user/cli`、路径与标题） |
| `lceda_activate` | `activate` | 唤起桌面客户端（不关闭任何会话） |
| `lceda_open` | `open [--path]` | 打开工程或目录获取 `sessionId`；**默认不要传 `headless: true`**，确保窗口可见以供右侧原生面板停靠 |
| `lceda_close_session` | `session close --destroy` | 关闭 CLI 创建的会话；`origin: "user"` 会被拒绝 |
| `lceda_doc_api` | `doc api` | 按关键词或类名/方法名动态查询 `eda.*` API 签名 |
| `lceda_doc_format` | `doc format` | 动态查询 `.eprj3` 设计文件格式规范 |
| `lceda_invoke` | `invoke --code-file` | 在指定会话执行 JS 脚本，自动检查外层 `ok` 与 `value.ok` |
| `lceda_format_validate` | `format validate` | 校验工程文件格式，有阻断错误直接报错 |
| `lceda_check_artifacts` | 磁盘 `stat` 核验 | 校验工程目录与导出产物是否真实存在且非空 |

## 三、执行与校验规范（对齐 `cli-for-ai.md`）

1. **先发现再写代码**：编写任何 `lceda_invoke` 脚本前，先用 `lceda_doc_api` / `lceda_doc_format` 确认真实 API 签名与参数；优先使用 Source API（`SCH_SourceDocument`、`SCH_SourcePrimitiveComponent`、`SCH_SourcePrimitiveWire`、`SCH_SourcePin.getGeometry()` 等），**严禁自己推算引脚坐标**。
2. **路径与写入边界**：路径统一使用正斜杠 `/`；仅写入已确认的工程目录内；大批量放件分批 20–25 个控制超时预算；耗时操作前先向用户说明。
3. **使用正确等待屏障（不用固定 sleep）**：
   - 落盘读磁盘/关工程前：`SCH_SourceDocument.waitForPersistReady({ projectId })`；
   - ERC/DRC/网表/渲染前：`SCH_Document.waitForAllDocsConsistent()`；
   - 创建或打开工程后：`DMT_Project.waitForReady()`；
   - 打开文档标签页后：`DMT_EditorControl.waitForDocumentReady(tabId)`。
4. **每步检查 `ok` 与磁盘产物**：
   - 每次关键命令后必须核对返回的 `ok` 字段（以及 `lceda_invoke` 返回的 `value.ok`），保存关键步骤 JSON 证据；
   - 写工程或导出文件后，必须调用 `lceda_check_artifacts` 核验目标文件真实存在且字节数非空，禁止只凭命令退出码宣告成功。
5. **不自动下单**：不自动打开下单页或替用户下单，仅整理可下单数据包并等待确认。

## 四、收尾清理与完工汇报（强制）

1. **会话关闭**：对所有由本次任务通过 CLI 创建的会话（`origin: "cli"`），完成后必须调用 `lceda_close_session`（`session close --destroy`）释放窗口；**严禁关闭或中止用户自己打开的会话（`origin: "user"`）**，除非用户明确要求。
2. **完工必须汇报三项事实**：
   - **工程目录**：完整 `.eprj3` 工程目录与主文件路径；
   - **导出产物路径**：逐项列出导出产物路径及 `lceda_check_artifacts` 核验结果（存在与大小）；
   - **会话关闭情况**：已关闭的 CLI `sessionId` 列表，以及保持原状的用户会话说明。

## 五、异常处理

- `CLI_TIMEOUT`：先调 `lceda_list_sessions` 确认会话是否存活，再决定重试。
- `USER_SESSION`：不要绕过，请用户自行关闭或换新建 CLI 会话。
- `FORMAT_INVALID`：把问题列表原样回报用户，不静默删改。

## 六、高效批处理范式（提速与控轮次）

面向硬件小白的「许愿式硬件」需要既稳又快，务必避免把简单小板拖成几十轮零碎调用：

1. **精简查文档（最多 2–4 次）**：只查当前一步实际要用的核心类（例如原理图阶段查 `LIB_Device`、`SCH_SourcePrimitiveComponent`、`SCH_SourcePrimitiveWire`、`SCH_SourceDocument`；PCB 阶段查板框/覆铜/DRC 类），**禁止连续十几次铺开穷举 `lceda_doc_api`**。
2. **合并批处理脚本（2–3 次 `lceda_invoke` 完成一页）**：
   - **第 1 批（放件 + 读引脚）**：在一个脚本里按选型表批量检索/放置全部 10–25 颗元件、设好位号/值/LCSC 编号，并直接通过 `getGeometry()` 读回所有引脚坐标返回；
   - **第 2 批（连线 + 网络标签 + 保存）**：在一个脚本里批量完成导线、电源/地符号、网络标签放置，调用 `waitForPersistReady`；
   - **第 3 批（一致性 + ERC/DRC 自检）**：调用 `waitForAllDocsConsistent` 并跑 ERC/DRC，有错集中一次修完再复测。
3. **精简返回值**：每个 `lceda_invoke` 只返回结构化摘要（`{ ok, placed, pins, ercErrors, saved }`），不要把整份巨大原始 JSON 倾倒到上下文里拖慢后续推理。
4. **复用工程信息**：若上游需求澄清工程师已经与用户确认好工程目录、工程名与交付范围，直接沿用，不要重复向用户二次盘问。
