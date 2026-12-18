#!/usr/bin/env node
// Packs the published CLI/MCP workspaces and exercises them outside the repo.

import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const npmExecPath = process.env.npm_execpath;
// npm canonicalizes temp prefixes on macOS (for example, /var to /private/var).
const tempRoot = realpathSync(
  mkdtempSync(join(tmpdir(), "dyknow-package-smoke-")),
);
const packDir = join(tempRoot, "packs");
const consumerDir = join(tempRoot, "consumer");
const fixtureDir = join(consumerDir, "fixture");

if (!npmExecPath) {
  throw new Error("Run this smoke test via npm so npm_execpath is available.");
}

function readManifest(workspacePath) {
  return JSON.parse(
    readFileSync(join(repoRoot, workspacePath, "package.json"), "utf8"),
  );
}

function runNpm(args, cwd) {
  return execFileSync(process.execPath, [npmExecPath, ...args], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function run(command, args, cwd) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function tarballFilename(manifest) {
  const unscopedName = manifest.name.replace(/^@/u, "").replace("/", "-");
  return `${unscopedName}-${manifest.version}.tgz`;
}

function verifyPackedContents(workspace) {
  const output = runNpm(
    [
      "pack",
      "--dry-run",
      "--json",
      "--ignore-scripts",
      "--workspace",
      workspace,
    ],
    repoRoot,
  );
  const [packResult] = JSON.parse(output);
  const actualFiles = packResult.files.map((file) => file.path).sort();
  const expectedFiles = ["LICENSE", "README.md", "dist/bin.js", "package.json"];

  if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
    throw new Error(
      `${workspace} tarball contents differ from the allowlist: ${actualFiles.join(", ")}`,
    );
  }
  if (packResult.bundled?.length) {
    throw new Error(
      `${workspace} tarball unexpectedly contains bundled packages.`,
    );
  }
  console.log(
    `${workspace} tarball contents passed (${actualFiles.length} files).`,
  );
}

async function checkMcpHandshake(mcpEntry) {
  const child = spawn(process.execPath, [mcpEntry], {
    cwd: fixtureDir,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let output = "";
  let errorOutput = "";

  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    errorOutput += chunk;
  });

  for (const message of [
    {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "package-smoke", version: "0.0.0" },
      },
    },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "dyknow_scan", arguments: {} },
    },
  ]) {
    child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  try {
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      const completeLines = output.split("\n").slice(0, -1).filter(Boolean);
      const responses = completeLines.map((line) => JSON.parse(line));
      const toolsList = responses.find((response) => response.id === 2);
      const scanCall = responses.find((response) => response.id === 3);

      if (toolsList && scanCall) {
        const count = toolsList.result?.tools?.length ?? 0;
        if (count !== 10) {
          throw new Error(`Expected 10 MCP tools, received ${count}.`);
        }
        const report = scanCall.result?.structuredContent;
        if (
          scanCall.result?.isError ||
          report?.contract !== "dyknow.scan" ||
          report.reportVersion !== 1 ||
          report.ok !== true ||
          !Array.isArray(report.warnings) ||
          !Array.isArray(report.errors)
        ) {
          throw new Error(
            "Installed MCP scan did not return the versioned DyKnow scan contract.",
          );
        }
        console.log(
          `Installed MCP handshake and scan contract passed (${count} tools).`,
        );
        return;
      }

      await new Promise((done) => setTimeout(done, 100));
    }

    throw new Error(
      `Installed MCP server did not answer tools/list. stderr: ${errorOutput}`,
    );
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((done) => child.once("exit", done));
      child.kill();
      await exited;
    }
  }
}

