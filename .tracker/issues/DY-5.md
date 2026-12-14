---
id: DY-5
title: Resolve dependency audit findings and restore green main CI
status: In Progress
statusType: started
priority: high
labels: [security, ci, release]
assignee: null
createdBy: null
project: DyKnow
milestone: null
initiative: null
cycle: null
parent: DY-1
createdAt: "2026-12-13T16:41:00.449Z"
updatedAt: "2026-12-14T15:25:20.171Z"
startedAt: "2026-12-13T22:25:58.264Z"
completedAt: null
canceledAt: null
linearUrl: null
gitBranchName: null
---

## Description

At the reviewed main SHA, local `npm audit` reported 6 vulnerabilities (3 moderate, 1 high, 2 critical); CI fails on Ubuntu/Node 22 at `npm audit --audit-level=high`. Do not weaken or bypass the audit gate.

### Scope
Update affected direct/transitive dependencies deliberately, review semver-major upgrade implications, and keep the supported Node/platform matrix intact.

### Acceptance criteria
- `npm audit --audit-level=high` passes on the lockfile.
- Lint, all tests, build, README quickstart smoke, and global/install smoke pass locally.
- GitHub CI passes on its required Linux/macOS/Windows and Node matrix.
- Dependency changes and any unavoidable residual moderate advisories are documented.
- Audit threshold or workflow is not weakened to obtain green status.

## Comments

### nikhil — 2026-12-13T22:25:58.309Z
Local evidence on 2026-12-13, branch fix/audit-vsce-advisories: retired the deprecated @vscode/vsce packaging path instead of using its vulnerable dependency chain or a prerelease. npm ci completed; local npm policy warned that postinstall scripts for @biomejs/biome and esbuild were not run. Subsequent npm audit --audit-level=high reported 0 vulnerabilities; npm run lint passed; npm test passed (30 files, 229 tests); npm run build, npm run smoke:quickstart, and npm run smoke:packed-install passed. CI now includes packaged-install smoke on Linux/macOS/Windows, but this branch is unpushed and remote CI is pending. No audit threshold or ignore rule was changed.

### Hermes Agent — 2026-12-13T22:27:13.055Z
Attribution correction: the preceding evidence comment was authored by Hermes Agent during the 2026-12-13 session. TrackerBuddy inherited the shell USER value nikhil for that earlier write; it should not be read as a statement authored by Nik.

### Hermes Agent — 2026-12-14T14:08:17.312Z
Addendum on 2026-12-14 after the Local-only package boundary update: npm run lint passed; npm test passed (30 files, 229 tests); npm run build, npm run smoke:quickstart, and npm run smoke:packed-install passed; npm audit --audit-level=high reported 0 vulnerabilities. The packed CLI excludes cloud-sync command/service markers while the source-only dev-bin retains the prototype command. Cross-platform CI remains pending on this unpushed branch; issue stays In Progress.

### Hermes Agent — 2026-12-14T15:25:20.171Z
CI status update on 2026-12-14: PR #13 head 291dc7eb1d610c81fcc1b96b27578cec90b38cde passed all five checks: Commit Lint, macOS Node 22, Ubuntu Node 22/24, and Windows Node 22. The initial macOS failure at head 56b7edf was fixed by canonicalizing the packed-smoke temp root. PR #13 remains open, so this is not yet on main and DY-5 stays In Progress; the audit threshold and ignore rules remain unchanged.
