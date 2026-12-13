---
id: DY-9
title: Add stable versioned JSON contracts for DyKnow CLI and MCP
status: Todo
statusType: unstarted
priority: high
labels: [contracts, mcp, cli, release]
assignee: null
createdBy: null
project: DyKnow
milestone: null
initiative: null
cycle: null
parent: DY-1
createdAt: "2026-12-13T16:41:01.002Z"
updatedAt: "2026-12-13T16:41:01.002Z"
startedAt: null
completedAt: null
canceledAt: null
linearUrl: null
gitBranchName: null
---

## Description

`IDE-PROTOCOL.md` identifies D1–D11: current DyKnow CLI commands have no `--json` contract, while MCP `structuredContent` is not aligned to a shared versioned contract.

### Scope
Implement `contract`, `reportVersion`, observed time/repository context, success/error semantics, and command-specific fields for the supported release commands. Decide whether prototype/demo commands are excluded or contracted. Keep human-readable mode intact.

### Acceptance criteria
- Contract fixtures cover each in-scope machine-readable command and success/failure shapes.
- CLI JSON and MCP `structuredContent` use the same stable shapes for equivalent operations.
- Nonzero failures remain parseable JSON when `--json` is requested, as specified by IDE Protocol.
- Tool schemas and output paths are documented; mutation effects remain explicit.
- Tests prove high-risk/review/commit/PR guards are not bypassed by JSON mode.
