---
id: DY-3
title: "Consolidate branches, then trim the branch list"
status: Todo
statusType: unstarted
priority: medium
labels: [housekeeping, branches]
assignee: null
createdBy: null
project: DyKnow
milestone: null
initiative: null
cycle: null
parent: null
createdAt: "2026-12-12T14:17:01.877Z"
updatedAt: "2026-12-12T14:17:01.877Z"
startedAt: null
completedAt: null
canceledAt: null
linearUrl: null
gitBranchName: null
---

## Description

## Why

Consolidate every DyKnow branch first, then trim the branch list. This ticket is the plan and census; it does not delete anything.

## Public census (2026-12-12)

Default branch `main`, no protected branches. Four branches total:

| Branch | Head | Vs main before DY-2 | State |
|---|---|---|---|
| `main` | `b265c651b213e8a2c7a86401739ae625e9d51cc7` | default | keep |
| `brand/teambotics-canonical-rule` | `b6f62a5e3110aab1968a7dc09dd01cd322105315` | diverged, 2 ahead / 11 behind, 1 file | unmerged; no open PR; README credit-line commits |
| `chore/trackerbuddy-init` | `341ae25c063c88df6fb46aefa01587d60d7f62bc` | diverged, 1 ahead / 11 behind, 3 files | open PR #2; TrackerBuddy has since landed on main, so verify superseded before closing |
| `consolidate/demo-app` | `c3898e5efedbf20b0471f4cbda6942c5070d2859` | diverged, 4 ahead / 11 behind, 28 files | open PR #1, walkthrough/demo app |

A private counterpart ticket is pending an access-permission fix. No private contents are recorded here.

## Consolidation order

1. Re-census at execution time; counts above are dated.
2. Decide every unmerged branch: salvage, merge, or close with reasons. In particular the demo-app decision already tracked in DY-1, the brand credit line, and whether PR #2 is fully superseded.
3. Record a branch-to-commit map in the repo before any deletion, so every head remains recoverable by SHA.
4. Only then trim merged/superseded branches. Keep `main` and anything Nik names.
5. Verify branch and open-PR counts after, and record them on this ticket.

## Gate

**Deletion itself is gated on Nik's later literal go naming the scope.** This ticket authorizes census, consolidation decisions and the branch map only.

Cross-references: DY-1 (adoption pipeline, demo decision), DY-2 (Phase 1.5 monitoring salvage).
