import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createAcceptanceCaseStore } from "./acceptance-cases.ts";
import { json, readBody } from "./harness/http.ts";
import { createAcceptanceCaseRoutes } from "./routes/acceptance-cases.ts";
import { dispatchRoutes } from "./routes/table.ts";

const servers: Server[] = [];
const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(done))));
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function serve() {
  const dir = mkdtempSync(join(tmpdir(), "omb-acceptance-cases-"));
  dirs.push(dir);
  const cases = createAcceptanceCaseStore(join(dir, "acceptance-cases.json"));
  const changed = vi.fn();
  const routes = [createAcceptanceCaseRoutes({ cases, changed })];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const handled = await dispatchRoutes(routes, {
      req, res, url, path: url.pathname, method: req.method ?? "GET",
      auth: { kind: "loopback", scopes: ["admin", "client"] }, json, readBody,
    });
    if (!handled) json(res, 404, { error: "not found" });
  });
  servers.push(server);
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, cases, changed };
}

describe("acceptance cases store & routes", () => {
  it("starts empty, archives a confirmed project from 需求澄清工程师, reads details, and deletes cleanly", async () => {
    const { base, changed } = await serve();
    expect(await (await fetch(`${base}/api/acceptance-cases`)).json()).toEqual({ cases: [] });

    const invalid = await fetch(`${base}/api/acceptance-cases`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "", summary: "" }),
    });
    expect(invalid.status).toBe(400);

    const created = await fetch(`${base}/api/acceptance-cases`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "ESP32-C3 温湿度传感器板",
        kind: "MCU",
        summary: "Type-C 供电 + SHT40 + ESP32-C3，ERC/DRC 零错误，5 片打样含 SMT 约 86 元。",
        eprjPath: "D:\\projects\\esp32c3-sht40\\esp32c3-sht40.eprj3",
        artifacts: [
          { label: "硬件需求规格书 PRD", path: "docs/prd.md" },
          { label: "嘉立创可下单 BOM", path: "bom/jlcpcb-bom.csv", note: "100% 基础库+现货" },
        ],
        details: "首板上电静态电流 28mA，I2C 读数正常。",
      }),
    });
    expect(created.status).toBe(201);
    const saved = (await created.json()) as { case: { id: string; confirmedBy: string; name: string } };
    expect(saved.case.confirmedBy).toBe("需求澄清工程师");
    expect(saved.case.name).toBe("ESP32-C3 温湿度传感器板");
    expect(changed).toHaveBeenCalledTimes(1);

    const listed = (await (await fetch(`${base}/api/acceptance-cases`)).json()) as { cases: Array<{ id: string; name: string }> };
    expect(listed.cases.map((c) => c.id)).toEqual([saved.case.id]);

    const detail = await fetch(`${base}/api/acceptance-cases/${saved.case.id}`);
    expect(detail.status).toBe(200);
    expect((await detail.json() as { case: { eprjPath: string } }).case.eprjPath).toContain(".eprj3");

    const del = await fetch(`${base}/api/acceptance-cases/${saved.case.id}`, { method: "DELETE" });
    expect(del.status).toBe(200);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(await (await fetch(`${base}/api/acceptance-cases`)).json()).toEqual({ cases: [] });
    expect((await fetch(`${base}/api/acceptance-cases/${saved.case.id}`, { method: "DELETE" })).status).toBe(404);
  });
});
