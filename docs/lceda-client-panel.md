# 嘉立创 EDA 原生窗口停靠面板（S2 所有者窗口方案）

右侧嘉立创 EDA 面板不再使用在线网页版或视频捕获画面，而是直接通过 **Windows Win32 S2 所有者窗口停靠（Owner-Window Docking）** 将本机真实的嘉立创 EDA 专业版（`lceda-pro.exe`）会话窗口无缝嵌入面板占位区。

- **实时看到 AI 操作**：AI 通过 `lceda-pro` CLI 驱动的就是这个真实客户端窗口，放器件、连线、布局布线、保存全部原生实时呈现，保留完整 GPU 渲染性能。
- **随时直接接手编辑**：鼠标键盘直接作用于原生客户端窗口，菜单、工具栏、画布全部可用，无需切换软件或同步副本。

## 核心原理（S2 所有者窗口）

1. 主进程通过 `lceda-pro session list` 获取活动会话（`sessionId`、`title`、`path`、`origin`），同时每 500ms 通过随安装包预编译分发的 `resources/lceda-win32-helper.exe`（构建期由 `scripts/prepare-lceda-helper.mjs` 编译，运行时不再向 `%TEMP%` 动态编译 `.exe`，规避杀毒软件拦截与缺少 `csc.exe`）执行 Win32 `EnumWindows` 双通道识别（匹配 `lceda`/`jlceda`/`easyeda` 进程名或 `Chrome_WidgetWin_1` 标题含 `嘉立创EDA`/`JLCEDA`/`EasyEDA` 且排除浏览器与本应用）。
2. 自动探测与权限诊断：
   - `lceda-pro.exe` 自动探测顺序：用户手动选择的路径（保存在 `<userData>/lceda-bin.json`）→ `LCEDA_BIN` / `EASYEDA_BIN` → 系统 `PATH` → Windows 常见安装目录（`%LOCALAPPDATA%\Programs\LCEDA-Pro`、`C:\Program Files\LCEDA-Pro`、`D:\LCEDA-Pro` 等），同时同步给内置 `lceda-pro` MCP。
   - 若嘉立创 EDA 以管理员权限运行导致 Windows UIPI 拒绝跨权限 `SetWindowPos`（`ERROR_ACCESS_DENIED = 5`），面板立即给出明确中文提示并引导以普通权限重启客户端；未停靠时展示紧凑「停靠诊断信息」卡片（助手状态、已识别窗口数、CLI 路径与一键「选择 lceda-pro.exe」「复制诊断信息」）。
3. 建立所有者关系（而非 `SetParent`）：
   - `SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, mainHwnd)`：主窗口最小化时同步最小化，z-order 跟随主窗口，焦点与输入完全正常。
   - `GWL_STYLE` 去除 `WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU`。
   - `GWL_EXSTYLE` 添加 `WS_EX_TOOLWINDOW` 并移除 `WS_EX_APPWINDOW`，隐藏多余任务栏图标。
   - `DwmSetWindowAttribute` 仅关闭 Win11 圆角（`DWMWCP_DONOTROUND`），不禁用 DWM 非客户区渲染（避免 Chromium GPU 窗口黑屏）。
   - Win32 辅助进程启动即开启 Per-Monitor-V2 DPI 感知（`SetProcessDpiAwarenessContext`），与主进程 `screen.dipToScreenRect` 的物理像素 1:1 对齐；内置 50ms 漂移锁定与所有者/样式自检（防止 AI 调用 `lceda_open` / `lceda_invoke` 重置窗口状态或引发 `minWidth` 死循环拉扯）。
   - 当主窗口较窄导致面板宽度小于嘉立创客户端自带最小宽度时，通过 `SetWindowRgn` 裁掉超出面板右侧的溢出像素，拉宽或取消停靠时自动 `SetWindowRgn(NULL)` 完整还原。
