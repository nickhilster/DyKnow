---
id: DY-6
title: Prevent unreviewed status HTML from entering approved-update commits
status: In Progress
statusType: started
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
updatedAt: "2026-12-14T22:51:50.977Z"
startedAt: "2026-12-14T21:52:10.812Z"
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

### Hermes Agent — 2026-12-14T21:52:10.865Z
Implementation now follows this ticket's custom-output policy: generated default and custom status reports are excluded from automatic commit staging; a custom report is included only when its exact path is also a configured page output with an approved proposal. Unrelated unmarked HTML still blocks. Regression coverage: generated custom report remains untracked while another approved page commits; the approved configured custom path is committed; arbitrary HTML remains blocked. Targeted CLI commit/status/MCP tests pass 26/26. Full suite and release checks pending. GitHub issue #6 remains open; no remote comment or closure was performed.

### Hermes Agent — 2026-12-14T21:55:03.309Z
Final verification 2026-12-14: lint, typecheck, 247 tests (30 files, serial), build, quickstart smoke, packed-install smoke, npm audit (0 vulnerabilities), and git diff --check pass. Generated custom status reports are identified by the DyKnow HTML marker and excluded from automatic staging; the exact path is committed only when it is a configured page output with an approved proposal. Unmarked unrelated HTML still blocks. GitHub issue #6 remains open; no remote update/closure authorized or performed. DY-6 stays In Progress pending review and separately authorized remote issue update.

### nikhil — 2026-12-14T22:40:18.219Z
Follow-up after independent review (2026-12-14): removed both false positives in marker-only detection. Status reports now receive Git-local per-path registrations containing the normalized path and SHA-256 of the generated content. Commit excludes a report only when the registration, exact path, generated HTML prefix, and current content hash all match; the default filename is no longer exempt by name. Unregistered/older reports, forged markers, and edited reports remain blocking worktree changes. The exact custom path is staged only when it is also a configured page output with an approved proposal. Regression coverage includes default and custom generated reports, unmarked default path, forged custom marker, unregistered default marker, edited registered report, approved custom output, and unrelated HTML. Verification: lint, typecheck, 252 tests across 30 files, build, quickstart smoke, packed-install smoke, npm audit (0 vulnerabilities), and git diff --check passed. GitHub issue #6 remains untouched; DY-6 stays In Progress pending fresh review and authorized remote follow-up.

### nikhil — 2026-12-14T22:46:35.138Z
Final safety follow-up (2026-12-14): added a Git-local path symlink-traversal guard and made status generation fail closed if a safe registration path cannot be resolved; regression confirms no registration file is written outside the Git directory. Final local verification: lint and typecheck pass; 253 tests across 30 files pass serially; build, quickstart smoke, packed-install smoke, npm audit (0 vulnerabilities), and git diff --check pass. No files staged or committed; GitHub issue #6 remains untouched and DY-6 remains In Progress pending independent re-review and separately authorized remote follow-up.

### nikhil — 2026-12-14T22:51:50.977Z
Independent final review passed on 2026-12-14 with no blocking findings for local commit readiness. Reviewer inspected the final diff and ran 39 focused commit/status/audit/MCP tests across 4 files, the full suite (253 tests across 30 files), and git diff --check HEAD. This is not release approval: cross-platform/release qualification and DY-21 remain separate. No files were committed or pushed, and GitHub issue #6 was not updated; keep DY-6 In Progress pending separately authorized remote follow-up.
