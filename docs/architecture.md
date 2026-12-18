---
title: Architecture
purpose: Describe the component architecture of DyKnow Cloud, DyKnow Local, and the shared engine.
audience: mixed
sources:
  - release-scope.md
  - mcp-server-plan.md
  - ../IDE-PROTOCOL.md
  - ../dyknow.config.json
  - ../packages/app/src/index.ts
  - ../packages/cli/src/monitor.ts
  - ../packages/core/src/monitor.ts
  - ../packages/mcp-server/src/server.ts
last_reviewed: 2026-12-17
confidence: high
---

## Summary

DyKnow Local 0.1 is the current release target: a repo-native CLI and stdio MCP server. DyKnow Cloud is an unshipped future direction; this repository contains only a loopback-only prototype, not a SaaS service. The products may share concepts such as source maps, page definitions, update reasoning, review workflow, output templates, and audit trails, but their deployment and data-flow boundaries are distinct.

## DyKnow Cloud — planned architecture, not shipped

The components below describe a future design. They are not available Cloud services or Local 0.1 integrations.

1. **Connector layer** — pulls from approved external/internal sources.
2. **Source ingestion layer** — normalizes raw payloads from each connector.
3. **Source normalization layer** — converts ingested content into a common internal representation.
4. **Change detection engine** — diffs new state against the previous snapshot per source.
5. **Knowledge graph / source map** — maps sources to the pages they inform.
6. **Page health engine** — scores each page for staleness, drift, and confidence.
7. **Drafting agent** — produces source-backed update diffs.
8. **Review workflow** — handles drafted/needs-review/approved/rejected/edited/published/archived/escalated states.
9. **Publishing layer** — pushes approved outputs to CMS, knowledge bases, websites, DyKnow Hub.
10. **Audit and governance layer** — records every action with source evidence.

## DyKnow Local 0.1 — components

1. **Host interfaces** — repo-native CLI and stdio MCP; Hermes Agent and Codex are first-party Local 0.1 targets. The former VS Code extension is deprecated and outside this release.
2. **Local config** — `dyknow.config.json` defines allowed/ignored sources, maintained pages, provider, review rules, and monitoring thresholds.
3. **Scanner and repo map** — reads configured files and writes `docs/dyknow/.state/repo-map.json`.
4. **Diff and monitor** — `dyknow diff` compares a fresh scan with the saved map without replacing it. Monitor status/health read the diff, proposal, and audit artifacts; config prints the effective thresholds. These commands do not approve or publish. `monitor alert` sends an HTTP POST only when a webhook URL is explicitly supplied.
5. **Update and review** — the shared core/app layer drafts source-backed proposals and records review decisions and audit events.
6. **Commit and PR services** — apply only approved proposals, with high-risk publishing guarded by an explicit override.
7. **Separate prototype paths** — Cloud sync and other downstream integrations are outside Local 0.1.

## Local code layers

- `packages/core` owns shared config and report schemas, repo-map/repo-diff logic, monitoring health, and update-runner contracts.
- `packages/app` orchestrates scan, diff, proposal, review, log, status, commit, and PR services.
- `packages/cli` wires command-line operations; `packages/mcp-server` exposes the local workflow over stdio MCP.
- `packages/cloud-*` is a separate local-only prototype, not a production Cloud deployment or part of Local 0.1.

## Trust-relevant boundaries

- DyKnow Local never sends repo contents to an external service unless the customer configures a remote LLM or `sync` target.
- DyKnow Cloud never reads sources that haven't been explicitly connected.
- Both record every read and every drafted change in an audit log.

See [Trust and Security](trust-and-security.md).

## Cross-references

- [Feature Map](feature-map.md) — what the system does, externally.
- [Setup Guide](setup-guide.md) — how the Local components are invoked end-to-end.
- [Roadmap](roadmap.md) — order of implementation.

## Deferred architecture decisions

Cloud deployment, remote/tunnel security, and any Local-to-Cloud sync remain outside Local 0.1. See [Release Scope](release-scope.md) for the current boundary and unresolved future decisions.
