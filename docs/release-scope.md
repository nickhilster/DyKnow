---
title: DyKnow Local 0.1 Release Scope
purpose: Define the local-first release boundary and the connector verification tiers.
audience: mixed
sources:
  - ../.tracker/issues/DY-1.md
  - ../IDE-PROTOCOL.md
  - mcp-server-plan.md
  - roadmap.md
last_reviewed: 2026-12-14
confidence: high
---

## Summary

DyKnow Local 0.1 is the repo-native CLI and MCP workflow for source-backed knowledge maintenance with explicit human review before publishing. The local stdio MCP path is the primary connector mechanism. Hermes Agent and Codex are first-party integration targets. ChatGPT web is an explicit future release target requested by the operator, but it is not a supported Local 0.1 connector unless its remote/tunnel architecture, security/operations design, implementation, and verification are approved and completed. Other clients are compatibility targets only after a dated real-client receipt exists.

## Included in the initial release scope

- **DyKnow Local CLI:** initialize, scan, detect changes, draft, review, inspect audit/status, and publish approved pages through guarded commit/PR paths.
- **Local stdio MCP server:** expose the same review-gated workflow without reimplementing application logic in each host.
- **Human approval boundary:** no skill, plugin, MCP tool, CI action, or connector may auto-approve or publish knowledge outside the existing explicit review/publish controls.
- **Agent onboarding:** safe install/connect instructions and a workflow skill that teaches source evidence, review, and publication boundaries.
- **Connector targets:** Hermes Agent and Codex local/plugin surfaces, plus ChatGPT web as a gated target requiring its own delivery mode. Claude Code is a compatibility test target because the current README already documents its stdio MCP setup.
- **Dogfood:** final integrated qualification across the DyKnow workflow and all connectors declared supported for the release. Component and per-client tests happen earlier and continuously.

## Host verification tiers

| Host | Release treatment | Required evidence before calling it supported |
|---|---|---|
| Hermes Agent | First-party local stdio MCP/plugin target | Clean profile install, tool discovery, read/review path, guard behavior, upgrade/removal, and dated client receipt |
| Codex | First-party local MCP/plugin target | Target-version install, tool discovery, read/review path, guard behavior, and dated receipt |
| ChatGPT web | Conditional future target; not supported in Local 0.1 until approved and verified | Approved architecture/threat review; supported authentication, workspace isolation, tool discovery, mutation safeguards, operational owner, implementation, and dated client receipt |
| Claude Code | Compatibility target | Real-client install and a dated smoke receipt; no unsupported capability claims |
| Zed, Cursor, Copilot, Gemini CLI, Cline, OpenCode, Pi, others in DY-1 | Planned compatibility tier | Add to the supported matrix only after a per-host install and safety receipt |

MCP protocol compatibility alone is not a verified install or a supported-client claim. If a host needs a custom adapter, document the behavior gap first; prefer the shared MCP server where standard integration works.

## Explicitly out of scope for Local 0.1

- DyKnow Cloud deployment, billing, hosted control plane, and Cloud source connectors (Notion, Google Docs, Jira, Slack, websites, CMS, etc.).
- The hard-coded Cloud demo login; the prototype remains loopback-only and must not be deployed or reused as authentication.
- `dyknow cloud-sync` remains only in the source-only development binary for local Cloud prototype experiments; it is excluded from the public Local package and must not target production.
- VS Code Marketplace distribution. The extension is deprecated by the approved IDE Protocol and remains in the repository for reference; the release story is files/CLI/MCP/HTML.
- Public npm publishing, marketplace/catalog submissions, MCP registry submissions, or announcements before the final dogfood gate and separate operator approval.
- Claims that untested clients are supported.

## Release gates

1. Green dependency-audit gate and repository CI; no weakened audit threshold.
2. Resolve or verify existing publication-safety behavior, including GitHub issue #6, with regression coverage.
3. Refresh/review DyKnow's own maintained knowledge through the review workflow; keep drift monitoring read-only.
4. Stabilize versioned CLI JSON and MCP structured-result contracts (implemented and locally validated by DY-9; selected-host workflow receipts remain part of gates 6–7).
5. Prove clean package installs with `npm run smoke:packed-install` on Linux/macOS/Windows and safe `dyknow connect` behavior for the selected hosts.
6. Verify each selected connector independently, including upgrade/failure behavior and a dated receipt.
7. Run final dogfood across disposable representative repositories and every declared supported host. Report labeled drift metrics and limitations.
8. Prepare release/listing artifacts; actual publication and public submissions remain separately authorized.

## Open decisions and constraints

- **ChatGPT web deployment:** remote server versus user-managed tunnel, authentication/authorization, workspace isolation, hosting, logging/privacy, and operations ownership must be resolved before implementing or deploying the external service. No production endpoint is created by this scope decision.
- **Package distribution and ownership:** the local package model is two self-contained bundles (`@nickhilster/dyknow-cli` and `@nickhilster/dyknow-mcp-server`) under the verified `nickhilster` npm account. Read-only registry lookups returned 404, which does not establish whether the names are reserved or whether publish access is available; recheck both at publication time. See [Package Distribution](package-distribution.md).
- **Supported-host list:** hosts without a dated real-client receipt remain “planned” or “untested.”

## Cross-references

- [README](../README.md) — current setup and behavior.
- [IDE Protocol](../IDE-PROTOCOL.md) — file/CLI/MCP/HTML integration contract.
- [DyKnow JSON Contracts](json-contracts.md) — Local v1 CLI/MCP report payloads and mutation effects.
- [MCP Server Plan](mcp-server-plan.md) — shared app layer and current stdio tool set.
- [Roadmap](roadmap.md) — phase context and dogfood quality bar.
- [Implementation Roadmap](implementation-roadmap.md) — project-wide tasks.