try {
  mkdirSync(packDir, { recursive: true });
  mkdirSync(consumerDir, { recursive: true });
  mkdirSync(fixtureDir, { recursive: true });

  const cliManifest = readManifest("packages/cli");
  const mcpManifest = readManifest("packages/mcp-server");
  const installedPackagePath = (packageName, ...segments) =>
    join(consumerDir, "node_modules", ...packageName.split("/"), ...segments);

  for (const workspace of ["packages/cli", "packages/mcp-server"]) {
    const output = runNpm(
      ["pack", "--workspace", workspace, "--pack-destination", packDir],
      repoRoot,
    );
    console.log(`Packed ${workspace}: ${output.split("\n").at(-1)}`);
    verifyPackedContents(workspace);
  }

  const cliTarball = join(packDir, tarballFilename(cliManifest));
  const mcpTarball = join(packDir, tarballFilename(mcpManifest));
  if (!existsSync(cliTarball) || !existsSync(mcpTarball)) {
    throw new Error("npm pack did not create both expected tarballs.");
  }

  const devCliEntry = join(repoRoot, "packages", "cli", "dist", "dev-bin.js");
  const devCliHelp = run(process.execPath, [devCliEntry, "--help"], repoRoot);
  if (!devCliHelp.includes("dyknow cloud-sync")) {
    throw new Error("The source-only Cloud prototype CLI lost cloud-sync.");
  }
  console.log("Source-only Cloud prototype command remains available.");

  writeFileSync(
    join(consumerDir, "package.json"),
    `${JSON.stringify(
      {
        name: "dyknow-packaged-consumer-smoke",
        version: "0.0.0",
        private: true,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  runNpm(
    [
      "install",
      "--offline",
      "--ignore-scripts",
      "--package-lock=false",
      "--prefix",
      consumerDir,
      cliTarball,
      mcpTarball,
    ],
    repoRoot,
  );
  runNpm(["ls", "--all", "--prefix", consumerDir], repoRoot);

  for (const packageName of [cliManifest.name, mcpManifest.name]) {
    const packagePath = installedPackagePath(packageName, "package.json");
    const installedManifest = JSON.parse(readFileSync(packagePath, "utf8"));
    if (installedManifest.name !== packageName) {
      throw new Error(`Installed package name mismatch for ${packageName}.`);
    }
    const runtimeDependencies = {
      ...installedManifest.dependencies,
      ...installedManifest.optionalDependencies,
      ...installedManifest.peerDependencies,
    };
    if (Object.keys(runtimeDependencies).length > 0) {
      throw new Error(
        `${installedManifest.name} has undeclared bundled runtime dependencies.`,
      );
    }
    if (JSON.stringify(installedManifest).includes("file:")) {
      throw new Error(
        `${installedManifest.name} still contains a file: dependency reference.`,
      );
    }
    if (
      Object.keys(installedManifest.devDependencies ?? {}).some((name) =>
        name.startsWith("@dyknow/"),
      )
    ) {
      throw new Error(
        `${installedManifest.name} exposes an internal workspace dev dependency.`,
      );
    }
  }

  const cliEntry = installedPackagePath(cliManifest.name, "dist", "bin.js");
  const mcpEntry = installedPackagePath(mcpManifest.name, "dist", "bin.js");
  const cliBin = ["dyknow", "dyknow.cmd", "dyknow.ps1"]
    .map((name) => join(consumerDir, "node_modules", ".bin", name))
    .find(existsSync);
  const mcpBin = ["dyknow-mcp", "dyknow-mcp.cmd", "dyknow-mcp.ps1"]
    .map((name) => join(consumerDir, "node_modules", ".bin", name))
    .find(existsSync);
  if (!existsSync(cliEntry) || !existsSync(mcpEntry) || !cliBin || !mcpBin) {
    throw new Error(
      "Installed package binary entrypoint or npm bin shim is missing.",
    );
  }
  const cliBundle = readFileSync(cliEntry, "utf8");
  if (
    [
      "cloud-sync",
      "createCloudSyncResult",
      "resolveCloudSyncOptions",
      "Synced ",
    ].some((marker) => cliBundle.includes(marker))
  ) {
    throw new Error(
      "The Local release CLI bundle still contains Cloud sync code.",
    );
  }

  const runInstalledCli = (args) =>
    process.platform === "win32"
      ? runNpm(
          [
            "exec",
            "--offline",
            "--prefix",
            consumerDir,
            "--",
            "dyknow",
            ...args,
          ],
          fixtureDir,
        )
      : run(cliBin, args, fixtureDir);

  const help = runInstalledCli(["--help"]);
  if (!help.includes("DyKnow Local CLI") || !help.includes("dyknow init")) {
    throw new Error("Installed dyknow --help did not list the CLI commands.");
  }
  if (help.includes("cloud-sync")) {
    throw new Error("The Local release CLI must not expose cloud-sync.");
  }
  try {
    runInstalledCli(["cloud-sync", "--api"]);
    throw new Error("The Local release CLI unexpectedly accepted cloud-sync.");
  } catch (error) {
    const output = `${error.stdout?.toString() ?? ""}\n${error.stderr?.toString() ?? ""}`;
    if (!output.includes("Unknown command: cloud-sync")) {
      throw new Error(
        `Expected cloud-sync to be unavailable, received: ${output.trim()}`,
      );
    }
  }
  console.log("Installed CLI --help and Local-only command boundary passed.");

  run("git", ["init", "--quiet"], fixtureDir);
  run("git", ["config", "user.name", "DyKnow Package Smoke"], fixtureDir);
  run("git", ["config", "user.email", "package-smoke@example.com"], fixtureDir);
  writeFileSync(join(fixtureDir, "README.md"), "# Package fixture\n", "utf8");
  run("git", ["add", "README.md"], fixtureDir);
  run("git", ["commit", "--quiet", "-m", "init"], fixtureDir);

  for (const args of [["init"], ["scan"], ["diff"]]) {
    const result = runInstalledCli(args);
    console.log(`Installed dyknow ${args[0]} passed: ${result.split("\n")[0]}`);
  }

  const scanReport = JSON.parse(runInstalledCli(["scan", "--json"]));
  if (
    scanReport.contract !== "dyknow.scan" ||
    scanReport.reportVersion !== 1 ||
    scanReport.ok !== true ||
    !Array.isArray(scanReport.warnings) ||
    !Array.isArray(scanReport.errors)
  ) {
    throw new Error(
      "Installed CLI scan did not return the versioned JSON contract.",
    );
  }
  console.log("Installed CLI --json scan contract passed.");

  await checkMcpHandshake(mcpEntry);
  console.log("Packaged consumer smoke test passed.");
} catch (error) {
  console.error("Packaged consumer smoke test failed.");
  if (error.stdout) console.error(error.stdout.toString());
  if (error.stderr) console.error(error.stderr.toString());
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  rmSync(tempRoot, { recursive: true, force: true, maxRetries: 5 });
}
