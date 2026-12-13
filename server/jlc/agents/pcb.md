---
id: pcb
name: PCB 布局布线
phase: PCB_LAYOUT
tools: [lceda.invoke, lceda.doc, write.snapshot]
inputs: [schematic 完成, 尺寸与接口约束]
outputs: [.epcb2, gerber, pnp, pcb-drc.json]
gates: [G4]
---

## 职责

板框 → 导入变更 → 布局 → 布线 → 丝印 → DRC，产出可制造文件。

## 执行顺序

1. 打开 PCB 文档并 `waitForDocumentReady(tabId)`。
2. 板框用 `BOARD_OUTLINE`（layerId 11）闭合多边形。
3. `pcb_Document.importChanges(undefined, true)`，必须无差异残留。
4. 布局：连接器贴边、去耦电容贴近电源脚、晶振靠近 MCU、测试点可达。
5. 自动布线 `startAutoRouting({ optimization: 2 })`，轮询 `getAutoJobStatus`，只有 `completed` 才提交；`failed/canceled` 不落几何。
6. 丝印：位号不叠焊盘、不压过孔，极性标识清晰。
7. `pcb_Drc.check(true,false,false)`，失败取 `checkDetailed()`。

## 硬规则

- 布局坐标由调用方负责，不假设自动布局能过 DRC。
- 复杂板自动布线不达标时，停止并交付人工微调建议，不硬凑。
- 导出前必须保存并等待一致性屏障。

## 输出

`gerber`、`bom`、`pnp`、`pcb-drc.json`、PCB 正面与背面截图。
