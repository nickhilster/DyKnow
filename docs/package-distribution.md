---
title: DyKnow Local CLI and MCP Package Distribution
purpose: Record the installable package model, audit decision, and pre-publication gates.
audience: mixed
sources:
  - release-scope.md
  - ../.tracker/issues/DY-5.md
  - ../.tracker/issues/DY-10.md
  - ../package.json
  - ../packages/cli/package.json
  - ../packages/mcp-server/package.json
  - ../packages/vscode-extension/package.json
  - ../scripts/build-local-binary.mjs
  - ../scripts/packaged-install-smoke.mjs
  - ../.github/workflows/ci.yml
last_reviewed: 2026-12-14
confidence: high
---

## Status

The local release-preparation implementation uses two self-contained command packages: `@nickhilster/dyknow-cli` (`dyknow`) and `@nickhilster/dyknow-mcp-server` (`dyknow-mcp`). The active npm identity was verified as `nickhilster`; a read-only organization lookup reported that the `@dyknow` scope does not exist. The proposed package coordinates returned 404 in read-only registry lookups; this does not reserve them. No package or organization was created, and nothing was published.

## Artifact model

- Each user-facing workspace builds a Node 22-targeted ESM executable bundle from the repository source. Only modules reachable from each executable entrypoint are bundled; Node built-ins remain runtime-provided.
- The CLI's public bundle excludes the experimental Cloud `cloud-sync` command and service code. The source build keeps a separate `packages/cli/dist/dev-bin.js` for local prototype work; that file is excluded from the tarball. The published package manifests have no runtime dependencies and no workspace `file:` references.
- Internal workspaces (`app`, `core`, `cloud-shared`, `cloud-api`, `cloud-web`, and the deprecated VS Code extension) are marked private. Only the CLI and MCP workspaces are intended to be publishable.
- Each tarball allowlist is exactly `LICENSE`, `README.md`, `dist/bin.js`, and `package.json`. Generated declarations, source maps, TypeScript build metadata, repository state, and source trees are excluded.
- Package metadata declares Node.js `>=22.12.0`, `bin` names, repository metadata, and `prepack` build hooks. `esbuild` is a development dependency only; consumers install no runtime dependency graph.
- `npm run smoke:packed-install` creates tarballs in an isolated temporary directory, installs them offline into a clean consumer project, checks the package file allowlist and dependency metadata, then exercises the installed `dyknow` shim (`--help`, `init`, `scan`, `diff`, and a versioned `scan --json` report) plus the MCP initialize/tools-list handshake and versioned `dyknow_scan` tool result. It does not contact the npm registry or publish anything. CI runs this check on Linux, macOS, and Windows.

## Dependency-audit decision

On 2026-12-13, `npm audit` against stable `@vscode/vsce` 4.1.1 reported two moderate `minimatch` advisories: `GHSA-g3hv-75wg-m249` and `GHSA-c859-jr93-m5j4`. npm's proposed automatic fix was a semver-major downgrade of `@vscode/vsce`; the available `next` tag was a prerelease. The VS Code extension is deprecated and VSIX/Marketplace distribution is out of scope for Local 0.1, so the safer strategy was to remove the VSIX packager dependency and its active npm package/acceptance commands while retaining the extension source build. The audit threshold was not weakened, no advisory was allowlisted, and no prerelease or transitive override was introduced. After refreshing the lockfile, `npm audit` reported zero vulnerabilities.

Historical Phase 2 acceptance reports remain as dated records; they do not make the deprecated extension a supported or distributable Local 0.1 surface.

## Registry and publication gates

- The exact local names are `@nickhilster/dyknow-cli` and `@nickhilster/dyknow-mcp-server`, under the verified personal account scope. Their availability and publish permission must still be checked at publication time; a registry 404 does not reserve a name.
- Before publication, recheck that the selected package names remain available and the account has publish permission; configure protected publishing credentials or trusted publishing, and obtain explicit release authorization. No package claim, organization creation, registry write, GitHub release, marketplace submission, or announcement has happened.
- Release publication remains gated on the release-scope checklist and final integrated dogfood (DY-21); the offline package smoke is not a real-client support receipt.
- The public `@nickhilster/dyknow-cli` bundle excludes `dyknow cloud-sync` and its service code. The source checkout retains it only in `packages/cli/dist/dev-bin.js` for local Cloud prototype experiments; the dev binary is excluded from the tarball allowlist. The packaged smoke verifies the `cloud-sync` command name and Cloud service-code markers are absent from the public bundle, while the source-only developer binary retains the prototype command. Do not deploy the Cloud prototype.
- ChatGPT web remains a separate remote/tunnel architecture and operations decision. No remote service or production endpoint was created.

## Verification record

The local verification command sequence is:

```bash
npm ci
npm audit --audit-level=high
npm run lint
npm test
npm run build
npm run smoke:quickstart
npm run smoke:packed-install
```

The initial PR #13 head `56b7edf` failed only macOS Node 22 in the packed-consumer smoke: npm canonicalized the temporary prefix (`/var` to `/private/var`) while the tarball references retained the lexical path. The smoke now canonicalizes its temporary root. At PR head `291dc7eb1d610c81fcc1b96b27578cec90b38cde`, all five checks passed: Commit Lint, macOS Node 22, Ubuntu Node 22 and 24, and Windows Node 22. This records the first clean cross-platform run after the path fix; the result is tied to that exact head.

On 2026-12-14, local verification passed `npm run lint`, `npm test` (30 files, 229 tests), `npm run build`, `npm run smoke:quickstart`, `npm run smoke:packed-install`, and `npm audit --audit-level=high` (zero findings). The packed-consumer smoke installed both personal-scope candidate tarballs, confirmed that the `cloud-sync` command name and Cloud service-code markers are absent from the public CLI bundle, and verified the source-only developer binary retains the prototype command. The clean `npm ci` was run on 2026-12-13; local npm policy skipped postinstall scripts for Biome and esbuild, but the subsequent build and checks passed.