3. **生命周期与安全还原**：
   - 关闭右侧面板（再次点击左侧「嘉立创EDA」或点 `×`）时：先隐藏再清除所有者与 `WS_EX_TOOLWINDOW` 样式、恢复原始边框与任务栏图标，随后通过 `SW_SHOWMINNOACTIVE` 自动最小化到下方 Windows 任务栏；再次点开「嘉立创EDA」时自动从任务栏还原并重新停靠。
   - 打开「设置」或任意应用内弹窗时：保持面板挂载并通过 `SW_HIDE` 无缝临时隐藏停靠窗口，关闭弹窗瞬间原位恢复。
   - 点击「还原为独立窗口」或退出应用（`before-quit`）时：完整恢复原始样式、任务栏图标与窗口位置大小并保持可见；**绝不关闭或破坏嘉立创客户端窗口**。

> 实验性 S1（`SetParent` 真子窗口）默认关闭；仅当后续在特定 Win11 环境下确有需求时，可通过环境变量 `OMB_LCEDA_CHILD=1` 启用（若 `SetParent` 失败会自动回退 S2）。

## 关键保障

### 1. 会话窗口匹配与自动跟随
- 机器人通过 `lceda_open` 打开工程时默认保持可见窗口（`headless: false`），面板每 500ms 枚举窗口并与 `session list` 按标题/工程名自动匹配。
- 新会话窗口出现自动停靠；切换会话时先将旧窗口还原为独立窗口再停靠新窗口；顶部提供会话/窗口下拉选择，支持手动切换至用户自己打开的窗口。

### 2. 并发编辑防护与 AI 动作状态条
- 面板标题栏实时展示 AI 当前动作（如 `AI 正在执行：放置 NE555（2/15）` 或 `AI 空闲`）。
- 当检测到机器人正在执行写类工具（`lceda_invoke` / `lceda_open` / `lceda_close_session`）时，面板顶部显示黄色提示条「AI 正在操作工程，建议等待完成再手动编辑」并提供 **「暂停 AI / 接管」** 按钮（直接中断当前 bot 回合）。

## 模块与接口

| 文件 | 职责 |
| --- | --- |
| `electron/lceda-window.mjs` | 常驻 Win32 C# P/Invoke 助手（零原生编译依赖）、`listClientWindows` / `dock` / `undock` / `follow` / `state`、500ms 窗口匹配与 1.5s CLI 状态轮询 |
| `electron/main.mjs` | 本地专属 IPC（`lceda-window:dock` / `undock` / `bounds` / `state` / `set-active` / `activate` / `reveal`）、主窗口移动/缩放/最小化同步、退出前 `undockAll` |
| `electron/preload.cjs` & `src/types/ogb.d.ts` | 暴露仅限本地页的 `window.ogb.lcedaWindow` 桥（不进入 `REMOTE_SAFE`） |
| `src/lib/lceda-ai-activity.ts` | 检测当前活跃 bot/群聊中的 `lceda_*` 工具调用与写操作状态 |
| `src/components/LcedaPanel.tsx` | 顶部工具栏、AI 动作状态条、并发编辑警告与接管按钮、会话下拉框、停靠/并排模式切换记忆与占位区坐标上报 |

## 手工验收清单

1. 打开右侧「嘉立创EDA」面板，本地嘉立创 EDA 窗口无缝停靠进面板，菜单、工具栏、画布完整显示。
2. 在聊天里让机器人打开工程并画图：停靠窗口内实时出现元件、连线与保存动作，顶部显示黄色并发提示与当前 AI 动作。
3. 直接在停靠窗口内点选、拖动、修改参数并保存：原生交互正常，`.eprj3` 磁盘时间更新，无双副本冲突。
4. 点击「还原为独立窗口」或关闭右侧面板：嘉立创客户端恢复为带边框与任务栏图标的正常独立窗口。
5. 退出「极速工程」应用：嘉立创客户端窗口自动还原且不被关闭、不丢失未保存改动。
6. 客户端退出或崩溃：面板状态灯变红，可一键「重启客户端并停靠」。
7. 拖动主窗口、最小化/还原或切换不同 DPI 显示器：停靠窗口同步跟随、不跑偏、无残影。
8. 断网状态下全部本地停靠与交互功能正常。
