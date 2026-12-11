---
name: lceda-agent
description: 用嘉立创 EDA 专业版 CLI（lceda-pro）把一个硬件需求做成可校验、可增量迭代、可下单的工程。适用于"帮我画一块板""把这版改一下""导出 Gerber 下单"这类任务。
---

# lceda-agent

## 何时使用

- 用户给出硬件需求，希望得到原理图 + PCB + 制造文件；
- 用户已有 `.eprj3` 工程，要求改版、复验或导出；
- 用户要求检查环境能否由 AI 接管 EDA。

## 前置检查（不可跳过）

```bash
lceda-pro doctor
lceda-pro mode query
lceda-pro session list
```

必须满足：`connected:true`、`versionMatch:true`、模式 `HALF_OFFLINE`。不满足就停止并说明原因。

## 开工前确认（G0）

向用户确认：工程名、存放目录、新建还是改版、交付物范围。确认前不得创建或修改工程。

## 工作流

1. **规格**：把需求拆成功能模块、接口、供电、尺寸、成本上限，写成 `spec.json`。
2. **选型**：基础库 → SMT 扩展库 → 有库存通用料；产出 `bom.csv`，查询时刻现货率必须 100%。
3. **建工程**：`lceda-pro open` 拿 `sessionId`；`createProject` 后建原理图、页面、PCB、Board，`waitForReady`。
4. **原理图**：分批放件（20–25/批），引脚坐标用 `getGeometry`，正交连线，加电源标志与网络标签。
5. **屏障**：`waitForPersistReady` → `waitForAllDocsConsistent` → DRC。
6. **PCB**：板框 layerId 11 → `importChanges` → 布局 → 自动布线轮询到 `completed` → DRC。
7. **导出**：Gerber、BOM、坐标文件，逐项校验文件存在且非空。
8. **收尾**：写 `report.json`，关闭自己创建的会话（`session close --session <id> --destroy`）。

## 写操作铁律

- 先计划、再 diff、再校验、最后应用；应用前必须有 git 快照。
- `invoke` 的 `ok:true` 只代表代码执行完，必须检查 `value` 与磁盘产物。
- 器件批次 ≤ 25；脚本 > 32 KB 用 `--code-file`；路径一律正斜杠。
- 不关闭 `origin:user` 的会话；不自动打开下单页面。

## 失败处理

- DRC 违例按类别逐个修，每轮只改一类，改完立即重跑。
- 连续两轮不通过就停止，输出剩余违例、已试策略、建议人工动作。
- 任何写操作失败，回滚到最近快照，不允许半成品留在工程里。

## 汇报格式

必须包含：工程目录、产物绝对路径与大小、原理图与 PCB 的 DRC 结果、BOM 现货率与查询时间、会话 ID 与是否关闭、未通过闸门及原因。
