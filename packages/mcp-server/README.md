# DyKnow Local MCP Server

The `@nickhilster/dyknow-mcp-server` package provides the `dyknow-mcp` stdio server. It exposes the DyKnow Local workflow to an MCP-capable host and operates on the repository selected as the host process's working directory.

## Requirements

- Node.js 22.12 or newer
- A repository containing `dyknow.config.json` for configured scans and updates

## Host configuration

Configure the host to start `dyknow-mcp` with the target repository as its working directory. Keep the server on local stdio; this package does not provide a hosted or remote MCP endpoint.

For supported-host status and install examples, see the DyKnow repository README and `docs/release-scope.md`.
