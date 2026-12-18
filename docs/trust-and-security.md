---
title: Trust and Security
purpose: Define the trust model, security controls, governance, and sensitive-content handling for DyKnow.
audience: mixed
sources:
  - sources/dyknow_local_whitepaper.md (sections 5, 11, 12)
  - ../.github/workflows/ci.yml
  - ../dyknow.config.json
  - ../packages/app/package.json
  - ../packages/cloud-shared/package.json
  - ../packages/core/package.json
  - package-distribution.md
  - ../packages/cli/src/scan.ts
  - ../packages/cli/src/security.ts
  - ../packages/core/src/config.ts
last_reviewed: 2026-12-17
confidence: high
---

## Summary

Trust is the core commercial issue. No serious organization wants to expose private repos, confidential docs, customer data, or strategy to an outside system without strong reason and strong governance. DyKnow is built around a **scoped access** principle: read only approved sources, update only approved outputs, make every change traceable.

> DyKnow says: "Connect only the sources you approve. DyKnow detects relevant changes, drafts source-backed updates, and keeps humans in control."
>
> DyKnow does **not** say: "Give us all your data and we will update your pages."

## Trust principles

1. No full repo access required by default.
2. Scoped connectors only.
3. Human approval before publishing.
4. Source-backed update reasoning.
5. No training on customer data.
6. Audit logs for every update.
7. Role-based access controls.
8. Clear public/private content boundaries.
9. Bring-your-own-LLM option.
10. Local-only mode for sensitive teams.

## Required controls

- Scoped OAuth permissions.
- Local-only mode.
- Bring-your-own-key mode.
- Secret detection.
- Dependency policy warnings for local, non-registry, or overly broad package specs.
- CI enforcement for selected high-confidence scan warnings.
- Default ignore patterns (`.env`, `secrets/**`, credentials, private keys, prod dumps, sensitive logs, payment data, unapproved folders, build artifacts).
- Audit logs.
- Role-based access.
- Approval workflows.
- Data retention controls.
- Source-level permissions.
- Public/private content labels.
- Redaction tools.
- Export controls.
- No training on customer data.
- Self-hosted option for enterprise.

## Human-in-the-loop governance

The canonical workflow:

1. Detect
2. Draft
3. Explain
4. Review
5. Approve
6. Publish
7. Audit

The system supports automation, but trust comes from reviewability.

### Review states

Drafted, Needs review, Approved, Rejected, Edited, Published, Archived, Escalated.

### Per-update metadata

Every suggested update carries:

- Confidence score
- Impacted pages
- Source evidence
- Risk level
- Public/private sensitivity
- Suggested reviewer

### Who the audit log names

Every audit entry records an `actor` and how it was determined (`actorSource`):

| `actorSource` | `actor` | When |
| --- | --- | --- |
| `env` | the value of `DYKNOW_ACTOR` | the variable is set to a non-blank value |
| `git` | `Name <email>` | no `DYKNOW_ACTOR`, and the repository has a git `user.name` and/or `user.email` |
| `default` | `unknown` | neither is available |

DyKnow never invents a name: an entry it cannot attribute says `unknown`. Set `DYKNOW_ACTOR` (for example to a person, a service account, or a CI job name) when a review or publish should be attributed to something other than the local git identity, such as in CI or when an agent runs the commands on someone's behalf. Entries written before `actorSource` existed have no such field and still read normally.

## High-risk content

High-risk changes **never publish automatically**. They include:

- Pricing
- Legal language
- Compliance claims
- Security statements
- Medical claims
- Financial claims
- Customer data handling
- Enterprise commitments

## Sensitive content detection

DyKnow warns when proposed output may include:

- Secrets
- Access tokens
- Credentials
- Personal information
- Customer data
- Confidential roadmap information
- Legal claims
- Security claims
- Pricing commitments
- Unapproved internal terms

The current local scanner also warns on:

- Connection strings and registry auth tokens
- JWT-shaped credentials and additional API token formats
- Sensitive filenames such as key material or local auth files
- Risky dependency specifiers such as local `file:` or `workspace:` sources, `latest`, raw GitHub refs, and git/http dependency sources
- Explicitly denied packages from `dependencyPolicy.deny`

Approved exceptions can stay explicit too:

- `dependencyPolicy.allow` suppresses generic dependency-policy warnings for specifically approved packages, including approved workspace-local packages
- `dependencyPolicy.deny` forces a dependency-policy warning whenever a blocked package appears

## Repo-local guardrails

The current config validation hardens the local trust boundary:

- `allowedSources`, `ignoredSources`, and page `sources` must stay repo-local and cannot traverse upward with `..`
- Maintained page `outputPath` values must stay repo-local
- Maintained page outputs cannot target protected paths like `docs/sources/**` or `.git/**`
- Maintained page outputs must be unique so one page cannot overwrite another
- Dependency policy lists must use valid lowercase package names and cannot place the same package in both allow and deny

## CI enforcement

This repo now treats selected scanner findings as release blockers in CI:

- `.github/workflows/ci.yml` runs `node packages/cli/dist/bin.js scan --fail-on dependency-policy --fail-on parse-error --fail-on secret-pattern`
- The scan still writes `docs/dyknow/.state/repo-map.json` for inspection
- A matching warning now produces a non-zero exit code, which fails the workflow before merge
- The checked-in config explicitly approves `@dyknow/core` and `@dyknow/cloud-shared` for their local `file:` workspace references. The latter is used by the private `packages/app` workspace and the shared package is private as well.
- The `dependency-policy` failure gate remains enabled in CI; this package-specific allowlist does not suppress warnings for other unapproved dependencies.
- The checked-in config also seeds `dependencyPolicy.deny` with `left-pad` as a starter banned-package entry that the team can expand

## External command contract

The current CLI treats external tool hooks as constrained process launches, not shell snippets:

- `DYKNOW_EDITOR_COMMAND` and `DYKNOW_GH_COMMAND` must be a single executable plus fixed arguments
- Shell control operators such as `&&`, `|`, `;`, redirection, and backticks are rejected
- On Windows, `.cmd` and `.bat` wrappers are not accepted for these hooks
- Use a native executable path or a safe command such as `node path/to/script.mjs`

## Default posture

DyKnow defaults to caution. The product is trusted because it is not reckless.

## Cross-references

- [Architecture](architecture.md) — where the audit and governance layer lives.
- [Feature Map](feature-map.md) — what's scanned and what's ignored.
- [Setup Guide](setup-guide.md) — the `allowedSources` / `ignoredSources` config.

## Open questions

- Specific certifications targeted for Enterprise tier (SOC 2 Type II, ISO 27001, etc.).
- Default retention windows for audit logs.
