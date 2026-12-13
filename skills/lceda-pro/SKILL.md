---
name: lceda-pro
description: "用本机 lceda-pro CLI 操作嘉立创EDA专业版工程：检查桥接、列出/打开/关闭会话、执行受控 JS 脚本、校验工程文件。任何写操作前先 env_check，确认 HALF_OFFLINE；写完后必须验磁盘产物。"
---

# 嘉立创EDA 专业版工具

本技能把所有 EDA 操作收敛到 MCP 服务 `lceda-pro` 提供的工具上。不要绕过工具去猜工程结构或手改 `.eprj3` 文件。

## 开工前

1. 调用 `lceda_env_check`。要求 `connected: true`、`versionMatch: true`、`mode: "HALF_OFFLINE"`。
2. 模式不对就停下，让用户切换模式并重启客户端；不要尝试自动切换。
3. 用 `lceda_list_sessions` 看当前会话。`origin: "user"` 的会话属于用户，绝不关闭。

## 工具

| 工具 | 用途 |
| --- | --- |
| `lceda_env_check` | 桥接状态、版本、模式、会话列表 |
| `lceda_list_sessions` | 列出会话（含 origin / 路径 / 标题） |
| `lceda_activate` | 唤起桌面客户端 |
| `lceda_open` | 打开工程或目录；可 `headless: true` |
| `lceda_close_session` | 只关闭 CLI 会话，用户会话会被拒绝 |
| `lceda_invoke` | 在会话里执行 JS 脚本（经临时文件，适合长代码） |
| `lceda_format_validate` | 校验工程文件语法 |

## 写操作的顺序

计划 → diff → `lceda_format_validate` → `lceda_invoke` → 复核产物（文件存在、大小、mtime）→ 报告。

- `lceda_invoke` 返回 `ok: true` 只代表脚本执行完，不代表业务成功；必须看返回的 `value` 与磁盘产物。
- 每次放件控制在 20–25 个；大脚本直接整段传给 `code`，工具会写入临时文件。
- 写之前说清楚要改什么；没有用户确认不动工程。
- 不自动下单、不打开下单页面；只给链接并等确认。

## 失败时

- `CLI_TIMEOUT`：先用 `lceda_list_sessions` 看会话是否还活着，再决定重试。
- `USER_SESSION`：不要绕过，改为请用户自己关闭或换会话。
- `FORMAT_INVALID`：把问题列表原样报给用户，不要静默删改。
