---
id: DY-5
title: Resolve dependency audit findings and restore green main CI
status: Todo
statusType: unstarted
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
updatedAt: "2026-12-13T16:41:00.449Z"
startedAt: null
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
