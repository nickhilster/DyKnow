---
id: DY-8
title: Align README and public docs with the DyKnow Local release scope
status: Todo
statusType: unstarted
priority: high
labels: [docs, release, onboarding]
assignee: null
createdBy: null
project: DyKnow
milestone: null
initiative: null
cycle: null
parent: DY-1
createdAt: "2026-12-13T16:41:00.860Z"
updatedAt: "2026-12-13T16:41:00.860Z"
startedAt: null
completedAt: null
canceledAt: null
linearUrl: null
gitBranchName: null
---

## Description

Several wiki pages have older review dates; README still has mixed Cloud/Local framing and repeated Cloud headings. Public claims must match actual install, stub-draft, Cloud, VS Code, and MCP behavior.

### Scope
After Ticket 1 scope is decided, revise the README and launch-critical docs only. Keep Cloud prototype credentials clearly marked as local-only; do not imply Cloud source connectors are shipped. Reconcile `docs/product-overview.md`, `docs/feature-map.md`, `docs/setup-guide.md`, `docs/roadmap.md`, and `docs/messaging.md` where needed.

### Acceptance criteria
- README leads with the chosen Local-first use case and real install state.
- Stub drafts, confidence meaning, review gate, and Cloud prototype limits are explicit.
- VS Code deprecation and IDE Protocol are accurately represented.
- All touched pages have updated provenance/frontmatter and no unsupported connector/release claims.
- Documentation lint checklist passes.
