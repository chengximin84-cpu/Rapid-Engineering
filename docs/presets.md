# Preset bots

A preset is a named starting point in the review that opens when you add a
ready-made bot from **Templates** (**New bot** itself makes a bot at once,
with no review). Choosing one under **Starting role** fills in the new bot's
name, title, description, standing instructions and look, and when you press
**Create bot** it also brings the preset's skills, playbooks and starter
notes. You can change every field before creating the bot.

Presets come from built-in role groups shipped with the app (`source: "builtin"`,
defined in `server/hardware-presets.ts`), from a shared file (a team file or a
preset file someone sent you), or from your organization's shelf. In that
review's **Starting role** list, organization presets come first under **From
{Organization}**, then built-in preset groups (such as **极速工程 · 硬件工程**),
then **Imported presets**, then the legacy built-in roles.

## Built-in hardware engineering presets (`极速工程 · 硬件工程`)

Out of the box, `GET /api/bot-presets` ships six Chinese hardware-engineering
presets (`source: "builtin"`, `packageId: "rapid-engineering-hardware"`,
`release: "1.0.0"`) aligned to the end-to-end deliverable: a JLCEDA Pro
(`.eprj3`) project ready to open, pass ERC/DRC, and order for PCB/SMT.

| ID | Key | Role | Upstream → Downstream Handoff |
| --- | --- | --- | --- |
| `builtin-hw-requirements` | `hw-requirements` | 需求澄清工程师 | 用户需求 → 冻结版《硬件需求规格书 PRD》与验收指标 → 器件选型工程师 |
| `builtin-hw-components` | `hw-components` | 器件选型工程师 | 冻结 PRD → 含 LCSC 编号与替代料的选型表/电源树/引脚分配 → 原理图设计工程师、BOM 与采购工程师 |
| `builtin-hw-schematic` | `hw-schematic` | 原理图设计工程师 | PRD + 选型表 → `.eprj3` 分页原理图 + ERC 零错误报告 + PCB 约束单 → PCB 布局布线工程师 |
| `builtin-hw-pcb` | `hw-pcb` | PCB 布局布线工程师 | ERC 零错误 `.eprj3` → 层叠/阻抗/电源完整性/嘉立创 DFM + DRC 零错误 `.eprj3` → BOM 与采购工程师、硬件验证与验收工程师 |
| `builtin-hw-bom` | `hw-bom` | BOM 与采购工程师 | DRC 零错误 `.eprj3` + 选型表 → 库存核对/基础库优化/分档成本与 BOM/CPL/Gerber 下单包 → 硬件验证与验收工程师与用户下单 |
| `builtin-hw-verification` | `hw-verification` | 硬件验证与验收工程师 | 全链路产物 → 下单前设计冻结复审 + 首板上电/功能/边界/量产风险验收手册 → 签收放行或按根因打回上游 |

Built-in presets are passed through the same `parsePackageDocument` allowlist as
every file preset (they can never set model, computer, folder, approval level,
or connected apps), carry a Chinese starter checklist in `MEMORY.md`, cannot be
deleted (`DELETE /api/bot-presets/:id` returns `409`), and never modify, rename,
or delete any existing user bots.

On a genuinely fresh installation (`store.needsSeed()` before startup seeding,
with no `hardware-starter-bots.json` ledger yet), the server automatically
upgrades the default Chief of Staff bot in place into **需求澄清工程师** and
creates the 5 downstream engineers in pipeline order (`2..6`), giving a new user
exactly **6 hardware engineering bots** out of the box with no duplicate
requirements bot, while still allowing custom bots or role restores from
**Starting role**. The one-time ledger `hardware-starter-bots.json` guarantees
that existing installations with user bots are left untouched and that any
seeded bot a user later renames or deletes is never overwritten or recreated on
restart. Upstream roles (`需求澄清工程师` and `器件选型工程师`) are seeded with `mcpServers: []` so they stay focused on fast requirement freezing and part selection without opening `.eprj3` or placing components, while the 4 downstream roles inherit `lceda-pro` MCP.

### 6-Step User Confirmation Stage-Gate (`server/hardware-stage-gate.ts`)

To keep hardware beginners in control of every design milestone, the built-in
hardware roster enforces a **6-step Stage-Gate** in both the role instructions
and the server's `coordinate_bots` handler (`server/hardware-stage-gate.ts`):

