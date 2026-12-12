---
id: DY-2
title: "Phase 1.5 salvage: read-only monitoring and drift check"
status: Done
statusType: completed
priority: high
labels: [monitoring, salvage]
assignee: null
createdBy: null
project: DyKnow
milestone: null
initiative: null
cycle: null
parent: null
createdAt: "2026-12-12T14:17:01.673Z"
updatedAt: "2026-12-12T14:17:02.045Z"
startedAt: null
completedAt: "2026-12-12T14:17:02.045Z"
canceledAt: null
linearUrl: null
gitBranchName: null
---

## Description

## Why

Recover previously unmerged July 2026 Phase 1.5 monitoring work onto current public main, selectively rather than as a wholesale cherry-pick.

## Ported

- Core monitor: audit-log reading, last-run timestamp, staleness, page metrics, real unreviewed-proposal count from the update-proposal artifact, health report.
- CLI: `dyknow monitor status|health|alert|config`, with one webhook implementation.
- Corrected `monitoring` config schema and JSON schema (`stalenessThresholdHours`, not the old misspelling).
- Core and CLI monitor tests, setup-guide documentation.
- Read-only drift-check workflow: surfaces and fails on stale or unreviewed knowledge; never commits knowledge.

## Deliberately excluded

- Auto-approval / publish-policy. Monitoring can never approve or publish; source is the authority, hooks propose, a human approves, git holds the official page.
- Placeholder multi-channel alerting that logged fake success, mock syslog, duplicate webhook code.
- Line-ending churn and accidental editor files.
- Workflow defects fixed: no `continue-on-error`, current Node 22, no multiline `GITHUB_OUTPUT`.

## Verification

- Full tests: 222 passed. Lint, typecheck and build pass.
- Clean temporary-repo exercise: init, monitor status (critical, no audit log), monitor config, monitor health exits 1.
- Pre-existing CI issue remains separate: Ubuntu/Node 22 `npm audit --audit-level=high` (DY-1). The audit gate was not weakened.
