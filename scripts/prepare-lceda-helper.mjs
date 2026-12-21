// Precompile the Windows Win32 JLCEDA window docking helper at build time so packaged installs never compile C# in %TEMP%.
import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compileHelperExe } from "../electron/lceda-window.mjs";

if (process.platform !== "win32") {
  console.log("prepare-lceda-helper: skipped on non-Windows host");
  process.exit(0);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outPath = join(root, "dist-native", "lceda-helper", "lceda-win32-helper.exe");

await compileHelperExe(outPath);
const info = await stat(outPath);
if (info.size <= 0) {
  throw new Error(`compiled helper is empty: ${outPath}`);
}

await new Promise((resolve, reject) => {
  const child = spawn(outPath, [], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  let stdout = "";
  let stderr = "";
  let done = false;

  const finish = (err) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    try { child.stdin?.end(); } catch {}
    try { child.kill(); } catch {}
    if (err) reject(err);
    else resolve();
  };

  const timer = setTimeout(() => {
    finish(new Error(`helper startup smoke test timed out (stderr=${stderr.trim()})`));
  }, 8_000);

  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
    if (stdout.includes('"ready":true')) finish();
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  child.on("error", (err) => finish(err));
  child.on("exit", (code) => {
    if (!done) finish(new Error(`helper exited early with code ${code}: ${stderr.trim()}`));
  });
});

console.log(`prepare-lceda-helper: staged ${outPath} (${info.size} bytes)`);
