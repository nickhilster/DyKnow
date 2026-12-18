import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runCli } from "../src/index.js";

const execFileAsync = promisify(execFile);

function parseSingleJsonLine(lines: string[]) {
  expect(lines).toHaveLength(1);
  return JSON.parse(lines[0] ?? "{}");
}

async function runGit(cwd: string, args: string[]) {
  await execFileAsync("git", args, { cwd, encoding: "utf8" });
}

describe("DyKnow CLI JSON contracts", () => {
  let cwd: string;
  let stdout: string[];
  let stderr: string[];

  beforeEach(async () => {
    cwd = await mkdtemp(join(tmpdir(), "dyknow-json-contract-"));
    stdout = [];
    stderr = [];
    await writeFile(join(cwd, "README.md"), "# Contract fixture\n", "utf8");
    await runGit(cwd, ["init", "--quiet"]);
    await runGit(cwd, ["branch", "-M", "main"]);
    await runGit(cwd, ["config", "user.name", "DyKnow Test"]);
    await runGit(cwd, ["config", "user.email", "dyknow@example.com"]);
    await runGit(cwd, ["add", "README.md"]);
    await runGit(cwd, ["commit", "--quiet", "-m", "test: baseline"]);
  });

  afterEach(async () => {
    await rm(cwd, { recursive: true, force: true });
  });

  it("emits a versioned init report without mixing human text into stdout", async () => {
    const code = await runCli(["init", "--project-name", "Fixture", "--json"], {
      cwd,
      stdout: (message) => stdout.push(message),
      stderr: (message) => stderr.push(message),
    });
    const report = parseSingleJsonLine(stdout);

    expect(code).toBe(0);
    expect(stderr).toEqual([]);
    expect(report).toMatchObject({
      contract: "dyknow.init",
      reportVersion: 1,
      repository: { path: cwd, name: expect.any(String) },
      ok: true,
      warnings: [],
      errors: [],
      created: ["dyknow.config.json", "dyknow.config.schema.json"],
      stackProfile: expect.any(String),
      redirected: [],
    });
  });

  it("emits versioned reports across the read, review, log, status, and monitor flow", async () => {
    const runJson = async (args: string[]) => {
      stdout.length = 0;
      stderr.length = 0;
      const code = await runCli([...args, "--json"], {
        cwd,
        stdout: (message) => stdout.push(message),
        stderr: (message) => stderr.push(message),
      });
      return { code, report: parseSingleJsonLine(stdout) };
    };

    const init = await runJson(["init", "--project-name", "Fixture"]);
    expect(init.code).toBe(0);
    expect(init.report.contract).toBe("dyknow.init");

    const scan = await runJson(["scan"]);
    expect(scan.code).toBe(0);
    expect(scan.report.contract).toBe("dyknow.scan");

    await writeFile(
      join(cwd, "README.md"),
      "# Contract fixture\n\nUpdated source content.\n",
      "utf8",
    );

    const diff = await runJson(["diff"]);
    expect(diff.code).toBe(0);
    expect(diff.report).toMatchObject({
      contract: "dyknow.diff",
      reportVersion: 1,
      ok: true,
      summary: { changedFiles: 1 },
      affectedPages: expect.arrayContaining(["product-overview"]),
    });

    const update = await runJson(["update"]);
    expect(update.code).toBe(0);
    expect(update.report).toMatchObject({
      contract: "dyknow.update",
      reportVersion: 1,
      ok: true,
      providerId: "local",
      proposalStates: expect.arrayContaining([
        expect.objectContaining({
          pageId: "product-overview",
          reviewState: "Needs review",
          draftKind: "stub",
        }),
      ]),
    });

    const proposalList = await runJson(["review"]);
    expect(proposalList.code).toBe(0);
    expect(proposalList.report).toMatchObject({
      contract: "dyknow.list_proposals",
      reportVersion: 1,
      ok: true,
      summary: { total: expect.any(Number), matching: expect.any(Number) },
      proposals: expect.arrayContaining([
        expect.objectContaining({ pageId: "product-overview" }),
      ]),
    });

    const review = await runJson([
      "review",
      "--approve",
      "--page",
      "product-overview",
    ]);
    expect(review.code).toBe(0);
    expect(review.report).toMatchObject({
      contract: "dyknow.review",
      reportVersion: 1,
      ok: true,
      decision: "Approved",
      updatedProposals: 1,
    });

    const log = await runJson(["log"]);
    expect(log.code).toBe(0);
    expect(log.report).toMatchObject({
      contract: "dyknow.log",
      reportVersion: 1,
      ok: true,
      entries: expect.arrayContaining([
        expect.objectContaining({ action: "review:approve" }),
      ]),
    });

    const status = await runJson(["status", "--output", "status.html"]);
    expect(status.code).toBe(0);
    expect(status.report).toMatchObject({
      contract: "dyknow.status",
      reportVersion: 1,
      ok: true,
      outputPath: "status.html",
      repoState: expect.any(Object),
      proposalSummary: expect.any(Object),
      auditSummary: expect.any(Object),
      outputRegistered: expect.any(Boolean),
    });

    const monitor = await runJson(["monitor", "config"]);
    expect(monitor.code).toBe(0);
    expect(monitor.report).toMatchObject({
      contract: "dyknow.monitor",
      reportVersion: 1,
      ok: true,
      action: "config",
      monitoring: expect.any(Object),
    });
  });

  it("rejects interactive JSON flows before requesting input", async () => {
    const prompt = vi.fn(async () => "");
    const initCode = await runCli(["init", "--interactive", "--json"], {
      cwd,
      prompt,
      stdout: (message) => stdout.push(message),
      stderr: (message) => stderr.push(message),
    });
    const initReport = parseSingleJsonLine(stdout);

    expect(initCode).toBe(1);
    expect(stderr).toEqual([]);
    expect(initReport).toMatchObject({
      contract: "dyknow.init",
      reportVersion: 1,
      ok: false,
      errors: [
        { message: expect.stringContaining("cannot be combined with --json") },
      ],
    });
    expect(prompt).not.toHaveBeenCalled();

    stdout.length = 0;
    stderr.length = 0;
    const reviewCode = await runCli(["review", "--editor", "--json"], {
      cwd,
      prompt,
      stdout: (message) => stdout.push(message),
      stderr: (message) => stderr.push(message),
    });
    const reviewReport = parseSingleJsonLine(stdout);

    expect(reviewCode).toBe(1);
    expect(stderr).toEqual([]);
    expect(reviewReport).toMatchObject({
      contract: "dyknow.list_proposals",
      reportVersion: 1,
      ok: false,
      errors: [
        { message: expect.stringContaining("cannot be combined with --json") },
      ],
    });
    expect(prompt).not.toHaveBeenCalled();
  });

  it("emits scan success details and argument failures as JSON", async () => {
    await runCli(["init", "--project-name", "Fixture"], { cwd });
    stdout.length = 0;
    stderr.length = 0;

    const code = await runCli(["scan", "--json"], {
      cwd,
      stdout: (message) => stdout.push(message),
      stderr: (message) => stderr.push(message),
    });
    const report = parseSingleJsonLine(stdout);

    expect(code).toBe(0);
    expect(stderr).toEqual([]);
    expect(report).toMatchObject({
      contract: "dyknow.scan",
      reportVersion: 1,
      ok: true,
      filesScanned: expect.any(Number),
      configPath: "dyknow.config.json",
      outputPath: "docs/dyknow/.state/repo-map.json",
      warnings: [],
      errors: [],
    });

    stdout.length = 0;
    stderr.length = 0;
    const failedCode = await runCli(["scan", "--json", "--unknown-option"], {
      cwd,
      stdout: (message) => stdout.push(message),
      stderr: (message) => stderr.push(message),
    });
    const failure = parseSingleJsonLine(stdout);

    expect(failedCode).toBe(1);
    expect(stderr).toEqual([]);
    expect(failure).toMatchObject({
      contract: "dyknow.scan",
      reportVersion: 1,
      ok: false,
      errors: [{ code: expect.any(String), message: expect.any(String) }],
    });
  });
});
