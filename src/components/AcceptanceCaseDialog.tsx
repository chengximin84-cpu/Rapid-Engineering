import { useState } from "react";
import { Check, CheckCircle2, CircuitBoard, Copy, FileText, MessageSquare, Trash2, X } from "lucide-react";
import {
  buildAcceptanceCaseQuestionPrompt,
  removeAcceptanceCase,
  saveAcceptanceCase,
  type AcceptanceCaseRecord,
} from "@/lib/acceptance-cases";
import { copyText } from "@/lib/copy-text";

const QUICK_QUESTIONS = [
  "核对一下这个项目的关键器件选型与替代料方案",
  "说明电源方案、关键网络命名与 PCB 布局注意事项",
  "汇总一下 BOM 成本与嘉立创下单前的检查项",
  "列出首板回板后的上电与功能验收步骤",
] as const;

function formatConfirmedTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function AcceptanceCaseDialog({
  item,
  onClose,
  onAsk,
  onOpenLceda,
}: {
  item: AcceptanceCaseRecord;
  onClose: () => void;
  onAsk: (prompt: string) => void;
  onOpenLceda: () => void;
}) {
  const [question, setQuestion] = useState("");
  const [copiedPath, setCopiedPath] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const askWith = (text?: string) => {
    onAsk(buildAcceptanceCaseQuestionPrompt(item, text ?? question));
    onClose();
  };

  const handleCopyPath = async () => {
    if (!item.eprjPath) return;
    await copyText(item.eprjPath);
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 1800);
  };

  const handleDelete = async () => {
    if (!window.confirm(`确定要从「验收案例」中删除「${item.name}」吗？`)) return;
    setDeleting(true);
    setError("");
    try {
      await removeAcceptanceCase(item.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`验收案例：${item.name}`}
        className="flex max-h-[86vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl border border-hairline/60 bg-panel shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-hairline/40 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 size={16} className="shrink-0 text-accent" aria-hidden="true" />
              <h2 className="truncate text-[16px] font-semibold text-ink">{item.name}</h2>
              <span className="rounded-md bg-raised px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                {item.kind}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-ink-tertiary">
              已由 {item.confirmedBy} 确认归档 · {formatConfirmedTime(item.confirmedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <section>
            <h3 className="text-[12px] font-medium text-ink-secondary">项目摘要</h3>
            <p className="mt-1 whitespace-pre-wrap rounded-xl bg-inset px-3.5 py-2.5 text-[13px] leading-relaxed text-ink">
              {item.summary}
            </p>
          </section>

          {item.eprjPath && (
            <section>
              <h3 className="text-[12px] font-medium text-ink-secondary">嘉立创 EDA 工程（.eprj3）</h3>
              <div className="mt-1 flex items-center gap-2 rounded-xl bg-inset px-3 py-2">
                <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink">{item.eprjPath}</code>
                <button
                  type="button"
                  onClick={() => void handleCopyPath()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink"
                >
                  {copiedPath ? <Check size={13} /> : <Copy size={13} />}
                  {copiedPath ? "已复制" : "复制路径"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLceda();
                    onClose();
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-accent/12 px-2 py-1 text-[12px] font-medium text-accent hover:bg-accent/20"
                >
                  <CircuitBoard size={13} />
                  打开嘉立创EDA
                </button>
              </div>
            </section>
          )}

          {item.artifacts.length > 0 && (
            <section>
              <h3 className="text-[12px] font-medium text-ink-secondary">工程交付物清单</h3>
              <ul className="mt-1.5 space-y-1.5">
                {item.artifacts.map((artifact, index) => (
                  <li
                    key={`${artifact.label}-${index}`}
                    className="flex items-start gap-2 rounded-xl border border-hairline/40 bg-inset/60 px-3 py-2 text-[12px]"
                  >
                    <FileText size={14} className="mt-0.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-ink">{artifact.label}</div>
                      {artifact.path && (
                        <div className="mt-0.5 break-all font-mono text-[11px] text-ink-secondary">{artifact.path}</div>
                      )}
                      {artifact.note && <div className="mt-0.5 text-ink-tertiary">{artifact.note}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {item.details && (
            <section>
              <h3 className="text-[12px] font-medium text-ink-secondary">验收详情与记录</h3>
              <pre className="mt-1 max-h-52 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-inset px-3.5 py-2.5 font-sans text-[12px] leading-relaxed text-ink">
                {item.details}
              </pre>
            </section>
          )}

          <section className="rounded-xl border border-hairline/50 bg-card/60 p-3.5">
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
              <MessageSquare size={14} className="text-accent" aria-hidden="true" />
              询问此项目细节
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => askWith(preset)}
                  className="rounded-full border border-hairline/60 bg-panel px-2.5 py-1 text-[11px] text-ink-secondary hover:border-accent/50 hover:text-ink"
                >
                  {preset}
                </button>
              ))}
            </div>
            <form
              className="mt-2.5 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                askWith();
              }}
            >
              <input
                type="text"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="输入你想追问的原理图、选型、PCB、BOM 或验收细节…"
                className="min-w-0 flex-1 rounded-lg border border-hairline/60 bg-inset px-3 py-1.5 text-[13px] text-ink placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:brightness-110"
              >
                问需求澄清工程师
              </button>
            </form>
          </section>

          {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
        </div>

        <div className="flex items-center justify-between border-t border-hairline/40 px-5 py-3">
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleDelete()}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] text-danger hover:bg-danger/10 disabled:opacity-50"
          >
            <Trash2 size={14} />
            {deleting ? "删除中…" : "删除案例"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-raised px-3.5 py-1.5 text-[12px] font-medium text-ink hover:bg-control"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

export function NewAcceptanceCaseDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (record: AcceptanceCaseRecord) => void;
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState("硬件工程");
  const [summary, setSummary] = useState("");
  const [eprjPath, setEprjPath] = useState("");
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !summary.trim()) {
      setError("请填写项目名称与项目摘要。");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = await saveAcceptanceCase({
        name: name.trim(),
        kind: kind.trim() || "硬件工程",
        summary: summary.trim(),
        ...(eprjPath.trim() ? { eprjPath: eprjPath.trim() } : {}),
        ...(details.trim() ? { details: details.trim() } : {}),
        confirmedBy: "需求澄清工程师",
      });
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label="归档已确认项目到验收案例"
        onSubmit={(event) => void submit(event)}
        className="flex w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border border-hairline/60 bg-panel shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-hairline/40 px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-ink">归档项目到验收案例</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-[13px]">
          <div className="grid grid-cols-[1fr_120px] gap-2.5">
            <label className="block">
              <span className="text-[12px] text-ink-secondary">项目名称 *</span>
              <input
                type="text"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="例如：Type-C 555 呼吸灯板"
                className="mt-1 w-full rounded-lg border border-hairline/60 bg-inset px-3 py-1.5 text-ink placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[12px] text-ink-secondary">类别</span>
              <input
                type="text"
                value={kind}
                onChange={(event) => setKind(event.target.value)}
                placeholder="MCU / 电源"
                className="mt-1 w-full rounded-lg border border-hairline/60 bg-inset px-3 py-1.5 text-ink placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[12px] text-ink-secondary">项目摘要与确认结论 *</span>
            <textarea
              required
              rows={3}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="概括核心功能、关键器件、ERC/DRC 校验与打样成本结论"
              className="mt-1 w-full rounded-lg border border-hairline/60 bg-inset px-3 py-1.5 text-ink placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-[12px] text-ink-secondary">嘉立创 EDA 工程路径（.eprj3，可选）</span>
            <input
              type="text"
              value={eprjPath}
              onChange={(event) => setEprjPath(event.target.value)}
              placeholder="例如：D:\projects\breath-led\breath-led.eprj3"
              className="mt-1 w-full rounded-lg border border-hairline/60 bg-inset px-3 py-1.5 font-mono text-[12px] text-ink placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-[12px] text-ink-secondary">验收细节与交付说明（可选）</span>
            <textarea
              rows={3}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              placeholder="补充 BOM 核对要点、首板上电检查或风险备注"
              className="mt-1 w-full rounded-lg border border-hairline/60 bg-inset px-3 py-1.5 text-ink placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
            />
          </label>

          {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-hairline/40 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-raised px-3.5 py-1.5 text-[12px] font-medium text-ink hover:bg-control"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-[12px] font-medium text-white hover:brightness-110 disabled:opacity-50"
          >
            {saving ? "归档中…" : "确认归档"}
          </button>
        </div>
      </form>
    </div>
  );
}
