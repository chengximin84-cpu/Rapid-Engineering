import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "./atomic.ts";
import { DATA_DIR } from "./config.ts";
import type { AcceptanceCaseInput, AcceptanceCaseRecord } from "../shared/acceptance-cases.ts";

export const ACCEPTANCE_CASES_FILE = join(DATA_DIR, "acceptance-cases.json");
export const MAX_ACCEPTANCE_CASES = 200;

const artifactSchema = z.object({
  label: z.string().trim().min(1).max(120),
  path: z.string().trim().max(500).optional(),
  note: z.string().trim().max(500).optional(),
});

const storedCaseSchema = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/),
  name: z.string().trim().min(1).max(120),
  kind: z.string().trim().min(1).max(40),
  summary: z.string().trim().min(1).max(2000),
  eprjPath: z.string().trim().max(500).optional(),
  artifacts: z.array(artifactSchema).max(40),
  details: z.string().max(20_000).optional(),
  confirmedBy: z.string().trim().min(1).max(80),
  botId: z.string().trim().max(80).optional(),
  threadId: z.string().trim().max(80).optional(),
  confirmedAt: z.number(),
});

const fileSchema = z.object({
  version: z.literal(1),
  cases: z.array(z.unknown()),
});

export const acceptanceCaseInputSchema = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/).optional(),
  name: z.string().trim().min(1, "项目名称不能为空").max(120),
  kind: z.string().trim().min(1).max(40).optional(),
  summary: z.string().trim().min(1, "项目摘要不能为空").max(2000),
  eprjPath: z.string().trim().max(500).optional(),
  artifacts: z.array(artifactSchema).max(40).optional(),
  details: z.string().max(20_000).optional(),
  confirmedBy: z.string().trim().min(1).max(80).optional(),
  botId: z.string().trim().max(80).optional(),
  threadId: z.string().trim().max(80).optional(),
});

export interface AcceptanceCaseStore {
  list(): AcceptanceCaseRecord[];
  get(id: string): AcceptanceCaseRecord | null;
  save(input: AcceptanceCaseInput): AcceptanceCaseRecord;
  remove(id: string): boolean;
}

export function createAcceptanceCaseStore(file: string = ACCEPTANCE_CASES_FILE): AcceptanceCaseStore {
  const load = (): AcceptanceCaseRecord[] => {
    if (!existsSync(file)) return [];
    try {
      const parsed = fileSchema.parse(JSON.parse(readFileSync(file, "utf8")));
      return parsed.cases.flatMap((entry) => {
        const valid = storedCaseSchema.safeParse(entry);
        return valid.success ? [valid.data] : [];
      });
    } catch {
      return [];
    }
  };

  const persist = (cases: AcceptanceCaseRecord[]): void => {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileAtomic(file, JSON.stringify({ version: 1, cases }, null, 2), { mode: 0o600 });
  };

  return {
    list() {
      return load().sort((a, b) => b.confirmedAt - a.confirmedAt);
    },
    get(id) {
      return load().find((entry) => entry.id === id) ?? null;
    },
    save(raw) {
      const parsed = acceptanceCaseInputSchema.parse(raw);
      const current = load();
      const id = parsed.id ?? `case-${randomUUID().slice(0, 8)}`;
      const existingIndex = current.findIndex((entry) => entry.id === id);
      const record: AcceptanceCaseRecord = {
        id,
        name: parsed.name,
        kind: parsed.kind ?? "硬件工程",
        summary: parsed.summary,
        ...(parsed.eprjPath ? { eprjPath: parsed.eprjPath } : {}),
        artifacts: (parsed.artifacts ?? []).map((item) => ({
          label: item.label,
          ...(item.path ? { path: item.path } : {}),
          ...(item.note ? { note: item.note } : {}),
        })),
        ...(parsed.details?.trim() ? { details: parsed.details.trim() } : {}),
        confirmedBy: parsed.confirmedBy ?? "需求澄清工程师",
        ...(parsed.botId ? { botId: parsed.botId } : {}),
        ...(parsed.threadId ? { threadId: parsed.threadId } : {}),
        confirmedAt: Date.now(),
      };
      if (existingIndex >= 0) current[existingIndex] = record;
      else current.unshift(record);
      const trimmed = current.sort((a, b) => b.confirmedAt - a.confirmedAt).slice(0, MAX_ACCEPTANCE_CASES);
      persist(trimmed);
      return record;
    },
    remove(id) {
      const current = load();
      const next = current.filter((entry) => entry.id !== id);
      if (next.length === current.length) return false;
      persist(next);
      return true;
    },
  };
}
