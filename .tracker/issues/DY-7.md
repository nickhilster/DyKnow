---
id: DY-7
title: Refresh and review DyKnow's maintained knowledge to clear stale drift
status: Todo
statusType: unstarted
priority: high
labels: [dogfood-prep, docs, monitoring]
assignee: null
createdBy: null
project: DyKnow
milestone: null
initiative: null
cycle: null
parent: DY-1
createdAt: "2026-12-13T16:41:00.718Z"
updatedAt: "2026-12-13T16:41:00.718Z"
startedAt: null
completedAt: null
canceledAt: null
linearUrl: null
gitBranchName: null
---

## Description

The scheduled drift check on reviewed `main` fails because the checked-in last-run snapshot is dated 2026-05-25; locally monitor health reports critical staleness and zero unreviewed proposals. The check is designed to remain read-only.

### Scope
Re-scan the repo using current DyKnow, inspect the diff/proposals, review them through normal approval, correct source maps or page config where necessary, and rerun the drift workflow. Do not simply refresh timestamps or suppress the check.

### Acceptance criteria
- New repo-map/diff/proposal artifacts are produced and reviewed.
- Every accepted change has relevant source evidence and a recorded review decision.
- No raw source or unrelated file is rewritten.
- Monitor health and scheduled drift workflow pass for a meaningful reason, with any thresholds justified.
- Resulting changes pass repository checks.
