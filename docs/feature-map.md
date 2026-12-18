---
title: Feature Map
purpose: Inventory of DyKnow features across Cloud and Local, including connectors, scanning targets, outputs, and workflow steps.
audience: mixed
sources:
  - sources/dyknow_local_whitepaper.md (sections 4, 6, 7, 8, 13)
  - ../dyknow.config.json
  - dyknow/.state/repo-diff.json
  - dyknow/.state/update-proposals.json
  - ../packages/cli/src/audit.ts
  - ../packages/cli/src/diff.ts
  - ../packages/cli/src/index.ts
  - ../packages/cli/src/log.ts
  - ../packages/cli/src/monitor.ts
  - ../packages/cli/src/review.ts
  - ../packages/cli/src/scan.ts
  - ../packages/cli/src/status.ts
  - ../packages/cli/src/update.ts
  - ../packages/app/src/review-service.ts
  - ../packages/app/src/commit-service.ts
  - ../packages/app/src/pr-service.ts
  - ../packages/mcp-server/src/server.ts
  - ../packages/core/src/repo-diff.ts
  - ../packages/core/src/monitor.ts
  - ../packages/core/src/update-runner.ts
  - ../.github/workflows/dyknow-drift-check.yml
  - dyknow/.state/repo-map.json
  - release-scope.md
last_reviewed: 2026-12-17
confidence: high
---

## Summary

This page lists what DyKnow does, separated by surface. For *why* and *how*, see [Product Overview](product-overview.md) and [Architecture](architecture.md).

## DyKnow Cloud (future direction; prototype only)

The Cloud connector inventory below describes future product categories, not shipped integrations. The current repository's Cloud packages are loopback-only prototype code with seeded data and demo credentials; do not deploy them or claim these connectors are available.

### Planned source connector categories

| Category | Connectors |
|---|---|
| Website / CMS | Public crawler, sitemap monitor, RSS, WordPress, Webflow, Framer, Contentful, Sanity, Strapi, Shopify |
| Docs / Knowledge | Notion, Confluence, Google Drive/Docs, SharePoint/OneDrive, Zendesk Guide, Intercom Articles, Help Scout Docs, Guru, Slab |
| Product management | Linear, Jira, Asana, Trello, ClickUp, Monday.com, GitHub/GitLab/Azure DevOps Issues |
| Support / Feedback | Zendesk, Intercom, Freshdesk, HubSpot Service, Salesforce Service, Front, Help Scout, Typeform, Tally, Airtable, Google Forms |
| Sales / CRM | HubSpot, Salesforce, Pipedrive, Close, Attio |
| Communication | Slack, Microsoft Teams, Discord (scoped to specific channels only) |
| Design / Specs | Figma, FigJam, Miro, Whimsical |

Slack/Teams/Discord must be scoped to specific channels (e.g., `product-updates`, `release-notes`, `customer-feedback`). Broad workspace access is never the default.

### Cloud workflow

1. Connect approved sources.
2. Monitor for changes on a defined cadence.
3. Detect stale pages and draft updates with source evidence.
4. Route updates through human approval.
5. Publish to CMS, knowledge base, or DyKnow Hub.
6. Maintain audit log.

## DyKnow Local

For Local 0.1, Hermes Agent and Codex are first-party targets; ChatGPT web is unsupported, Claude Code is compatibility-only, and other MCP clients remain unverified until they have a dated real-client receipt. See [Release Scope](release-scope.md).

### Forms

**Currently implemented:** repo-native CLI and stdio MCP server. **Not implemented as part of Local 0.1:** VS Code extension (deprecated), GitHub Action, GitLab/Bitbucket pipeline, desktop app, or self-hosted service. See [Release Scope](release-scope.md) for connector gates.

### What it scans (when permitted)

READMEs, `docs/` folders, source route files, API schemas, OpenAPI specs, package files, changelogs, feature flags, config files, tests, comments/docstrings, architecture notes, existing agent instruction files, markdown documentation.

### What it ignores by default

`.env` files, secrets, credentials, raw customer data, private keys, production dumps, sensitive logs, payment data, unapproved folders, build artifacts. Enforced through configuration and default ignore patterns. See [Trust and Security](trust-and-security.md).

### Local CLI commands

