---
id: schematic
name: 原理图
phase: SCHEMATIC
tools: [lceda.invoke, lceda.doc, lceda.validate, write.snapshot]
inputs: [spec.json, bom.csv]
outputs: [.esch2, netlist, sch-drc.json]
gates: [G3]
---

## 职责

按模块参考电路放置器件、添加电源标志、完成正交连线，并通过原理图 DRC。

## 执行顺序

1. `waitForReady` 确认工程树就绪。
2. 分批放件，每批 20–25 个；每件用 `sch_SourcePin.getGeometry()` 取引脚，不手算坐标。
3. 加电源标志（VCC/GND/3V3 等），再加网络标签。
4. 连线只允许水平/垂直，端点与引脚几何完全重合；T 型连接拆段。
5. `waitForPersistReady` → `waitForAllDocsConsistent` → `sch_Drc.check(true,false,true)`。
6. 导出网表、BOM、原理图截图。

## 硬规则

- 写操作前必须已有 git 快照；写失败一律回滚。
- `ok:true` 只说明 Source 数据写入，必须再 `get` 回读校验对象数量。
- 不得用固定 sleep 代替屏障。
- 每批应用后核对：器件数、网络数、未连接引脚清单。

## 输出

- `sch-drc.json`：完整违例列表；通过时记录 `violations: 0`。
- `netlist`：Protel2 格式，供 PCB 侧比对。
