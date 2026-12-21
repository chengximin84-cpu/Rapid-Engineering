// Verify all Windows release artifacts (including latest.yml & .blockmap for differential auto-update) and publish via gh CLI.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const version = String(pkg.version);
const tag = `v${version}`;
const releaseDir = join(root, "release");
const dryRun = process.argv.includes("--dry-run");
const notesArgIdx = process.argv.indexOf("--notes-file");
const notesFile = notesArgIdx >= 0 ? process.argv[notesArgIdx + 1] : null;

const requiredFiles = [
  join(releaseDir, "latest.yml"),
  join(releaseDir, `Rapid-Engineering-${version}-setup.exe`),
  join(releaseDir, `Rapid-Engineering-${version}-setup.exe.blockmap`),
  join(releaseDir, `Rapid-Engineering-${version}-x64.zip`),
];

for (const file of requiredFiles) {
  if (!existsSync(file)) {
    throw new Error(`Missing required release artifact: ${file}`);
  }
  const st = statSync(file);
  if (st.size <= 0) {
    throw new Error(`Empty release artifact: ${file}`);
  }
}

const latestYml = readFileSync(join(releaseDir, "latest.yml"), "utf8");
const verMatch = latestYml.match(/^version:\s*(.+)$/m);
if (!verMatch || verMatch[1].trim() !== version) {
  throw new Error(`release/latest.yml version (${verMatch?.[1]?.trim() ?? "missing"}) does not match package.json (${version})`);
}

const appUpdateYml = join(releaseDir, "win-unpacked", "resources", "app-update.yml");
if (!existsSync(appUpdateYml)) {
  throw new Error(`Missing packaged app-update.yml: ${appUpdateYml}`);
}

console.log(`publish-release: verified ${tag} artifacts:`);
for (const file of requiredFiles) {
  console.log(`  - ${file} (${statSync(file).size} bytes)`);
}

if (dryRun) {
  console.log("publish-release: --dry-run complete (skipped gh release create)");
  process.exit(0);
}

const args = [
  "release",
  "create",
  tag,
  "--repo",
  "chengximin84-cpu/Rapid-Engineering",
  "--target",
  "main",
  "--title",
  `极速工程 ${tag}`,
  ...(notesFile ? ["--notes-file", notesFile] : ["--generate-notes"]),
  ...requiredFiles,
];

execFileSync("gh", args, { stdio: "inherit" });