| Command | Status | Purpose |
|---|---|---|
| `dyknow init` | Implemented | Create `dyknow.config.json` and `dyknow.config.schema.json` with local-first defaults. The current implementation also supports `--interactive` and stack-aware `allowedSources` defaults for generic, Next.js, Express-style Node, and Python repos. |
| `dyknow scan` | Implemented | Build repo map at `docs/dyknow/.state/repo-map.json` while honoring `allowedSources` / `ignoredSources`, extracting Markdown headings plus top-level JSON/YAML/TOML keys, dependency manifests from `package.json`, `pyproject.toml`, and `requirements*.txt`, capturing OpenAPI, Next.js, and Express-style route metadata, and warning on likely sensitive content. |
| `dyknow diff` | Implemented | Compare the current workspace scan against the saved repo map snapshot, map deltas to affected configured pages, and write `docs/dyknow/.state/repo-diff.json`. |
| `dyknow update` | Implemented | Draft update proposals from `docs/dyknow/.state/repo-diff.json`, include reasoning and source evidence, and write `docs/dyknow/.state/update-proposals.json`. The current implementation supports both the local built-in generator path and a BYO OpenAI-backed provider in connected mode, with retry/timeout handling plus token and known-model cost telemetry in the update artifact. |
| `dyknow review` | Implemented | Read `docs/dyknow/.state/update-proposals.json`, list proposal state counts, persist `Approved`, `Rejected`, or `Escalated` decisions, replace one targeted proposal text while marking it `Edited` from inline text or an external editor command, explicitly skip targeted proposals without mutating the snapshot, regenerate targeted proposals from the saved repo diff, support an interactive review walkthrough, and append one audit entry per targeted review action to `docs/dyknow/.state/audit-log.jsonl`. |
| `dyknow log` | Implemented (first slice) | Read the committed `docs/dyknow/.state/audit-log.jsonl` artifact plus the git-local runtime audit file, validate each JSONL entry against the shared audit-entry schema, and pretty-print recent review and publish audit entries newest first with a per-entry source log label plus `all|committed|runtime` and `all|review|publish` filtering without mutating the committed log artifact. |
| `dyknow status` | Implemented | Generate `dyknow-progress-status.html` from live git metadata plus the current repo diff, update proposal, and audit artifacts. |
| `dyknow commit` | Implemented (first slice) | Apply `Approved` proposals from `docs/dyknow/.state/update-proposals.json`, update the affected output files, mark those proposals `Published`, append publish audit entries to `docs/dyknow/.state/audit-log.jsonl`, and create one git commit. It currently refuses unrelated worktree changes and requires `--allow-high-risk` before publishing approved high-risk proposals. |
| `dyknow pr` | Implemented (first slice) | Starting from the base branch, create a review branch, apply `Approved` proposals, carry a `publish:pr-prepared` audit entry in that committed local flow before the external PR-open call, push to `origin`, open a GitHub pull request with a page/risk/source summary table, and append a confirmed `publish:pr-opened` event to the git-local runtime audit file on success. It also requires `--allow-high-risk` before publishing approved high-risk proposals. |
| `dyknow monitor status`, `health` | Implemented | Read the latest diff, audit, and proposal artifacts; report staleness and pending drift. `health` exits non-zero for stale scans, unreviewed proposals, affected pages, or new source warnings. |
| `dyknow monitor config` | Implemented | Print the effective monitoring thresholds and defaults. |
| `dyknow monitor alert` | Implemented | Print a JSON health alert locally; with `--webhook-url`, POST the alert payload to the supplied endpoint. |
| `dyknow sync` | Planned | (Optional) push approved outputs to Cloud, CMS, Notion, Confluence. |

Full workflow detail: [Setup Guide](setup-guide.md).

### MCP server tools

| Tool | Status | Purpose |
|---|---|---|
| `dyknow_scan` | Implemented | Run the repo scan flow and return structured scan results plus the artifact path. |
| `dyknow_diff` | Implemented | Compare the workspace against the saved repo-map snapshot and return affected-page data. |
| `dyknow_update` | Implemented | Draft update proposals from the current repo diff and persist the update-proposals artifact. |
| `dyknow_list_proposals` | Implemented | Return a filtered lightweight list of proposal metadata without forcing the client to read the JSON artifact directly. |
| `dyknow_get_proposal` | Implemented | Return one proposal with its proposed text, why, risk, confidence, and source evidence. |
| `dyknow_review_proposal` | Implemented | Persist one review mutation (`Approved`, `Rejected`, `Escalated`, `Edited`, `Skipped`, or `Regenerated`) for a targeted page. |
| `dyknow_log` | Implemented | Return the merged committed/runtime audit report with `source` and `action` filtering through the shared log service used by the CLI. |
| `dyknow_status` | Implemented | Generate and return the current status report path plus structured repo status details. |
| `dyknow_commit` | Implemented | Apply approved proposals and create one guarded git commit through the same shared publish path used by the CLI. |
| `dyknow_open_pr` | Implemented | Create a review branch, apply approved proposals, push it, and open a GitHub PR through the same guarded publish path used by the CLI. |

### Legacy VS Code extension (deprecated; outside Local 0.1)

The repository retains the extension package for reference, but it is deprecated and is not a supported Local 0.1 surface. Use the CLI or stdio MCP workflow; do not treat legacy extension views or tests as connector qualification.

## Output types

### Public-facing
Product knowledge pages, feature explainers, help center articles, customer FAQs, setup guides, release interpretation, use case pages, pricing explanation.

### Internal
Sales enablement, support enablement, product briefs, onboarding docs, team FAQs, known limitations, competitive notes, product truth maps.

### Developer
README updates, architecture summaries, API behavior summaries, feature maps, changelog summaries, AGENTS.md, CLAUDE.md, GEMINI.md, CONTRIBUTING.md, setup instructions.

### Machine-readable
JSON knowledge maps, markdown context files, embedding-ready documents, RAG-ready source packs, API-accessible page data, structured change summaries.

## Cross-references

- [Architecture](architecture.md) — how the components are organized.
- [Setup Guide](setup-guide.md) — the Local CLI workflow in detail.
- [Trust and Security](trust-and-security.md) — what DyKnow refuses to do by default.
- [Roadmap](roadmap.md) — which features land in which phase.

## Open questions

- Initial connector set for Cloud Lite (likely sitemap + Notion or Google Docs).
- Whether `dyknow sync` is a separate command or a flag on `commit`/`pr`.
