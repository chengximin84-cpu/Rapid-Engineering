import { acceptanceCaseInputSchema, type AcceptanceCaseStore } from "../acceptance-cases.ts";
import { PASS, type RouteHandler } from "./table.ts";

export interface AcceptanceCaseRouteDeps {
  cases: AcceptanceCaseStore;
  changed?: () => void;
}

export function createAcceptanceCaseRoutes(deps: AcceptanceCaseRouteDeps): RouteHandler {
  return async ({ req, res, path, method, json, readBody }) => {
    if (path === "/api/acceptance-cases" && method === "GET") {
      return json(res, 200, { cases: deps.cases.list() });
    }
    if (path === "/api/acceptance-cases" && method === "POST") {
      const body = await readBody(req);
      const parsed = acceptanceCaseInputSchema.safeParse(body);
      if (!parsed.success) {
        return json(res, 400, { error: parsed.error.issues[0]?.message ?? "无效的验收案例数据" });
      }
      const saved = deps.cases.save(parsed.data);
      deps.changed?.();
      return json(res, 201, { case: saved });
    }
    const match = path.match(/^\/api\/acceptance-cases\/([\w-]+)$/);
    if (!match) return PASS;
    if (method === "GET") {
      const found = deps.cases.get(match[1]!);
      return found ? json(res, 200, { case: found }) : json(res, 404, { error: "未找到该验收案例" });
    }
    if (method === "DELETE") {
      const removed = deps.cases.remove(match[1]!);
      if (!removed) return json(res, 404, { error: "未找到该验收案例" });
      deps.changed?.();
      return json(res, 200, { ok: true });
    }
    return PASS;
  };
}
