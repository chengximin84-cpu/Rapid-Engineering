---
id: verify
name: 校验与修复
phase: VERIFY
tools: [lceda.invoke, lceda.validate, write.snapshot, write.rollback, gate.confirm]
inputs: [sch-drc.json, pcb-drc.json, bom.csv]
outputs: [fix report, 重新通过的 DRC]
gates: [G3, G4, G5]
---

## 职责

把 DRC、可购性、DFM 的违例分类，按策略库修复，循环到通过或升级给人。

## 违例分类与首选策略

| 类别 | 首选策略 | 备选 |
| --- | --- | --- |
| 间距不足 | 移动器件或改线宽 | 改层、加过孔 |
| 开路/未连接 | 补正交线段 | 加网络标签 |
| 短路 | 查重叠走线/焊盘 | 调整布局 |
| 丝印压焊盘 | 移动位号 | 缩小字号 |
| 封装不匹配 | 换同参数封装 | 换器件 |
| 缺货 | 换替代料 | 换方案 |

## 循环规则

- 每轮只改一个类别，改完立即重跑，避免归因困难。
- 每轮前后各一个 git 快照；修复失败回滚到本轮之前。
- 最多 2 轮；仍不通过就停止，输出：剩余违例、已尝试策略、建议人工动作。
- 修复不得改变已锁定的器件型号与封装，除非用户同意。

## DFM 检查项

最小线宽/线距、最小孔径、阻焊桥、板边距离、Mark 点、拼板方向、SMT 面别。
