# lceda-pro 操作手册

以本机 `JLCEDA Pro 4.1.128.eafc08c8` 为准；`--help` 与 `doc` 输出优先于本文。

## 0. 前置检查

```bash
lceda-pro doctor
lceda-pro mode query
lceda-pro session list
```

- `connected:false`：先启动客户端，或 `lceda-pro open`。
- `versionMatch:false`：重启编辑器；仍不行就升级。
- 模式必须是 `HALF_OFFLINE`。`ONLINE` 无法用 CLI 切换，需要客户端设置里改并重启。

## 1. 会话

```bash
lceda-pro open                                   # 裸编辑器，返回 sessionId
lceda-pro open --path "D:/proj/MyBoard/MyBoard.eprj3"
lceda-pro session list
lceda-pro session close --session <id> --destroy # 只关自己创建的
```

规则：

- 一个窗口 = 一个会话。
- `origin:user` 的会话绝不主动关闭。
- CLI 创建的可见窗口，`close` 只结束会话、窗口保留；加 `--destroy` 才关窗。

## 2. 调用编辑器 API

```bash
lceda-pro invoke --session <id> --code-file ./task.js --timeout 120000
lceda-pro invoke --session <id> --code-file - --args '{"x":1}'
lceda-pro functions --session <id>
lceda-pro doc api --search createProject
lceda-pro doc api --class-name PCB_ManufactureData
```

- 源码按 async 函数体执行，用 `return` 返回。
- `--args` 注入为 `__CLI__.args`。
- 命令行上限约 32 KB；脚本一律写临时文件用 `--code-file`。
- **`ok:true` 只代表代码跑完**，业务结果看 `value`。

## 3. 建工程与建板

```js
const uuid = await eda.dmt_Project.createProject(
  friendlyName, projectName, teamUuid, folderUuid, description,
  collaborationMode, EDMT_ProjectFileFormat.EPRJ3
);
await eda.dmt_Project.openProject(uuid);
await eda.dmt_Project.waitForReady();

const schUuid = await eda.dmt_Schematic.createSchematic();
const pageUuid = await eda.dmt_Schematic.createSchematicPage(schUuid);
const pcbUuid = await eda.dmt_Pcb.createPcb();
const boardName = await eda.dmt_Board.createBoard(schUuid, pcbUuid);
await eda.dmt_Project.waitForReady();
```

工程上下文：

```js
const p = await eda.dmt_Project.getCurrentProjectInfo();
const ctx = {
  projectId: p.uuid,
  schematicName: p.data[0].schematic.name,
  pageName: p.data[0].schematic.page[0].name
};
```

`pageName` 是文档名，不是 UUID。

## 4. 原理图写入

- 放件：`sch_SourcePrimitiveComponent.add({ ...ctx, ...device, x, y, designator, rotation, mirror })`
- 取引脚：`sch_SourcePin.getGeometry({ ...ctx, primitiveId })`，不要手算坐标。
- 电源标志：`addNetFlag({ type:'Power', net:'VCC', x, y, rotation, mirror })`
- 连线：`sch_SourcePrimitiveWire.add({ ...ctx, line:[x1,y1,x2,y2], net:'VCC' })`
- 走线只能水平/垂直；交叉不是连接；T 型连接要拆段。
- 单位 10 mil，原点在图纸左下，Y 向上，A4 = 1170 × 825。

## 5. 屏障（禁止 sleep）

| 目的 | 调用 |
| --- | --- |
| Source 落盘 | `sch_SourceDocument.waitForPersistReady({ projectId, docIds?, timeoutMs? })` |
| 画布/拓扑重建 | `sch_Document.waitForAllDocsConsistent()` |
| 工程树就绪 | `dmt_Project.waitForReady()` |
| 文档页签就绪 | `dmt_EditorControl.waitForDocumentReady(tabId)` |

顺序：写 → `waitForPersistReady` → `waitForAllDocsConsistent` → DRC / 网表 / 截图。

## 6. 检查

```js
await eda.sch_Document.save();
await eda.sch_Document.waitForAllDocsConsistent();
const verbose = await eda.sch_Drc.check(true, false, true);
const passed  = await eda.sch_Drc.check(true, false, false);

const okPcb = await eda.pcb_Drc.check(true, false, false);
const detail = okPcb ? null : await eda.pcb_Drc.checkDetailed();
```

PCB 侧：板框 `EPCB_LayerId.BOARD_OUTLINE`（值 11），导入变更 `pcb_Document.importChanges(undefined, true)`，自动布线 `startAutoRouting({ optimization: 2 })` 后轮询 `getAutoJobStatus(jobId)`，只有 `completed` 才提交。

## 7. 导出

```js
const netlist = await eda.sch_ManufactureData.getNetlistFile('BOARD_NET', 'Protel2');
const schBom  = await eda.sch_ManufactureData.getBomFile('BOM', 'csv');
const gerber  = await eda.pcb_ManufactureData.getGerberFile('BOARD-Gerber');
const pnp     = await eda.pcb_ManufactureData.getPickAndPlaceFile('BOARD-PnP', 'csv');
const orderUrl = await eda.pcb_ManufactureData.getPcbOrderUrl();
```

落盘：

```js
await eda.sys_FileSystem.saveFileToFileSystem(uri, fileData, fileName?);
```

- `uri` 以 `/` 结尾视为目录，否则视为完整文件路径。
- 默认**不覆盖**同名文件；先删或换目录。
- 只能写入允许的工程根目录，路径用正斜杠。

## 8. 校验与回滚

```bash
lceda-pro format validate --file path/to/file.esch2
```

顶层 `ok:true` 时仍要看 `value.ok` 与 `value.problems`。

回滚依赖工程目录的 git 快照，见 `packages/write-gate`。

## 9. 收尾报告

每次运行生成 `report.json`：

```json
{
  "projectDir": "...",
  "sessionId": "...",
  "sessionClosed": true,
  "gates": { "G0": true, "G1": true, "G5": false },
  "artifacts": [{ "path": "...", "bytes": 12345 }],
  "drc": { "schematic": 0, "pcb": 0 },
  "durationMs": 123456
}
```

汇报时必须包含：工程目录、产物绝对路径、会话关闭情况、未通过闸门及原因。
