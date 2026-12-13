---
id: DY-4
title: Decide DyKnow Local 0.1 release scope and supported host matrix
status: Todo
statusType: unstarted
priority: high
labels: [release, scope, connectors]
assignee: null
createdBy: null
project: DyKnow
milestone: null
initiative: null
cycle: null
parent: DY-1
createdAt: "2026-12-13T16:41:00.314Z"
updatedAt: "2026-12-13T16:41:00.314Z"
startedAt: null
completedAt: null
canceledAt: null
linearUrl: null
gitBranchName: null
---

## Description

The approved roadmap targets a review-gated DyKnow Local CLI + MCP release. Cloud source connectors and the old VS Code extension are separate/out of the first release by default. ChatGPT web may require a different delivery architecture from local stdio MCP.

### Scope
Record the initial release's in-scope and out-of-scope product surfaces; select first-party connector hosts; decide whether ChatGPT web support is in v0.1 or deferred; identify the package/name owner decision needed before registry publication. Reuse the existing DY-1 channel map and current `IDE-PROTOCOL.md`.

### Acceptance criteria
- A checked-in or TrackerBuddy-linked decision record lists v0.1 scope and exclusions.
- Each selected host has a named integration type (local MCP, plugin/catalog, remote MCP, or docs-only compatibility).
- ChatGPT web is explicitly included or deferred with rationale and security/deployment implications.
- No host is represented as supported without a verification plan.
- No package name is claimed and no external listing is submitted by this ticket.

### Depends on
None; first planning decision.
