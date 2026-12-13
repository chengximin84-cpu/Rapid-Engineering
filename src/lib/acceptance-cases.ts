import { useEffect, useState } from "react";
import { api } from "@/state/store";
import type { AcceptanceCaseArtifact, AcceptanceCaseInput, AcceptanceCaseRecord } from "../../shared/acceptance-cases";

export type { AcceptanceCaseArtifact, AcceptanceCaseInput, AcceptanceCaseRecord };

const listeners = new Set<() => void>();
let cached: AcceptanceCaseRecord[] = [];
let loaded = false;

function emit() {
  for (const listener of listeners) listener();
}

export async function refreshAcceptanceCases(): Promise<AcceptanceCaseRecord[]> {
  try {
    const res = await api<{ cases?: AcceptanceCaseRecord[] }>("/api/acceptance-cases", { background: true });
    cached = Array.isArray(res?.cases) ? res.cases : [];
    loaded = true;
    emit();
  } catch {
    // Keep last known cases when offline or during transient reconnects.
  }
  return cached;
}

export function notifyAcceptanceCasesChanged(): void {
  void refreshAcceptanceCases();
}

export async function saveAcceptanceCase(input: AcceptanceCaseInput): Promise<AcceptanceCaseRecord> {
  const res = await api<{ case: AcceptanceCaseRecord }>("/api/acceptance-cases", {
    method: "POST",
    body: JSON.stringify(input),
  });
  const saved = res.case;
  cached = [saved, ...cached.filter((item) => item.id !== saved.id)];
  loaded = true;
  emit();
  return saved;
}

export async function removeAcceptanceCase(id: string): Promise<void> {
  await api<{ ok: true }>(`/api/acceptance-cases/${encodeURIComponent(id)}`, { method: "DELETE" });
  cached = cached.filter((item) => item.id !== id);
  emit();
}

export function useAcceptanceCases(): { cases: AcceptanceCaseRecord[]; loaded: boolean } {
  const [state, setState] = useState<{ cases: AcceptanceCaseRecord[]; loaded: boolean }>({ cases: cached, loaded });

  useEffect(() => {
    const sync = () => setState({ cases: cached, loaded });
    listeners.add(sync);
    if (!loaded) void refreshAcceptanceCases();
    else sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  return state;
}

/** Builds a contextual Chinese question prompt referencing the confirmed project for 需求澄清工程师. */
export function buildAcceptanceCaseQuestionPrompt(item: AcceptanceCaseRecord, question?: string): string {
  const lines = [
    `关于已归档验收案例「${item.name}」（${item.kind}，确认人：${item.confirmedBy}）：`,
    `- 项目摘要：${item.summary}`,
  ];
  if (item.eprjPath) lines.push(`- 嘉立创EDA工程：${item.eprjPath}`);
  if (item.artifacts.length > 0) {
    lines.push(
      `- 交付物：${item.artifacts.map((a) => (a.path ? `${a.label}（${a.path}）` : a.label)).join("、")}`,
    );
  }
  const trimmed = question?.trim();
  lines.push("", trimmed ? `我想追问：${trimmed}` : "请结合该验收案例的交付物，帮我解答以下细节问题：");
  return lines.join("\n");
}
