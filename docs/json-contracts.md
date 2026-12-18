# DyKnow Local JSON Contracts

**Status:** Implemented as report version 1 for the supported Local CLI and stdio MCP surfaces. The schemas live in `packages/core/src/json-contracts.ts`; CLI adapters are in `packages/cli/src/index.ts`, and MCP adapters are in `packages/mcp-server/src/server.ts`.

## Common report envelope

Every successful or failed report contains:

```json
{
  "contract": "dyknow.scan",
  "reportVersion": 1,
  "observedAt": "2026-12-18T20:00:00.000Z",
  "repository": { "path": "/workspace/repository", "name": "repository" },
  "ok": true,
  "warnings": [],
  "errors": [],
  "filesScanned": 42,
  "configPath": "dyknow.config.json",
  "outputPath": "docs/dyknow/.state/repo-map.json",
  "failOn": []
}
```

`repository.path` is absolute. Artifact paths in command payloads are repository-relative. `warnings` and `errors` are always arrays. A failed report has at least one error and returns a nonzero CLI exit code; a successful report has no errors.

With `--json`, the CLI writes one JSON report to stdout and suppresses ordinary human-readable output from stdout and stderr. Warning-triggered scan failures preserve both the scan payload and its warnings, with error code `fail_on_warning`. `init --interactive` and `review --interactive` / `--editor` are rejected before prompting or launching an editor. A command without a Local v1 contract is not made machine-readable merely by adding `--json`.

MCP `tools/call` success results put the same versioned report in `structuredContent`. Tool-level failures return `isError: true` and a versioned report in `structuredContent`; malformed JSON-RPC requests remain protocol-level errors.

## CLI contract and payload matrix

| CLI command | Contract | Command-specific fields | Default artifact or effect |
|---|---|---|---|
| `dyknow init --json` | `dyknow.init` | `created[]`, `mode`, `projectName`, `stackProfile`, `redirected[]`, `allowedSources[]`, `excludedCommonRoots[]` | Creates `dyknow.config.json` and `dyknow.config.schema.json`. Excluded common roots are also warnings. |
| `dyknow scan --json` | `dyknow.scan` | `filesScanned`, `configPath`, `outputPath`, `failOn[]` | Writes `docs/dyknow/.state/repo-map.json`. `failOn[]` lists matched warning codes, not every configured code. |
| `dyknow diff --json` | `dyknow.diff` | `baseSnapshotPath`, `outputPath`, `summary {addedFiles, changedFiles, removedFiles}`, `affectedPages[]` | Reads the saved repo map and writes `docs/dyknow/.state/repo-diff.json`. |
| `dyknow update --json` | `dyknow.update` | `outputPath`, `providerId`, `summary`, `proposalStates[]` | Writes `docs/dyknow/.state/update-proposals.json`. |
| `dyknow review --json` (no decision) | `dyknow.list_proposals` | `inputPath`, `summary {total, matching}`, `proposals[]` | Reads the update-proposals artifact. |
| `dyknow review --approve/--reject/--escalate/--edit/--skip/--regenerate --json` | `dyknow.review` | `outputPath`, `decision`, `updatedProposals`, `totalProposals`, `summary`, `targets` | Writes the update-proposals artifact and review audit entry, except `Skipped` leaves the proposal snapshot unchanged. |
| `dyknow log --json` | `dyknow.log` | `inputPath`, `entries[]`, `totalEntries`, `shownEntries`, `filters` | Reads committed and git-local runtime audit entries; default committed log is `docs/dyknow/.state/audit-log.jsonl`. |
| `dyknow status --json` | `dyknow.status` | `outputPath`, `repoState`, `proposalSummary`, `auditSummary`, `outputRegistered` | Writes `dyknow-progress-status.html` by default; `--output` selects another path subject to CLI/MCP path rules. |
| `dyknow monitor <status\|health\|alert\|config> --json` | `dyknow.monitor` | `action` plus the action-specific health/config/alert fields | Read-only except `alert --webhook-url`, which sends an external HTTP POST when that option is supplied. A failed HTTP response includes `webhookStatus`. |
| `dyknow commit --json` | `dyknow.commit` | `inputPath`, `commitHash`, proposal counts, `outputPaths[]`, `effects` | Applies only approved proposals, updates proposal/audit state, and creates one local commit. It does not push. |
| `dyknow pr --json` | `dyknow.pr` | `base`, `branch`, `commitHash`, proposal counts, `url`, `outputPaths[]`, `auditEvents`, `publishMode`, `effects` | Creates a local branch, applies approved proposals or reuses an existing published commit, pushes to `origin`, and opens a GitHub PR. High-risk proposals still require `--allow-high-risk`. |

