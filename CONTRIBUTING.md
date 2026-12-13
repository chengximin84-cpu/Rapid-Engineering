# 参与贡献 — 极速工程（Rapid-Engineering）

欢迎向 **极速工程（Rapid-Engineering）** 提交 Issue 和 Pull Request。

## 基本原则

- **聚焦纯本地硬件工程场景**：本项目定位为纯本地硬件工程 Agent 桌面端，不引入云账号、订阅计费、团队云、手机中继、自动更新等非本地依赖。
- **小步、单一职责的 PR**：每个 PR 聚焦一个明确目标，附带清晰的修改说明与验证命令输出。
- **保持类型与测试全绿**：禁止使用 `any`、`@ts-ignore`、`@ts-expect-error`；优先删减死代码而不是写空桩。
- **严禁提交个人数据或密钥**：不要提交 `.env`、API Key、立创商城凭据、本地数据目录、`dist/` 或 `*.log`。

## 开发环境搭建

环境要求：**Node.js 24+**、**pnpm**（推荐使用 `corepack pnpm`）。

```bash
git clone https://github.com/chengximin84-cpu/Rapid-Engineering.git
cd Rapid-Engineering
corepack pnpm install

# 启动本地服务、前端与桌面壳
corepack pnpm dev:server       # http://127.0.0.1:8799
corepack pnpm dev              # http://127.0.0.1:5199
corepack pnpm exec electron .  # Electron 桌面端
```

## 验证与测试规范

- **服务端或对话逻辑改动**：必须使用隔离的临时数据目录（设置 `OMB_DATA_DIR`）验证，严禁直接读写用户真实数据目录。具体流程参见 [`docs/verification/README.md`](docs/verification/README.md)。
- **界面改动**：遵循 [`DESIGN.md`](DESIGN.md)，所有用户可见文案必须写入 `src/locales/zh.json`（并保持与 `src/locales/en.json` key 对齐），禁止在 JSX/TS 中硬编码英文。
- **硬件工程预设改动**：参考 [`docs/presets.md`](docs/presets.md) 与 [`docs/verification/presets.md`](docs/verification/presets.md)。

提交 PR 前请确认以下检查通过：

```bash
corepack pnpm typecheck
corepack pnpm check:electron
corepack pnpm exec vitest run src
corepack pnpm build
```

## 工程约束

- **禁止通过 shell 拼接命令**：不要使用 `shell: true` 或向 `cmd.exe` 拼接用户输入字符串，所有参数必须通过 `argv` 传递。
- **密钥只写不回显**：API Key / 凭据通过配置接口保存后，对外仅返回是否已配置的布尔状态，不得写入日志、事件流或接口返回值。
- **跨平台兼容**：Windows 下注意路径分隔符与进程终止方式；macOS 专用逻辑须通过 `process.platform === "darwin"` 隔离。

## 开源许可

向本项目提交的贡献默认遵循 [Apache License 2.0](LICENSE)。
