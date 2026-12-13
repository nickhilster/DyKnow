---
id: DY-6
title: Prevent unreviewed status HTML from entering approved-update commits
status: Todo
statusType: unstarted
priority: high
labels: [bug, safety, git, release]
assignee: null
createdBy: null
project: DyKnow
milestone: null
initiative: null
cycle: null
parent: DY-1
createdAt: "2026-12-13T16:41:00.587Z"
updatedAt: "2026-12-13T17:03:03.975Z"
startedAt: null
completedAt: null
canceledAt: null
linearUrl: null
gitBranchName: null
---

## Description

GitHub issue #6 documents that `dyknow commit` can include `dyknow-progress-status.html`, a derived report not represented by an approved proposal, in the approved-updates commit.

### Scope
Choose and implement explicit commit staging semantics for approved page outputs and required DyKnow state. Cover both the default status path and custom `dyknow status --output` path; update issue #6 and docs after the fix is verified.

### Acceptance criteria
- Regression test reproduces the default output case and proves an unapproved status report is not included in the commit.
- A custom status output is also excluded unless it is explicitly an approved configured output.
- Approved page outputs and required state/audit artifacts still publish correctly.
- Commit output/stat and resulting worktree are verified in a temporary repo.
- GitHub issue #6 is updated only after evidence exists.

## Comments

### nikhil — 2026-12-13T17:03:03.975Z
Verified current main already contains the core fix in commit 1f6def9 (2026-12-08): the default dyknow-progress-status.html may remain dirty but is excluded from filesToAdd. The existing commit test asserts it remains untracked and absent from the commit. Added a regression test proving a custom unapproved status HTML path causes commit to fail closed and creates no commit; targeted test passes. GitHub issue #6 is still open remotely; I have not posted or closed it because that is an external write requiring separate authorization.
