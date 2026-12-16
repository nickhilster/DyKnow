# DyKnow Local CLI

The `@nickhilster/dyknow-cli` package provides the `dyknow` command for scanning a repository, finding affected knowledge pages, drafting changes for human review, and publishing only approved updates.

## Requirements

- Node.js 22.12 or newer
- Git for repository workflows

## Commands

```bash
dyknow --help
dyknow init
dyknow scan
dyknow diff
dyknow update
dyknow review --interactive
dyknow status
```

The public Local CLI package intentionally excludes the experimental Cloud `cloud-sync` command. That bridge is available only from the source checkout's developer binary and is not a supported Local 0.1 capability.

The default local drafting mode uses built-in placeholder drafts and requires no API key. A connected model provider can receive the selected prompt and source content; review the repository's trust and security guidance before enabling one.

For install and workflow details, see the DyKnow repository README and `docs/setup-guide.md`.
