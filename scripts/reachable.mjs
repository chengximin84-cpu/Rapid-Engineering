// Lists renderer modules reachable from src/main.tsx, for pruning dead upstream features.
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const src = path.join(root, "src");
const exts = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".json"];
const seen = new Set();
const queue = [path.join(src, "main.tsx")];

const resolveFile = (base) => {
  const candidates = [base, ...exts.map((e) => base + e), ...exts.map((e) => path.join(base, "index" + e))];
  return candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile()) ?? null;
};

const resolveSpec = (spec, from) => {
  let base;
  if (spec.startsWith("@/")) base = path.join(src, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null;
  return resolveFile(base);
};

const importRe = /(?:^|[^.\w])(?:import|export)\s+(?:type\s+)?[^'"()]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

while (queue.length) {
  const file = queue.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch { continue; }
  for (const m of text.matchAll(importRe)) {
    const spec = m[1] ?? m[2] ?? m[3];
    const next = resolveSpec(spec, file);
    if (next && !seen.has(next)) queue.push(next);
  }
}

const rel = (p) => path.relative(root, p).replace(/\\/g, "/");
const out = [...seen].map(rel).sort();
if (process.argv.includes("--json")) console.log(JSON.stringify(out, null, 0));
else console.log(out.join("\n"));
