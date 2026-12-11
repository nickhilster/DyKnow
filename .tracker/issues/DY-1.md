---
id: DY-1
title: "Adoption pipeline: npm/npx first, then agent-ecosystem distribution"
status: Todo
statusType: unstarted
priority: high
labels: [adoption, distribution, release]
assignee: null
createdBy: null
project: DyKnow
milestone: null
initiative: null
cycle: null
parent: null
createdAt: "2026-12-11T21:16:35.964Z"
updatedAt: "2026-12-11T21:16:35.964Z"
startedAt: null
completedAt: null
canceledAt: null
linearUrl: null
gitBranchName: null
---

## Description

## Why

DyKnow is moving to active production as a public repo. The product is not the bottleneck — adoption is. Today the only install path is clone + Node 22 + build from source, which is where most potential users stop. This ticket builds the distribution pipeline: npm/npx first, then the agent-ecosystem channels that comparable tools use to get discovered and installed in one command.

Reference checked 2026-12-11: [rohitg00/agentmemory](https://github.com/rohitg00/agentmemory). We are copying its *distribution*, not its product. Agentmemory remembers what agents did and said; DyKnow maintains what an organization officially knows — source is the authority, a human approves, git holds the page. Every channel below must preserve that governance: nothing auto-publishes knowledge, no channel bypasses review.

## Verified current state (2026-12-11)

- Public, MIT, `main` at `1f4b42c`. No tags, no GitHub releases, no homepage, no topics, 0 stars.
- CI is red on exactly one job: Ubuntu / Node 22 fails `npm audit --audit-level=high`; Windows, macOS and Ubuntu / Node 24 pass. Last fully green run was 2026-10-03. **No release or publish until main is green.**
- Nothing on npm. Checked 2026-12-11: `dyknow`, `@dyknow/cli`, `@dyknow/core`, `@dyknow/app`, `@dyknow/mcp-server`, `@dyknow/cloud-shared` all 404, and the `@dyknow` npm scope/org does not exist yet. A 404 is not a reservation — names are only secured by publishing or creating the org.
- Packaging trap: the workspace packages depend on each other with `file:../` paths (`cli` → `app` + `core`, `app` → `cloud-shared` + `core`, `mcp-server` → `app`). Publishing "the two packages" as-is will not install for anyone. Decide first: publish the full dependency set with real semver ranges, or bundle CLI + MCP into self-contained packages.
- Root still carries `dyknow-execution-report.html` and `dyknow-progress-status.html`; issue #6 (status HTML swept into `dyknow commit`) is still open. PR #1 (walkthrough app under `examples/demo-app`) is still open; the archived public demo repo also has a `phase3-demo-staged-changes` branch (drift scenario + recording notes) that is not in PR #1.
- README still leads with company knowledge and gives the not-for-deployment Cloud prototype equal billing with Local. No demo visual. Offline drafts are placeholder stubs and the README says so — keep that honesty in every channel.
- Name check needed: "DyKnow" collides with an existing classroom-management product in search results. Confirm npm scope, marketplace publisher names and search positioning before announcing.

## Channel map (what agentmemory actually has, and our call)

| Channel | Call | Why / DyKnow form |
| --- | --- | --- |
| npm + `npx` one-command install, separate MCP package | **Adopt, first** | `npx dyknow init` (or scoped equivalent) is the whole game. Everything else links back to it. |
| `connect <agent>` configurator that writes each agent's MCP config | **Adopt** | One command per host beats a docs table. Merge, never replace, existing config; print the block when a file cannot be safely rewritten. |
| Standard MCP block documented per client (Claude Code/Desktop, Codex, Cursor, Zed, Copilot, Gemini CLI, Cline, OpenCode, …) | **Adopt** | DyKnow already ships a 10-tool stdio MCP server; it is undiscoverable, not missing. |
| Agent skills (`npx skills add …`, SKILL.md format) | **Adopt** | A small skill set: check drift, draft updates, review proposals, knowledge discipline. Skills must teach the review gate, not route around it. |
| Plugin marketplaces / catalogs (Claude Code plugin, Codex plugin + OpenAI plugin directory, Cursor, Copilot, Hermes catalog, OpenClaw/ClawHub, Devin, OpenCode, Pi) | **Adapt, sequenced** | Start with the hosts we actually use and can test (Claude Code, Codex, Zed via IDE Protocol, Hermes). Each listing only after a tested install on that host; no logo-wall claims. |
| Lifecycle hooks | **Adapt** | Not session capture. DyKnow hooks run `dyknow diff` after edits or as a pre-commit / CI drift check and surface affected pages. Hooks propose; humans dispose. |
| Agent-readable install file (`INSTALL_FOR_AGENTS.md`) | **Adopt** | Cheap and exactly on-audience: hand an agent one instruction and it installs and verifies DyKnow. |
| `demo` command + demo visual in README | **Adopt** | A seeded repo where a code change makes a page stale, DyKnow proposes, human approves, one commit lands. Evaluate PR #1 and the staged drift branch as the fixture before building new. |
| GitHub releases, badges, topics, homepage | **Adopt** | 57 releases vs our 0 is the visible heartbeat. Release notes per version, CI/npm/license badges only once true. |
| Benchmarks / evals in README | **Adapt** | Not memory-recall scores. A reproducible drift-detection fixture: given these source changes, these pages are affected, these are not. Publish method and limitations with the numbers. |
| Docs site / website | **Adapt, later** | README + `docs/` first; a site only when install traffic justifies it. |
| Live viewer | **Adapt** | DyKnow already generates an HTML status snapshot; make it the demo surface instead of building a daemon. |
| Docker / Docker Sandboxes / Fly / Railway / Render / Coolify self-host | **Skip for Local** | DyKnow Local is repo-native with no server to host. Revisit only if Cloud becomes a real deployable. |
| REST API + Python examples | **Skip for now** | CLI + MCP are the surfaces; add programmatic access when a user asks. |
| 30+ README translations | **Skip for now** | Maintenance debt before product-market fit; revisit after adoption. |
| VS Code Marketplace extension | **Skip** | Deliberately deprecated 2026-12-08 in favour of the IDE Protocol (files/CLI/MCP/HTML). Distribution does not reopen that decision. |

Also evaluate, separately from the agentmemory map: official MCP registry and MCP directories, and a GitHub Action for drift checks in CI. Verify each registry's current submission rules at submission time.

## Sequence

### Phase 0 — release-ready main
- [ ] Green CI: clear the high-severity `npm audit` findings without weakening the gate.
- [ ] Close issue #6; sweep root HTML artifacts and committed state noise.
- [ ] README Local-first reframe: one-command install at the top (once true), Cloud clearly marked prototype, stub-draft honesty kept.
- [ ] Set repo homepage and topics.
- [ ] Decide PR #1 and the staged demo branch: merge, rebuild as the demo fixture, or close with reasons.

### Phase 1 — npm
- [ ] Maintainer creates/claims the npm account and `@dyknow` org (or picks the fallback scope); 2FA on.
- [ ] Packaging decision recorded: full package set with semver ranges vs bundled CLI/MCP. Remove `file:../` dependencies from anything published.
- [ ] Package metadata: description, keywords, repository, homepage, license, `files`, `bin`, engines; README per published package.
- [ ] Dry-run pack and install the tarballs in a clean temp repo on Linux, macOS and Windows; `dyknow --help`, `init`, `scan`, `diff` and the MCP server all work with no clone.
- [ ] Release automation in CI: tag → build → test → publish with provenance → GitHub release notes. No hand-publishing from a laptop.
- [ ] Cut v0.1.0. External publishing happens only on the maintainer's explicit go-ahead.

### Phase 2 — agent surfaces
- [ ] `dyknow connect <agent>` for the tested hosts, with merge-safe config writes and a printed fallback block.
- [ ] Per-client MCP setup docs, each verified on the real client.
- [ ] Skills package (`npx skills add …`) and `INSTALL_FOR_AGENTS.md`.
- [ ] Drift-check hook / CI action: fails or comments when sources changed and pages were not reviewed; never auto-commits knowledge.

### Phase 3 — marketplaces and proof
- [ ] Plugin/catalog submissions for tested hosts, one at a time, each with a tested install receipt.
- [ ] MCP registry/directory listings.
- [ ] Demo command, demo visual, reproducible drift-detection eval with method and limitations.
- [ ] Announcement only after a stranger can go from README to an approved DyKnow commit without help.

## Acceptance criteria

- A clean machine with only Node installed can run one `npx` command and reach a first `dyknow diff` in an existing repo, on Linux, macOS and Windows.
- Every published package installs from the registry with no `file:` dependencies and no clone.
- CI green on main; releases are cut by automation from tags, with notes.
- Each claimed integration has a dated, tested install receipt; untested hosts are labelled untested or omitted.
- No channel, hook, skill or plugin publishes or commits knowledge without human approval.
- README claims match shipped behaviour, including stub drafts and Cloud status.

## Dependencies / blockers

- npm account + `@dyknow` scope (maintainer-only; scope was unclaimed on 2026-12-11).
- Marketplace publisher accounts per host, as each phase arrives.
- Name-collision check before claiming names publicly.
- Green CI gates everything.
