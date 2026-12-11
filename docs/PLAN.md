# 方案

## 目标

把"一句话硬件需求 → 可下单工程"做成一条可复现、可验证、可增量迭代的流水线，而不是一次性生成一张图。

## 锁定决策（2026-12-11）

| 决策 | 结论 |
| --- | --- |
| EDA 运行模式 | 半离线（`HALF_OFFLINE`），本地 `.eprj3` 目录作为单一事实源 |
| 工程文件管理 | 每个工程目录进 git，闸门即 commit，回滚即 checkout |
| EDA 面板形态 | 右侧 `WebContentsView` 内嵌在线编辑器（独立登录态），同面板"会话"页签放连接与产物；不嵌入桌面客户端原生窗口 |
| 首期范围 | CLI 内核 + 单板竖切，GUI 壳后置 |
| 选型数据 | 立创商城开放平台 API，本地缓存 + 限流 |

## 分层

1. **eda-cli**：`lceda-pro` 子进程封装。统一解析 JSON，强制 `ok` 与 `value` 双判定，管理会话、超时、临时脚本文件与审计日志。
2. **write-gate**：写操作流水线。计划 → 差异预览 → `format validate` → 应用 → DRC 复核 → git 快照；任一步失败回滚到上一个快照。
3. **agent-core**：六个 Bot 的提示词、工具白名单、输入输出契约与闸门。总控 Bot 持有状态机，其余 Bot 只能通过工具层动工程。
4. **knowledge（待建）**：模块化参考电路，首版覆盖 Type-C 供电、555 定时、LDO、DC-DC 升压、ESP32-C3 最小系统、TP4056 充电。
5. **desktop**：Electron + Vite + React，左侧 Bot 列表、中间对话、右侧内嵌 EDA 编辑器；工具桥经 IPC 调 `lceda-pro`。

## 状态机

```
SPEC → SOURCED → SCHEMATIC → ERC_PASS → PCB_LAYOUT → DRC_PASS → EXPORTED → ORDERABLE
                                  ↑____________修复循环____________|
```

每个状态迁移都必须有对应证据文件（规格 JSON、BOM、DRC 报告、Gerber 清单、`report.json`）。没有证据不迁移。

## 受控写层

- 输入是 JSON DSL，不是自由文本，也不是直接生成 `.esch2`。
- 器件坐标一律用 `sch_SourcePin.getGeometry()` 取，不手算。
- 连线只允许水平/垂直，端点必须与引脚几何完全重合。
- 写后屏障：`waitForPersistReady` → `waitForAllDocsConsistent` → DRC。禁止用固定 sleep 代替。
- 每批器件 20–25 个；大脚本用 `--code-file`。

## 增量改版

1. 解析 `.esch2` / `.epcb2`，建立 `模块 → 器件 → 锁定标记` 索引。
2. 需求 diff 映射到模块 diff。
3. 删除/新增/替换只发生在受影响模块；锁定器件、封装、区域外走线不动。
4. 重新导入 PCB 变更，只对受影响区域重新布局与布线，重跑 DRC。
5. 输出人可读的变更摘要 + git diff，人确认后合并。

## 已知约束

- 官方没有独立 ERC 命令，验收口径是 `sch_Drc.check()` + 原理图/PCB 网表对比。
- PCB Source 类在官方文档中标注 alpha/beta，签名以本地 `lceda-pro doc api` 为准。
- 自动布线 `optimization: 2` 快但质量一般，复杂板需人工微调。
- BOM 现货率只能保证查询时刻；库存波动必须有替代料方案。
- `invoke` 的 `ok:true` 只代表 JS 执行完毕，业务结果看 `value`。

## 里程碑

| 阶段 | 内容 | 出口 |
| --- | --- | --- |
| M0 | 模式确认、eda-cli、write-gate、空工程竖切 | doctor 通过，建板流程可重跑，会话正确关闭 |
| M1 | 555 呼吸灯板竖切 | DRC 0，Gerber/BOM/PnP 落盘 |
| M2 | 两个案例 + 增量改版 | 三案例 DRC 0，改版 ≤ 5 分钟 |
| M3 | Electron 壳 | 侧栏唤起 EDA、任务时间线与产物抽屉可用 |
| M4 | 开源交付 | 中文 README、验收表、双模型运行记录 |
| M5 | 实板验证（人工） | 下单、回板、焊接点亮、问题回流 |