1. **Step 1 pause**: On the user's first message, `需求澄清工程师` outputs a 5-line confirmation card with safe defaults and pauses for user confirmation before dispatching `器件选型工程师`.
2. **One specialist per user-confirmed turn**: Each downstream engineer (`器件选型` → `原理图` → `PCB` → `BOM` → `验证与验收`) returns directly to `需求澄清工程师` and is refused if it tries to dispatch another hardware engineer directly. After a specialist completes, `需求澄清工程师` presents a 3-part stage summary (outputs, 2–3 check items, confirmation/revision prompt) and waits for the user before advancing.
3. **Full-auto escape hatch**: When the user explicitly asks for full-auto execution in their latest message (e.g. `全自动` / `一口气跑完` / `不用每步确认`), `需求澄清工程师` is permitted to chain across stages automatically. Non-hardware user bots are never affected by this gate.

## What a preset holds

A preset is an allowlist. It can carry only:

- a name and a short description;
- the new bot's name, title, description and standing instructions;
- its look: colour, mascot and picture;
- playbooks;
- skills, with companion files supported in file presets;
- starter notes (`MEMORY.md` and topic notes).

It has no field for a model, a folder, a computer, an approval level,
connected apps, MCP servers, a browser, peers or routines. Whatever you have
chosen for those in the review (or in your New bot defaults) stays as it is, so
a preset can never widen what a bot may do. Every stored preset is read
through the same package parser as every import, so a hand-edited preset
still says only what a file may.

## Where it came from decides the skills

- **From a file:** each skill is installed **switched off** with its `SKILL.md`
  and any companion files that pass the package's path, size and credential
  checks. Review the files before switching the skill on in the bot's Skills
  settings.
- **From your organization:** each skill's `SKILL.md` is added **switched on**,
  because your organization's Admin published it. Each also carries the install's
  skill stamp (contract §3.2: the install, the skill's name, the release, and
  the `SKILL.md` hashes as released and as written), marked `via: "preset"`,
  so a later automatic update can tell your own edits from the publisher's
  changes. The bot is still yours, not part of the package: it never keeps
  the package added, so a team you deleted can be added again.

The review says which applies before you create the bot. A preset's
skills and starter notes win over your New bot defaults' own skill or note of
the same name. The bot records where it came from (`installedPackage` with
`presetKey`).

A preset from an organization release that was withdrawn, or from a team you
deleted, is no longer offered, and a bot already made from a withdrawn one
has that release's skills switched off (once; switching them back on is
yours). Which presets are offered follows the organization library's own
state (`OrgLibrary.installStatuses()` in `server/org-library.ts`), not a
separate read of `state.json`, so the review and the shelf never disagree. With
no organization there are no installs and nothing is hidden. Adding the same organization package again, for example a
team you deleted, refreshes its presets in place rather than adding copies. Organization presets are
managed in Admin; an imported preset can be removed with **Remove from New
bot** under the Starting role list (no confirmation step).

## Sharing presets

Presets reach a desktop from an organization's library ([org-library.md](org-library.md)) or from an older preset
file, which `/api/teams/import` still reads: the preview shows the preset bots and any skills the file only offers, and
adding it puts the presets in the review's **Starting role** list and changes nothing else. A file with skills but no
bots or presets has nothing to add and is refused with a sentence. Adding the same file twice offers its presets once.
Bots and departments are shared as templates ([team-sharing.md](team-sharing.md)).

## Where presets are kept

`org-library/presets.json` in the data folder: one row per preset (where it
came from, which install it belongs to, the package name and version, and the
preset exactly as the file carried it), plus the skill and playbook
definitions those presets use, so a bot can be made from a preset after the
file or the organization's release is gone. What this installation last
shared as a preset file (its package id and version) is kept in
`published-library.json`, so the next share suggests the next version.

## HTTP

All admin scope.

- `GET /api/bot-presets` → `{presets: [{id, source: "builtin"|"file"|"org", key, name,
  description?, packageName, release, publisherName?, bot, skills: [{name,
  description}], skillsEnabled, playbooks, notes}]}`.
- `DELETE /api/bot-presets/:id` removes an imported preset; an organization or
  built-in preset answers `409`.
- `POST /api/bots` with `preset: "<id>"` adds the preset's playbooks, skills
  and starter notes to the new bot and stamps it. Name, look and instructions
  are the request's own fields, as for any bot.
- `POST /api/teams/export` with `includeDefaultsPreset: true` (and optionally
  `presetName`, `presetDescription`, `presetAvatar` as a data URL) adds the
  New bot defaults preset to a team file. With `kind: "library"` instead of
  `team`, it saves a preset file (`name`, `release`, `notes`, `includeMemory`,
  `dryRun` as for a team).
- `POST /api/teams/import` adds a preset file's presets and answers
  `{presets: [{id, key, name}], offeredSkills, bots: [], section: ""}`.
  `POST /api/org-library/add` answers with the same `presets` list, and the
  install's entry in `org-library/state.json` records them under `presets`
  (`{<key>: {presetId, r}}`, `r` the release-side hash of contract §1.6).

See [verification/presets.md](verification/presets.md) for how this is tested.
