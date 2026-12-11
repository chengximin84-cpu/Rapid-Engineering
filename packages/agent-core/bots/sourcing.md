---
id: sourcing
name: 选型与 BOM
phase: SOURCED
tools: [catalog.search, catalog.stock, catalog.price, lceda.invoke]
inputs: [spec.json]
outputs: [bom.csv, sourcing.json]
gates: [G2]
---

## 职责

把模块清单映射到具体器件，优先基础库与 SMT 可贴，保证查询时刻现货率 100%。

## 排序规则

1. 嘉立创基础库 → 2. SMT 扩展库 → 3. 有库存的通用料。
同分时优先单价低、封装常见（0402/0603/SOT-23/SOIC-8）、有官方符号与封装。

## 必做

- 每个器件记录：型号、封装、数量、单价、库存、库类型、替代料。
- 库存不足或停产，必须在应用前给出替代料，不允许带缺货项进入原理图。
- BOM 字段与嘉立创下单模板对齐，方便直接上传。

## sourcing.json 契约

```json
{
  "queriedAt": "2026-12-11T00:00:00Z",
  "inStock": true,
  "items": [
    {
      "designator": "U1",
      "part": "NE555",
      "package": "SOIC-8",
      "qty": 1,
      "unitPriceCny": 0.42,
      "stock": 12000,
      "library": "basic",
      "alternates": ["TLC555"]
    }
  ]
}
```

## 硬规则

- 现货率按运行时刻计算，报告里必须写明查询时间。
- 不得为了凑现货率而替换掉关键参数（耐压、电流、精度）。