`cloud-sync` and `demo-smoke` are intentionally outside the Local v1 JSON contract. The former is a source-only Cloud prototype command, and the latter is a development/demo harness.

## MCP tool matrix

The stdio server exposes ten Local tools. `init` and `monitor` are CLI-only; all other equivalent operations use the same contract and command payload as the CLI.

| Tool | Contract | Inputs and defaults | Main output fields |
|---|---|---|---|
| `dyknow_scan` | `dyknow.scan` | `configPath=dyknow.config.json`, `outputPath=docs/dyknow/.state/repo-map.json`, `failOn=[]` | `outputPath`, `configPath`, `filesScanned`, `failOn[]`, warnings |
| `dyknow_diff` | `dyknow.diff` | `configPath`, `snapshotPath=docs/dyknow/.state/repo-map.json`, `outputPath=docs/dyknow/.state/repo-diff.json` | `baseSnapshotPath`, `outputPath`, `summary`, `affectedPages[]` |
| `dyknow_update` | `dyknow.update` | `configPath`, `diffPath=docs/dyknow/.state/repo-diff.json`, `outputPath=docs/dyknow/.state/update-proposals.json` | `outputPath`, `providerId`, `summary`, `proposalStates[]` |
| `dyknow_list_proposals` | `dyknow.list_proposals` | `inputPath=docs/dyknow/.state/update-proposals.json`, `states=[]` | `inputPath`, `summary`, `proposals[]` |
| `dyknow_get_proposal` | `dyknow.get_proposal` | `inputPath=docs/dyknow/.state/update-proposals.json`, required `pageId` | `inputPath`, `affectedPage`, `proposal` |
| `dyknow_review_proposal` | `dyknow.review` | input/output paths default to update-proposals path; required `pageId`, `decision`; `proposedText` required for `Edited` | `outputPath`, `decision`, `updatedProposals`, `totalProposals`, `summary`, `targets` |
| `dyknow_log` | `dyknow.log` | `inputPath=docs/dyknow/.state/audit-log.jsonl`, `limit=10`, `source=all`, `action=all` | `inputPath`, `entries[]`, counts, `filters` |
| `dyknow_status` | `dyknow.status` | `outputPath=dyknow-progress-status.html` | `outputPath`, `repoState`, summaries, `outputRegistered` |
| `dyknow_commit` | `dyknow.commit` | `inputPath=docs/dyknow/.state/update-proposals.json`, default commit message, `allowHighRisk=false` | Same commit payload as CLI, including `effects`. |
| `dyknow_open_pr` | `dyknow.pr` | input path default, `base=main`, optional `branch`, default commit message/title, `allowHighRisk=false` | Same PR payload as CLI, including `effects`. |

MCP input schemas reject additional properties. `dyknow_scan` preserves matching `failOn` codes, scan warnings, and the nonzero-domain outcome in a versioned tool error result rather than dropping the scan details.

## Commit and PR effect states

`dyknow.commit` and `dyknow.pr` include an `effects` object, validated by `DyknowOperationEffectsSchema`:

| Field | Values | Meaning |
|---|---|---|
| `localBranch` | `not_attempted`, `created`, `unknown` | Whether this operation created its local branch. |
| `localCommit` | `not_attempted`, `not_created`, `created`, `reused`, `unknown` | Whether a new local commit was attempted/created or an existing published commit was reused. |
| `localCommitHash` | string, when known | Short hash of the local commit. |
| `gitIndex` | `unchanged`, `updated`, `unknown` | Whether staging changed the local index. |
| `remoteBranch` | `not_attempted`, `pushed`, `unknown` | Whether the branch push was attempted and confirmed. |
| `pullRequest` | `not_attempted`, `opened`, `unknown` | Whether PR creation was attempted and confirmed. A failed external client call after invocation is `unknown`, not proof no PR was created. |
| `outputPaths[]` | repository-relative paths | Files written or attempted and therefore potentially affected; on failure this is not a rollback claim. |
| `auditEvents` | `commit`, `prPrepared`, `prOpened`: `not_written`, `written`, `unknown` | Known state of each audit append. |

The PR flow intentionally preserves its existing order: it creates the local review branch before invoking the commit service and its high-risk guard. A high-risk refusal therefore reports `localBranch: "created"`, `localCommit: "not_created"`, and no push/PR attempt. If the external PR command fails after a successful push, the report retains the confirmed pushed branch and reports the PR outcome as `unknown`. JSON mode does not bypass approval, high-risk, worktree, or publish guards.

## Validation

Run the contract and integration fixtures with `npm test`; run `npm run typecheck`, `npm run lint`, and `npm run build` before changing or publishing a contract. Version 1 payload schemas validate required fields while allowing additive command-specific properties; a breaking payload-shape change requires a new report version.
