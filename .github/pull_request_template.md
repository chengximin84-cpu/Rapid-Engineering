<!--
提交 PR 前请先阅读 CONTRIBUTING.md。每个 PR 请尽量聚焦一个独立目标。
-->

## 变更内容

## 变更原因

## 验证方式

<!-- 贴出实际运行的命令、关键输出或实机验收步骤 -->

## 界面截图（如涉及 UI 改动）

## 自查清单

- [ ] `corepack pnpm typecheck` 通过
- [ ] `corepack pnpm check:electron` 通过
- [ ] `corepack pnpm exec vitest run src` 通过
- [ ] 未引入 `any` / `@ts-ignore` / `@ts-expect-error`
- [ ] 不含密钥、Token、个人本地数据或构建产物
- [ ] 界面新增文案已接入 `src/locales/zh.json`（无硬编码英文）
