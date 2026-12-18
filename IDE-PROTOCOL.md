# IDE Protocol — DyKnow + TrackerBuddy

**Status:** Approved 2026-12-08 — protocol stands as drafted (5 layers, D1–D11 / T1–T12, trackerbuddy-mcp spec, separate tools per record type). DyKnow Local v1 CLI/MCP contract implementation is now documented in §2–§3 and [docs/json-contracts.md](docs/json-contracts.md); remaining TrackerBuddy gaps are listed in §6.
**Reference host:** Zed (tested on Windows, `zen-nik`). Protocol is host-agnostic; Zed is a verification target only, never a dependency.
**Version:** 0.1.0-draft + corrections 2026-12-08
**Workspace root (settled):** `C:\dev\` (`C:\dev\DyKnow` @ `7421e4f`, `C:\dev\trackerbuddy` @ `efef393`) + `C:\dev\temp`, `C:\dev\npm-cache`. No `icacls` on `C:\Users\nick_\dev` or `AppData\Local\Temp`.

> **Principle:** Files are the protocol. CLI emits versioned JSON. MCP wraps that CLI for agents. HTML gives the visual surface. Editors connect via file watching, shell tasks, and links only. If a feature needs an editor-specific API, it does not go in.

---

## 1. Files are the protocol

Both tools are file-system native. Any editor that can read, watch, and open files can integrate without an extension.

### DyKnow — authoritative artifacts

| Path | Shape | Who writes | Notes |
|---|---|---|---|
| `dyknow.config.json` | JSON, validated by `dyknow.config.schema.json` | `dyknow init` | Repo-root config. Lists `allowedSources`, `ignoredSources`, `pages[]` with `outputPath` and `sources` globs. `llmProvider` selects draft mode. |
| `dyknow.config.schema.json` | JSON Schema draft 2020-12 | `dyknow init` | Checked in so editors can validate the config on open. |
| `docs/dyknow/.state/repo-map.json` | JSON snapshot | `dyknow scan` | Scanned repo map: `files[]`, `warnings[]` (secret, dependency-policy, parse-error). No file contents — only headings, manifests, routes. |
| `docs/dyknow/.state/repo-diff.json` | JSON diff | `dyknow diff` | Compares current scan to `repo-map.json` snapshot. `summary {addedFiles, changedFiles, removedFiles}`, `affectedPages[]`. |
| `docs/dyknow/.state/update-proposals.json` | JSON batch | `dyknow update` / `dyknow review` | `drafts[]` with `proposal {pageId, summary, proposedText, reviewState (Drafted/Needs review/Approved/Rejected/Edited/Published/Archived/Escalated), risk, confidence, draftKind (generated|stub), sources}`. One file, many pages. |
| `docs/dyknow/.state/audit-log.jsonl` | JSONL, append-only | `dyknow review` / `commit` / `pr` | One JSON object per line, validated against shared audit-entry schema. Contains `action` (`review:*`, `publish:*`), `actor`, `howDetermined`, `timestamp`, `pageId`, `commitHash`/`prUrl` when applicable. |
| `.git/dyknow/runtime-audit-log.jsonl` | JSONL, git-local, not committed | `dyknow pr` (pr-opened) | Resolved via `git rev-parse --git-path dyknow/runtime-audit-log.jsonl` (typically `.git/dyknow/runtime-audit-log.jsonl`); merged read-only by `dyknow log` under source `runtime`. Prevents losing publish evidence when the commit branch is not yet on `origin/main`. Single path stated here; constant is `dyknow/runtime-audit-log.jsonl` relative to the git dir. |
| `dyknow-progress-status.html` | Self-contained HTML | `dyknow status` | **Default output is repo root `dyknow-progress-status.html`** (`DEFAULT_STATUS_OUTPUT_PATH`). Custom path via `--output`. See Gap #6. |
| `docs/dyknow/*.md` | Markdown pages | `dyknow commit` / `pr` | Generated knowledge pages (`product-overview`, `feature-map`, etc. or `docs/dyknow/<page-id>.md` when init redirects to avoid overwriting an existing file). |

**Watch rules:** Watch `dyknow.config.json`, `docs/dyknow/.state/*.json`, and `docs/dyknow/.state/*.jsonl` for live updates. Status HTML is a derived view — watching it is optional but previewing it is the primary visual surface. No editor extension writes these files; the CLI and MCP do.

### TrackerBuddy — authoritative artifacts

| Path | Shape | Who writes | Notes |
|---|---|---|---|
| `.tracker/trackerbuddy.config.json` | JSON, validated by `trackerbuddy.config.schema.json` | `trackerbuddy init` | `productName`, `idPrefix` (e.g. `DY`, `TR`), `theme {background, panel, accent, font, logoPath, wordmark}`, `schemaVersion: 1`. |
| `.tracker/trackerbuddy.config.schema.json` | JSON Schema | `trackerbuddy init` | Copied from `packages/core/schema/config.schema.json`. |
| `.tracker/state.json` | JSON | every write command | Contract shape `{nextId: number, schemaVersion: number}` (`tracker-contract.json: state`). Allocation is atomic; `malformed state fails closed` (no ID reset). `schemaVersion` newer than install refuses to run. Note: TrackerBuddy's own dogfood `.tracker/state.json` today is `{"nextId":6}` with no `schemaVersion` — polish ticket to align (DyKnow's dogfood already carries `schemaVersion:1`). |
| `.tracker/issues/*.md` | Markdown + frontmatter | `trackerbuddy new/update/close/cancel/label/comment` | One file per issue (`<PREFIX>-<id>.md`). Frontmatter holds `id, title, status, priority, labels, assignee, cycle, milestone, initiative`. Body holds `Description` and `Comments`. |
| `.tracker/milestones/*.md`, `.tracker/cycles/*.md`, `.tracker/initiatives/*.md`, `.tracker/references/*.md` | Markdown | respective `milestone/cycle/initiative/reference new` | Same file-per-record pattern with `slug`/`_slug`, `name`, `status`, dates. |
| `.tracker/events/*.md` | Markdown | `close`, `cancel`, `comment`, `initiative`, etc. | Durable notification events: `completion` emitted once per completion transition, plus `assignment`, `comment`, `mention`. Survives `git log`. |
| `.tracker/board.html` | Self-contained HTML | every write command (regenerated) | Themed, Linear-style Board/List/Roadmap/Cycles view. Reads `.tracker/` JSON/Markdown at load. Zero server. |
| `.tracker/scan/proposal.json` + `review.md` + `evidence.json` | JSON + Markdown | `trackerbuddy scan` / `scan --apply` | Evidence is gathered excluding `node_modules` and sensitive files, includes `docs/markers`. `scan` refuses a second run without `--refresh`; `scan --apply` creates only `approved: true` entries; `HEAD` moved refuses unless `--force`. |
| `tracker-contract.json` (repo root) / `trackerbuddy.config.json` | JSON contract v1.0.0 | source of truth, not runtime | Declares `contractVersion: "1.0.0"` and shapes for `state`, `issueListItem`, `boardData`, `scanProposal`, `statusReport`, `portfolioDiscovery`, `notificationEvent`. Consumers should compile this with Ajv. |

**Watch rules:** Watch `.tracker/state.json`, `.tracker/issues/*.md`, `.tracker/**/ *.md`, and `.tracker/board.html` (regenerated on every write, so watching the directory catches updates). `tracker-contract.json` is rarely written — watch for version bumps only.

### Shared guarantees

- Plain UTF-8 text, LF-normalized (`.gitattributes` in DyKnow). No binary blobs.
- Writes are atomic where it matters: TrackerBuddy uses temp-file + rename for Markdown records and `state.json`; DyKnow uses `mkdir -p` + `writeFile` of JSON snapshots.
- No polling required: editors can use native file watchers (`workspace.createFileSystemWatcher` in VS Code, `task watch` in Zed) on the directories above.
- Immutable inputs: `docs/sources/*` (DyKnow) is never overwritten by automation.

---

## 2. CLI = versioned JSON contracts

### Contract model

Every machine-readable output must declare:

```json
{
  "contract": "trackerbuddy.adopt",
  "reportVersion": 1,
  "observedAt": "2026-12-08T21:00:00.000Z",
  "repository": { "path": "/abs/path", "name": "my-repo", "idPrefix": "TR" },
  "ok": true,
  "...commandSpecificFields": {}
}
```

- `contract` is `"<product>.<command>"` (e.g. `trackerbuddy.adopt`, `trackerbuddy.status`, `dyknow.scan`). Product prefix prevents collisions when an agent talks to both CLIs.
- `reportVersion` is an integer starting at 1. Increment on any consumer-visible shape change. Keep old major versions working for one minor or behind a `--json-version` flag.
- `observedAt` is ISO-8601. `repository.path` is absolute.
- On `ok: false`, `errors[]` is non-empty, `warnings[]` may be present, and exit code is `1`. Never emit valid JSON on stdout and a non-JSON error on stderr for the same `--json` invocation — either the JSON carries the error, or the process writes nothing and exits non-zero for parse failures.

TrackerBuddy's `adopt --json` is the reference implementation: it prints `{"contract":"trackerbuddy.adopt","reportVersion":1, "observedAt", "repository", "state": "ready|blocked|adopted|applied|failed", "ok", "checks[]", "warnings[]", "errors[]", "overrides", "changed", "doctor"}`. Every other command must follow this shape.

### Implemented DyKnow Local CLI contracts

The Local CLI supports `--json` with `reportVersion: 1` for `init`, `scan`, `diff`, `update`, both `review` modes, `log`, `status`, `commit`, `pr`, and `monitor`. Payload fields and default artifact paths are catalogued in [DyKnow JSON Contracts](docs/json-contracts.md).

| Command mode | Contract | Key command-specific fields |
|---|---|---|
| `dyknow init` | `dyknow.init` | `created[]`, mode, project name, stack profile, redirected paths, source allowlist and excluded common roots |
| `dyknow scan` | `dyknow.scan` | files scanned, config/output paths, matched `failOn[]` codes, warnings |
| `dyknow diff` | `dyknow.diff` | base/output paths, add/change/remove summary, affected page IDs |
| `dyknow update` | `dyknow.update` | output path, provider, proposal summary and states |
| `dyknow review` (no decision) | `dyknow.list_proposals` | input path, matching/total counts, proposal summaries |
| `dyknow review` (decision) | `dyknow.review` | output path, decision, target(s), updated/total counts |
| `dyknow log` | `dyknow.log` | merged entries, source/action filters and counts |
| `dyknow status` | `dyknow.status` | HTML path, repo state, proposal/audit summaries, output registration |
| `dyknow monitor` | `dyknow.monitor` | action plus status, health, alert, or configuration data |
| `dyknow commit` | `dyknow.commit` | commit hash, output paths, proposal counts, effect states |
| `dyknow pr` | `dyknow.pr` | branch/base, commit, PR URL, output paths, audit/effect states |

`cloud-sync` and `demo-smoke` are intentionally excluded from Local v1 JSON contracts. JSON mode refuses interactive/editor review flows before starting them. A scan failure caused by `--fail-on` still returns the versioned report with warnings and matched codes. Commit and PR errors preserve partial-effect states rather than implying rollback.

### Audit result — TrackerBuddy CLI

Entry point `packages/cli/bin.js` + `packages/cli/lib/commands/*.js`. Help snapshot:

| Command | Has `--json`? | Versioned? | Gap |
|---|---|---|---|
| `trackerbuddy init` | **No** | — | **Gap T1:** No `--json`. Proposal: `trackerbuddy.init / 1` with `created: [".tracker/state.json",".tracker/trackerbuddy.config.json", ".tracker/board.html", ".tracker/*/.gitkeep"]`, `idPrefix`, `theme`. Idempotent reruns must emit `ok:true` with `changed:[]` and `warnings[]`. |
| `trackerbuddy adopt [--apply] [--json] [--source <spec>] [--npm-allow-git all|root]` | **Yes** | **Yes — `trackerbuddy.adopt / reportVersion 1`** | Reference implementation. Keep. Add `--json-version 1` for forward-compat. |
| `trackerbuddy new "<title>" [--json] [--priority --label --assignee --cycle --milestone --initiative]` | **Yes** | No — raw issue object | **Gap T2:** Emits `printJson(issue)` with no `contract`/`reportVersion`. Proposal: wrap in `{"contract":"trackerbuddy.new","reportVersion":1,"ok":true,"issue": {...}}`. |
| `trackerbuddy list [--json] [--status --label --priority --assignee --cycle --milestone --initiative]` | **Yes** | No | **Gap T3:** → `trackerbuddy.list / 1` with `issues: Issue[]`. Filter args should appear in `filters` for reproducibility. |
| `trackerbuddy show <ID> [--json]` | **Yes** | No | **Gap T4:** → `trackerbuddy.show / 1` with `issue`. |
| `trackerbuddy update <ID> [--json] [fields]` | **Yes** | No | **Gap T5:** → `trackerbuddy.update / 1` with `issue`, `changedFields[]`. |
| `trackerbuddy comment <ID> "<text>" [--json]` | **Yes** | No | **Gap T6:** → `trackerbuddy.comment / 1` with `issue`. |
| `trackerbuddy close <ID> [--json]` | **Yes** | No | **Gap T7:** → `trackerbuddy.close / 1` with `issue`, `event`. Same for `cancel`. |
| `trackerbuddy cancel <ID> [--json]` | **Yes** | No | Same as close. |
| `trackerbuddy label list [--json]` | **Yes** | No | **Gap T8:** → `trackerbuddy.label_list / 1` with `labels: [{label, count}]`. |
| `trackerbuddy milestone new/list [--json]` | **Yes (list)** / `new` No | No | **Gap T9:** `milestone new` should gain `--json` → `trackerbuddy.milestone_new / 1`. List already supports `--json` but needs wrapper. Same for `cycle new/list/close`, `initiative new/list`, `reference new/list`. |
| `trackerbuddy cycle ...` | **Partial** (list has, new/close don't) | No | See T9. |
| `trackerbuddy initiative ...` | **Partial** | No | See T9. |
| `trackerbuddy reference new/list [--json]` | **Yes (list), new has --json** | No | Keep both, wrap. |
| `trackerbuddy scan` / `scan --refresh` / `scan --apply [--force]` | **No** | — | **Gap T10:** No `--json`. Proposal: `trackerbuddy.scan / 1` with `{evidencePath, proposalPath, reviewPath, proposal {candidates[]}, ok, warnings[]}`. `--apply` variant emits `trackerbuddy.scan_apply / 1` with `createdIssues: string[]`, `skippedDuplicateTitles: string[]`. |
| `trackerbuddy doctor [--json]` | **Yes** | No | **Gap T11:** Already supports `--json` via `printJson(report)` but unwrapped. Proposal: `trackerbuddy.doctor / 1` with `contract`, `reportVersion`, `ok`, `summary`, `checks: StatusCheck[]`, `errors[]`, `warnings[]` aligning with `tracker-contract.json: statusReport`. |
| `trackerbuddy board [--open]` | **No** | — | **Gap T12:** Opens file via `open`. No `--json`. Proposal: `--json` → `trackerbuddy.board / 1` with `boardPath`, `boardData` (the same shape embedded in `board.html`'s `<script id="board-data">`). |
| `trackerbuddy status [--json]` | **Yes** | **Yes — `trackerbuddy.status / reportVersion 1` via `tracker-contract.json`** | Reference implementation for status. Keep. Ensure `--json` never opens a browser. |

**Result:** 12 of 18 command surfaces support `--json`, but only **2** (`adopt` and `status`) are contract-versioned. The remaining 10 need the wrapper without changing their core payload.

### Required fixes (CLI layer)

1. Add `contract` + `reportVersion` wrapper to every existing TrackerBuddy `--json` output (T2–T9, T11) — wrapping is additive, old parsers that expect a raw object should keep working for one major via a deprecation header or keep raw under `data`.
2. Add `--json` to the four commands missing it (T1, T10, T12, plus `milestone/cycle/initiative new` variants).
3. DyKnow Local v1 CLI contracts are implemented for the commands listed above. `cloud-sync` and `demo-smoke` remain excluded; see [DyKnow JSON Contracts](docs/json-contracts.md) for the current payload matrix.

---

## 3. MCP = the agent surface

### DyKnow — shipped surface (reference)

Stdio server `dyknow-mcp` (`packages/mcp-server/src/server.ts`). Protocol `2024-11-05`, `serverInfo: {name:"dyknow-mcp", version:"0.1.0"}`. Transport accepts **newline-delimited JSON** (MCP default) and still parses `Content-Length` framing (LSP compat, detected by `^[A-Za-z][A-Za-z0-9-]*:` header line).

**Tool list (10):**

| Tool | Input defaults | Contract and structured payload highlights |
|---|---|---|
| `dyknow_scan` | `configPath=dyknow.config.json`, `outputPath=docs/dyknow/.state/repo-map.json`, `failOn=[]` | `dyknow.scan`: output/config paths, scanned count, matched `failOn[]`; warnings are preserved on fail-on errors. |
| `dyknow_diff` | `configPath`, `snapshotPath=docs/dyknow/.state/repo-map.json`, `outputPath=docs/dyknow/.state/repo-diff.json` | `dyknow.diff`: base/output paths, summary, affected page IDs. |
| `dyknow_update` | `configPath`, `diffPath=docs/dyknow/.state/repo-diff.json`, `outputPath=docs/dyknow/.state/update-proposals.json` | `dyknow.update`: output path, provider, summary, proposal states. |
| `dyknow_list_proposals` | `inputPath=docs/dyknow/.state/update-proposals.json`, `states=[]` | `dyknow.list_proposals`: input path, total/matching counts, proposal summaries. |
| `dyknow_get_proposal` | `inputPath=docs/dyknow/.state/update-proposals.json`, required `pageId` | `dyknow.get_proposal`: input path, affected page, full proposal. |
| `dyknow_review_proposal` | input/output paths default to update-proposals path; required `pageId` and `decision`; `proposedText` required for `Edited` | `dyknow.review`: output path, decision, counts, summary, target page. |
| `dyknow_log` | `inputPath=docs/dyknow/.state/audit-log.jsonl`, `limit=10`, `source=all`, `action=all` | `dyknow.log`: merged committed/runtime entries, counts and filters. |
| `dyknow_status` | `outputPath=dyknow-progress-status.html` | `dyknow.status`: output path, repo state, proposal/audit summaries, registration state. |
| `dyknow_commit` | `inputPath=docs/dyknow/.state/update-proposals.json`, default message, `allowHighRisk=false` | `dyknow.commit`: commit hash, output paths, proposal counts and structured effects. |
| `dyknow_open_pr` | input path default, `base=main`, optional branch, default message/title, `allowHighRisk=false` | `dyknow.pr`: base/branch, commit, PR URL, output paths, audit/effect states. |

All tools echo the same file artifacts the CLI does; editors never parse MCP stdout for state — they watch the files.

**Response shape:** Each successful `tools/call` returns human-readable `content` plus `structuredContent` containing the same versioned envelope and payload as the equivalent CLI JSON command. Tool-level failures return `isError: true` and a versioned failure report; mutation failures preserve partial effects. Malformed JSON-RPC requests remain protocol errors. The complete payload, path, and effect definitions are in [DyKnow JSON Contracts](docs/json-contracts.md). `init` and `monitor` have CLI contracts but no MCP tools.

### TrackerBuddy — proposed surface

TrackerBuddy has **no MCP server today**. Proposal: create `trackerbuddy-mcp` (`packages/mcp-server` or `packages/cli/mcp`) mirroring DyKnow's discipline so Zed, Claude, Codex, and Copilot Codex consume both tools identically.

**Naming discipline:** Prefix `trackerbuddy_` to avoid collisions with `dyknow_` in a client that loads both servers. Keep snake_case like DyKnow (`dyknow_scan` → `trackerbuddy_scan`). Alternatives `tb_*` or `trackerBuddy*` are rejected — they diverge from the established prefix.

**Proposed tools (11, parity with DyKnow + one extra for board):**

| Tool | DyKnow analogue | Input | Wraps |
|---|---|---|---|
| `trackerbuddy_init` | (no DyKnow analogue, but needed) | `cwd?` | `trackerbuddy init` — idempotent. Returns `created[]`, `idPrefix`, `theme`. |
| `trackerbuddy_adopt` | — | `source?`, `apply=false`, `npmAllowGit?` | `adopt` with `contract: trackerbuddy.adopt`, `reportVersion:1`. Report `checks`, `warnings`, `overrides`, `doctor`. |
| `trackerbuddy_new_issue` | `dyknow_update` (create) | `title!`, `priority?`, `labels?`, `assignee?`, `milestone?`, `cycle?`, `initiative?`, `body?` | `trackerbuddy new --json`. Returns `contract: trackerbuddy.new` payload. |
| `trackerbuddy_list_issues` | `dyknow_list_proposals` | `states?`, `filters {status, label, priority, assignee, cycle, milestone, initiative}` | `trackerbuddy list --json`. |
| `trackerbuddy_get_issue` | `dyknow_get_proposal` | `id!` | `trackerbuddy show --json`. |
| `trackerbuddy_update_issue` | `dyknow_review_proposal` (mutate) | `id!`, `fields {title, status, priority, labels, assignee, ...}` | `trackerbuddy update --json`. |
| `trackerbuddy_close_issue` | `dyknow_commit` (publish) | `id!` | `trackerbuddy close --json`. Also expose `cancel` as `decision: "Canceled"` on `update_issue` to keep surface small. |
| `trackerbuddy_scan` | `dyknow_scan` + `dyknow_diff` | `refresh=false`, `apply=false`, `force=false` | `trackerbuddy scan [--refresh] [--apply [--force]]`. Returns evidence/proposal/review paths and candidate list. |
| `trackerbuddy_doctor` | `dyknow_log` (health) | — | `trackerbuddy doctor --json`. Returns `contract: trackerbuddy.doctor`, `checks[]`, `errors[]`, `warnings[]`. |
| `trackerbuddy_status` | `dyknow_status` | — | `trackerbuddy status --json` with `contract: trackerbuddy.status`, `reportVersion:1` per `tracker-contract.json`. |
| `trackerbuddy_board` | `dyknow_status` (HTML) | — | Returns `boardPath` and `boardData` (the JSON embedded in `board.html`). Never opens a browser when called via MCP. |

**Common transport:**

- Stdio, `initialize` → `tools/list` → `tools/call`, `notifications/initialized` ignored (DyKnow already does this).
- Accept both framings (newline + Content-Length) so older clients keep working.
- Every `tools/call` result must echo `contract` + `reportVersion` inside `structuredContent` matching the CLI `--json` wrapper, so an agent that understands CLI JSON already understands MCP JSON.
- No file writes outside the workspace root. `cwd` comes from the MCP client's `cwd` field (`DyknowMcpContext`); TrackerBuddy's `trackerbuddy-mcp` must use the same.

**Open question for review:** Whether to expose `milestone/cycle/initiative/reference` as separate tools or fold them into `trackerbuddy_manage_record {kind, action, ...}`. Preference is separate tools (explicit schemas) unless Nik prefers a single generic to reduce tool-count.

---

## 4. HTML = the visual surface

Both tools expose a **self-contained file any IDE can preview**. No editor API is called to render them.

### DyKnow: `dyknow-progress-status.html`

- **Default path:** `dyknow-progress-status.html` in repo root (`packages/app/src/status-service.ts: DEFAULT_STATUS_OUTPUT_PATH`). Override via `dyknow status --output <path>`.
- **Contents:** Repo metadata (branch, HEAD, dirty), diff summary, proposal table (with `draftKind` stub badge and confidence), audit recent entries. Built via `renderStatusHtml` from live `repoDiff`, `updateProposals`, `auditLog` + `git metadata`.
- **Status and commit safety:** `dyknow status` records an in-repository report's path and content hash in Git-local metadata. `dyknow commit` excludes only a matching registered report unless that exact path is also a configured page output with an approved proposal. Rerun status to register older reports; edited or unregistered reports and other unapproved worktree changes block commit. Explicit external CLI `--output` is opt-in, while MCP remains workspace-confined. GitHub issue #6 is still open; no remote issue update or closure was performed here.

### TrackerBuddy: `.tracker/board.html`

- **Path:** `.tracker/board.html` (regenerated on every write command; checked in via `.gitkeep` scaffolding).
- **Contents:** Single self-contained HTML + inline CSS/JS (no external CDN). Tabs: Board (grouped by status), List (filterable), Roadmap (milestones/initiatives), Cycles, References. Data is embedded as `<script id="board-data" type="application/json">` so `board --json` can return the same object without re-reading Markdown.
- **Issue #1 (TrackerBuddy) — fixed in PR #20:** `board.html` injection via unescaped labels and `linearUrl`/`link` hrefs is fixed on branch `prep/public-readiness` @ `fff6189` (73/73 tests, 2026-10-27). **Do not implement a new sanitizer.** Verify PR #20 against current `master` @ `efef393` and confirm its regression tests (see Gap H-Tracker-#1 below); merge waits for Nik's word.

### Contract for previews

- Editors preview via built-in HTML preview (Zed: `zed preview`, VS Code: `Simple Browser`, any host: open file). No extension API.
- Both files are **read-only views** of the file artifacts above — they must not be the source of truth. Agents must read the underlying JSON/Markdown for decisions, using HTML only for human verification.
- Theme is derived from `trackerbuddy.config.json: theme` (TrackerBuddy) or from `dyknow.config.json` is not themed (DyKnow status uses a fixed palette — note if a theme is desired).

---

## 5. Editor hookup rules

If a proposed feature needs an editor-specific API, it does not go in.

### What is allowed

| Mechanism | How |
|---|---|
| **File watching** | Native watcher on the file paths in §1: `dyknow.config.json`, `docs/dyknow/.state/*.json`, `docs/dyknow/.state/*.jsonl`, `.tracker/state.json`, `.tracker/issues/*.md`, `.tracker/board.html`. In Zed, use `task.json` with `watch` or `fs.watch`; in VS Code `workspace.createFileSystemWatcher`; in Claude Code `Read + Bash ls`. No custom protocol. |
| **Shell tasks** | Run the CLIs as tasks/commands: `dyknow scan`, `dyknow diff`, `dyknow update`, `trackerbuddy list`, `trackerbuddy doctor`, `trackerbuddy board`. Mark tasks as `shell` with `cwd` = workspace root. Map to editor commands/palette entries, not to extension TS. |
| **Links** | Markdown/HTML links between board rows, issue files, and scan proposal paths. Zed's `terminal` and `editor` already handle `file://` and relative links. |
| **HTML preview** | `dyknow-progress-status.html` and `.tracker/board.html` are plain files — preview via editor's built-in preview, no webview API. |
| **MCP** | Both `dyknow-mcp` and proposed `trackerbuddy-mcp` are stdio servers; Zed's `mcp.json` / Claude's `claude mcp add` / Codex's `mcp_servers` all support `command: node, args: [path/to/dist/bin.js], cwd: workspaceRoot`. No Node `vscode` import needed. |

### What is not allowed

- No `vscode.*` API surface in the protocol. The existing `packages/vscode-extension` (tree views `dyknow.map`, `dyknow.changedKnowledge`, etc., 18 commands) is **deprecated by this protocol** and will be marked as such after Nik approves. New features target the file/CLI/MCP/HTML layers.
- No editor-owned state directory (e.g. `.vscode/settings.json` as primary config). Config lives in `dyknow.config.json` / `trackerbuddy.config.json`, not in editor settings. Editor settings may *mirror* a default (`dyknow.allowHighRisk` already in `package.json: contributes.configuration` but marked deprecated — it reads `llmProvider` from the file).
- No background daemon or port. `cloud-api` prototype's `http://127.0.0.1:4180` stays prototype-only, not part of the local protocol.
- No polling. Watchers push; if unavailable, the user reruns the CLI.

### Zed reference verification (to run after protocol approval)

1. Open DyKnow repo in Zed. Add tasks:
   ```json
   {"label":"dyknow: scan","command":"node packages/cli/dist/bin.js scan","cwd":"${workspaceFolder}"},
   {"label":"dyknow: status","command":"node packages/cli/dist/bin.js status","cwd":"${workspaceFolder}"},
   {"label":"trackerbuddy: doctor","command":"node packages/cli/bin.js doctor","cwd":"${workspaceFolder}"}
   ```
2. Watch `docs/dyknow/.state/*` and `.tracker/*` via Zed's file tree — changes appear within 1s without restart.
3. Preview `dyknow-progress-status.html` and `.tracker/board.html` via Zed's HTML preview — both render without an extension.
4. Add `dyknow-mcp` and `trackerbuddy-mcp` to `~/.config/zed/settings.json: lsp` → `mcpServers` and confirm `tools/list` returns the 10 + 11 tools in Zed's MCP inspector.

---

## 6. Gap list and resolution status

| ID | Surface | Gap | Severity | Proposal |
|---|---|---|---|---|
| **D1–D11** | DyKnow CLI | Local v1 JSON contracts implemented for supported CLI commands | Resolved | See [DyKnow JSON Contracts](docs/json-contracts.md). `cloud-sync` and `demo-smoke` remain excluded. |
| **D-HighRisk** | DyKnow core | Machine-readable high-risk refusal reason/effect state | Resolved | Failures use `high_risk_requires_override`; commit/PR reports preserve local and remote effect states. |
| **T2–T11** | TrackerBuddy CLI | `--json` exists but unwrapped (no `contract`/`reportVersion`) | **High** | Wrap every existing `--json` output in `{"contract","reportVersion", "ok", "data": <existingPayload> }`. See §2 table. |
| **T1, T10, T12** | TrackerBuddy CLI | `init`, `scan`, `board` lack `--json` | High | Add per §2. |
| **T-MCP** | TrackerBuddy MCP | No MCP server | **High** | Build `trackerbuddy-mcp` per §3. Reuse DyKnow's `server.ts` framing helpers (newline + Content-Length), tool wiring, and error codes. |
| **D-MCP-version** | DyKnow MCP | `structuredContent` contract parity | Resolved | MCP success and tool-error results use the shared report envelope; scan `failOn` errors retain warnings and payload details. |
| **H-DyKnow-#6** | DyKnow HTML | Historical issue: generated status reports could enter approved-updates commits | **Resolved in code; GitHub issue open** | Only a matching Git-local path/content-hash registration is excluded; the exact path is staged if it is also an approved configured output. Older reports must be regenerated; edited/unregistered reports block. Explicit external CLI output is opt-in; MCP remains workspace-confined. Update GitHub issue #6 only through an authorized follow-up. |
| **H-Tracker-#1 (PR #20)** | TrackerBuddy HTML | `board.html` injection — **fixed in PR #20** `prep/public-readiness` @ `fff6189` (73/73 tests, 2026-10-27), based on `master` @ `efef393` | **High (security) — verify only** | Verify PR #20 against current `master` (`efef393`), confirm its regression tests cover labels/hrefs, and prepare for merge. No new sanitizer code. Merge waits for Nik. |
| **PM-Placement** | Both repos | Workspace root settled as `C:\dev\` (`C:\dev\DyKnow` @ `7421e4f`, `C:\dev\trackerbuddy` @ `efef393`) + `C:\dev\temp`, `C:\dev\npm-cache`. `C:\Users\nick_\dev\` `RX` on sandbox is accepted constraint, not a fix. | Info | No action. Keep clones at `C:\dev\`. Brief's `C:\Users\nick_\dev\` not used. |
| **PM-Schannel** | Both repos | `git` via `https` through `127.0.0.1` proxy fails with `schannel: AcquireCredentialsHandle` unless `http.sslBackend=openssl` | Info | Documented workaround: `git -c http.sslBackend=openssl` (repo-local `.gitconfig` acceptable). |
| **PM-Tests** | Both repos | `npm ci`/`npm test` via `C:\Users\nick_\AppData\Local\Temp` + `npm-cache` hit EPERM in sandbox | Info | Accepted arrangement: `TMP=TEMP=C:\dev\temp` + `--cache C:\dev\npm-cache`. No Temp ACL loosening. Baselines in §6 steps must be reported with those flags. |

**Not in scope for the protocol:** demo-app under `examples/` (brief item #1, not GitHub issue #1 — DyKnow's only open GitHub issue is #6; #1/#2 in the brief were PR references), `docs/sources/*` mutation rules, or any new auth system for the Cloud prototype (README's hard-coded demo password inventory is deferred to the polish slice after approval).

---

*Approved 2026-12-08. The original D1–D11 and D-MCP-version gaps are resolved for DyKnow Local v1 and documented in `docs/json-contracts.md`. TrackerBuddy gaps remain in §6. The DyKnow #6 implementation is present, while GitHub issue #6 remains open pending an authorized update.*

