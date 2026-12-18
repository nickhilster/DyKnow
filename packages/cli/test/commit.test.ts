import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { describe, expect, it } from "vitest";

import {
  AuditLogEntrySchema,
  DEFAULT_UPDATE_OUTPUT_PATH,
  DYKNOW_CONFIG_SCHEMA_FILE_NAME,
  UpdateDraftBatchSchema,
} from "@dyknow/core";

import { runCli } from "../src/index.js";

const execFileAsync = promisify(execFile);

async function runGit(cwd: string, args: readonly string[]) {
  const result = await execFileAsync("git", [...args], {
    cwd,
    encoding: "utf8",
  });

  return result.stdout.trim();
}

describe("dyknow commit", () => {
  it("applies approved proposals and creates a git commit", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-commit-"));

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(
      join(root, "docs", "product-overview.md"),
      "# Product Overview\n\nOld content.\n",
      "utf8",
    );
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await writeFile(
      join(root, "dyknow.config.json"),
      `${JSON.stringify(
        {
          $schema: "./dyknow.config.schema.json",
          projectName: "Fixture",
          mode: "local-only",
          allowedSources: ["README.md", "docs/**"],
          ignoredSources: [],
          pages: [
            {
              id: "product-overview",
              title: "Product Overview",
              outputPath: "docs/product-overview.md",
              audience: "mixed",
              sources: ["README.md"],
              reviewRules: {
                approvalRequired: true,
              },
            },
          ],
          approvalRequired: true,
          llmProvider: "local",
          publishTargets: [],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);
    await writeFile(
      join(root, DEFAULT_UPDATE_OUTPUT_PATH),
      `${JSON.stringify(
        {
          draftedAt: "2026-05-23T18:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          repoDiffPath: "docs/dyknow/.state/repo-diff.json",
          outputPath: DEFAULT_UPDATE_OUTPUT_PATH,
          providerId: "local",
          drafts: [
            {
              affectedPage: {
                pageId: "product-overview",
                outputPath: "docs/product-overview.md",
                matchedSourcePaths: ["README.md"],
                reasons: ["changed-file"],
              },
              proposal: {
                pageId: "product-overview",
                summary: "Summary",
                why: "Why",
                sources: ["README.md"],
                proposedText: "# Product Overview\n\nApproved content.",
                confidence: "low",
                risk: "medium",
                reviewState: "Approved",
                requiresHumanReview: true,
              },
            },
          ],
          summary: {
            affectedPages: 1,
            draftedProposals: 1,
          },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    const stdout: string[] = [];
    const stderr: string[] = [];
    const exitCode = await runCli(["commit", "--json"], {
      cwd: root,
      stdout: (message) => {
        stdout.push(message);
      },
      stderr: (message) => {
        stderr.push(message);
      },
    });
    const pageText = await readFile(
      join(root, "docs", "product-overview.md"),
      "utf8",
    );
    const batchText = await readFile(
      join(root, DEFAULT_UPDATE_OUTPUT_PATH),
      "utf8",
    );
    const auditText = await readFile(
      join(root, "docs", "dyknow", ".state", "audit-log.jsonl"),
      "utf8",
    );
    const batch = UpdateDraftBatchSchema.parse(JSON.parse(batchText));
    const auditEntries = auditText
      .trim()
      .split(/\r?\n/u)
      .map((line) => AuditLogEntrySchema.parse(JSON.parse(line)));
    const commitSubject = await runGit(root, ["log", "-1", "--pretty=%s"]);
    const status = await runGit(root, ["status", "--short"]);
    expect(stdout).toHaveLength(1);
    const report = JSON.parse(stdout[0] ?? "{}");

    expect(exitCode).toBe(0);
    expect(stderr).toEqual([]);
    expect(report).toMatchObject({
      contract: "dyknow.commit",
      reportVersion: 1,
      ok: true,
      inputPath: DEFAULT_UPDATE_OUTPUT_PATH,
      commitHash: expect.any(String),
      publishedProposals: 1,
      outputPaths: ["docs/product-overview.md"],
      effects: {
        localBranch: "not_attempted",
        localCommit: "created",
        gitIndex: "updated",
        remoteBranch: "not_attempted",
        pullRequest: "not_attempted",
        outputPaths: expect.arrayContaining([
          "docs/product-overview.md",
          DEFAULT_UPDATE_OUTPUT_PATH,
          "docs/dyknow/.state/audit-log.jsonl",
        ]),
        auditEvents: {
          commit: "written",
          prPrepared: "not_written",
          prOpened: "not_written",
        },
      },
    });
    expect(report.effects.localCommitHash).toBe(report.commitHash);
    expect(pageText).toContain("Approved content.");
    expect(batch.drafts[0]?.proposal.reviewState).toBe("Published");
    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]?.action).toBe("publish:commit");
    expect(auditEntries[0]?.outputsAffected).toContain(
      "docs/product-overview.md",
    );
    expect(auditEntries[0]?.outputsAffected).toContain(
      DEFAULT_UPDATE_OUTPUT_PATH,
    );
    expect(commitSubject).toBe("docs: apply approved dyknow updates");
    expect(status).toBe("");
  }, 15000);

  it("requires at least one approved proposal", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-commit-"));
    const stderr: string[] = [];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);
    await writeFile(
      join(root, DEFAULT_UPDATE_OUTPUT_PATH),
      `${JSON.stringify(
        {
          draftedAt: "2026-05-23T18:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          repoDiffPath: "docs/dyknow/.state/repo-diff.json",
          outputPath: DEFAULT_UPDATE_OUTPUT_PATH,
          providerId: "local",
          drafts: [],
          summary: {
            affectedPages: 0,
            draftedProposals: 0,
          },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    const exitCode = await runCli(["commit"], {
      cwd: root,
      stderr: (message) => {
        stderr.push(message);
      },
    });

    expect(exitCode).toBe(1);
    expect(stderr[0]).toContain("Run dyknow review --approve first");
  }, 15000);

  it("fails closed before writing when an output path collides by case", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-commit-case-collision-"));
    const stderr: string[] = [];
    const existingText = "# Hand-maintained architecture\n";

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await writeFile(
      join(root, "docs", "ARCHITECTURE.md"),
      existingText,
      "utf8",
    );
    await writeFile(
      join(root, "dyknow.config.json"),
      `${JSON.stringify(
        {
          $schema: "./dyknow.config.schema.json",
          projectName: "Fixture",
          mode: "local-only",
          allowedSources: ["README.md", "docs/**"],
          ignoredSources: [],
          pages: [
            {
              id: "product-overview",
              title: "Product Overview",
              outputPath: "docs/product-overview.md",
              audience: "mixed",
              sources: ["README.md"],
              reviewRules: { approvalRequired: true },
            },
            {
              id: "architecture",
              title: "Architecture",
              outputPath: "docs/architecture.md",
              audience: "mixed",
              sources: ["README.md"],
              reviewRules: { approvalRequired: true },
            },
          ],
          approvalRequired: true,
          llmProvider: "local",
          publishTargets: [],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);
    await writeFile(
      join(root, DEFAULT_UPDATE_OUTPUT_PATH),
      `${JSON.stringify(
        {
          draftedAt: "2026-05-23T18:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          repoDiffPath: "docs/dyknow/.state/repo-diff.json",
          outputPath: DEFAULT_UPDATE_OUTPUT_PATH,
          providerId: "local",
          drafts: [
            {
              affectedPage: {
                pageId: "product-overview",
                outputPath: "docs/product-overview.md",
                matchedSourcePaths: ["README.md"],
                reasons: ["changed-file"],
              },
              proposal: {
                pageId: "product-overview",
                summary: "Summary",
                why: "Why",
                sources: ["README.md"],
                proposedText: "# Product Overview\n\nGenerated content.",
                confidence: "low",
                risk: "medium",
                reviewState: "Approved",
                requiresHumanReview: true,
              },
            },
            {
              affectedPage: {
                pageId: "architecture",
                outputPath: "docs/architecture.md",
                matchedSourcePaths: ["README.md"],
                reasons: ["changed-file"],
              },
              proposal: {
                pageId: "architecture",
                summary: "Summary",
                why: "Why",
                sources: ["README.md"],
                proposedText: "# Architecture\n\nGenerated content.",
                confidence: "low",
                risk: "medium",
                reviewState: "Approved",
                requiresHumanReview: true,
              },
            },
          ],
          summary: { affectedPages: 2, draftedProposals: 2 },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    const docsEntriesBeforeCommit = (await readdir(join(root, "docs"))).sort();
    const exitCode = await runCli(["commit"], {
      cwd: root,
      stderr: (message) => stderr.push(message),
    });
    const headSubject = await runGit(root, ["log", "-1", "--pretty=%s"]);
    const proposals = JSON.parse(
      await readFile(join(root, DEFAULT_UPDATE_OUTPUT_PATH), "utf8"),
    ) as { drafts: { proposal: { reviewState: string } }[] };

    expect(exitCode).toBe(1);
    expect(stderr.join("\n")).toContain("case-insensitive");
    expect(await readFile(join(root, "docs", "ARCHITECTURE.md"), "utf8")).toBe(
      existingText,
    );
    expect((await readdir(join(root, "docs"))).sort()).toEqual(
      docsEntriesBeforeCommit,
    );
    expect(proposals.drafts.map((draft) => draft.proposal.reviewState)).toEqual(
      ["Approved", "Approved"],
    );
    await expect(
      readFile(join(root, "docs", "product-overview.md"), "utf8"),
    ).rejects.toMatchObject({ code: "ENOENT" });
    expect(headSubject).toBe("chore: initial fixture");
  }, 15000);

  it("rejects approved proposals whose output path does not match the configured page", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-commit-"));
    const stderr: string[] = [];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(
      join(root, "docs", "product-overview.md"),
      "# Product Overview\n\nOld content.\n",
      "utf8",
    );
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await writeFile(
      join(root, "dyknow.config.json"),
      `${JSON.stringify(
        {
          $schema: "./dyknow.config.schema.json",
          projectName: "Fixture",
          mode: "local-only",
          allowedSources: ["README.md", "docs/**"],
          ignoredSources: [],
          pages: [
            {
              id: "product-overview",
              title: "Product Overview",
              outputPath: "docs/product-overview.md",
              audience: "mixed",
              sources: ["README.md"],
              reviewRules: {
                approvalRequired: true,
              },
            },
          ],
          approvalRequired: true,
          llmProvider: "local",
          publishTargets: [],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);
    await writeFile(
      join(root, DEFAULT_UPDATE_OUTPUT_PATH),
      `${JSON.stringify(
        {
          draftedAt: "2026-05-23T18:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          repoDiffPath: "docs/dyknow/.state/repo-diff.json",
          outputPath: DEFAULT_UPDATE_OUTPUT_PATH,
          providerId: "local",
          drafts: [
            {
              affectedPage: {
                pageId: "product-overview",
                outputPath: "README.md",
                matchedSourcePaths: ["README.md"],
                reasons: ["changed-file"],
              },
              proposal: {
                pageId: "product-overview",
                summary: "Summary",
                why: "Why",
                sources: ["README.md"],
                proposedText: "Overwritten content.",
                confidence: "low",
                risk: "medium",
                reviewState: "Approved",
                requiresHumanReview: true,
              },
            },
          ],
          summary: {
            affectedPages: 1,
            draftedProposals: 1,
          },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    const exitCode = await runCli(["commit"], {
      cwd: root,
      stderr: (message) => {
        stderr.push(message);
      },
    });
    const readmeText = await readFile(join(root, "README.md"), "utf8");
    const headSubject = await runGit(root, ["log", "-1", "--pretty=%s"]);

    expect(exitCode).toBe(1);
    expect(stderr[0]).toContain("does not match the configured output path");
    expect(readmeText).toBe("# Fixture\n");
    expect(headSubject).toBe("chore: initial fixture");
  }, 15000);

  it("requires an explicit flag before publishing high-risk approved proposals", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-commit-"));
    const stdout: string[] = [];
    const stderr: string[] = [];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(
      join(root, "docs", "product-overview.md"),
      "# Product Overview\n\nOld content.\n",
      "utf8",
    );
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await writeFile(
      join(root, "dyknow.config.json"),
      `${JSON.stringify(
        {
          $schema: "./dyknow.config.schema.json",
          projectName: "Fixture",
          mode: "local-only",
          allowedSources: ["README.md", "docs/**"],
          ignoredSources: [],
          pages: [
            {
              id: "product-overview",
              title: "Product Overview",
              outputPath: "docs/product-overview.md",
              audience: "mixed",
              sources: ["README.md"],
              reviewRules: {
                approvalRequired: true,
              },
            },
          ],
          approvalRequired: true,
          llmProvider: "local",
          publishTargets: [],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);
    await writeFile(
      join(root, DEFAULT_UPDATE_OUTPUT_PATH),
      `${JSON.stringify(
        {
          draftedAt: "2026-05-23T18:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          repoDiffPath: "docs/dyknow/.state/repo-diff.json",
          outputPath: DEFAULT_UPDATE_OUTPUT_PATH,
          providerId: "local",
          drafts: [
            {
              affectedPage: {
                pageId: "product-overview",
                outputPath: "docs/product-overview.md",
                matchedSourcePaths: ["README.md"],
                reasons: ["changed-file"],
              },
              proposal: {
                pageId: "product-overview",
                summary: "Summary",
                why: "Why",
                sources: ["README.md"],
                proposedText: "# Product Overview\n\nApproved content.",
                confidence: "medium",
                risk: "high",
                reviewState: "Approved",
                requiresHumanReview: true,
              },
            },
          ],
          summary: {
            affectedPages: 1,
            draftedProposals: 1,
          },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    const exitCode = await runCli(["commit", "--json"], {
      cwd: root,
      stdout: (message) => {
        stdout.push(message);
      },
      stderr: (message) => {
        stderr.push(message);
      },
    });
    const report = JSON.parse(stdout[0] ?? "{}");

    expect(exitCode).toBe(1);
    expect(stderr).toEqual([]);
    expect(stdout).toHaveLength(1);
    expect(report).toMatchObject({
      contract: "dyknow.commit",
      reportVersion: 1,
      ok: false,
      errors: [
        {
          code: "high_risk_requires_override",
          message: expect.stringContaining("--allow-high-risk"),
        },
      ],
      effects: {
        localBranch: "not_attempted",
        localCommit: "not_created",
        gitIndex: "unchanged",
        remoteBranch: "not_attempted",
        pullRequest: "not_attempted",
        outputPaths: [],
        auditEvents: {
          commit: "not_written",
          prPrepared: "not_written",
          prOpened: "not_written",
        },
      },
    });
    expect(report.errors[0].message).toContain("product-overview");
  }, 15000);

  it("keeps a custom status report out of an approved commit", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-commit-"));
    const outputPath = "custom-status.html";
    const statusArgs = ["status", "--output", outputPath];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await writeFile(
      join(root, "dyknow.config.json"),
      `${JSON.stringify(
        {
          $schema: `./${DYKNOW_CONFIG_SCHEMA_FILE_NAME}`,
          projectName: "Fixture",
          mode: "local-only",
          allowedSources: ["README.md", "docs/**"],
          ignoredSources: [],
          pages: [
            {
              id: "product-overview",
              title: "Product Overview",
              outputPath: "docs/dyknow/product-overview.md",
              audience: "mixed",
              sources: ["README.md"],
              reviewRules: {
                approvalRequired: true,
              },
            },
          ],
          approvalRequired: true,
          llmProvider: "local",
          publishTargets: [],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "README.md"]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);
    await writeFile(join(root, DYKNOW_CONFIG_SCHEMA_FILE_NAME), "{}\n", "utf8");
    await writeFile(
      join(root, "docs", "dyknow", ".state", "repo-map.json"),
      '{\n  "files": []\n}\n',
      "utf8",
    );
    await writeFile(
      join(root, "docs", "dyknow", ".state", "repo-diff.json"),
      `${JSON.stringify(
        {
          comparedAt: "2026-05-23T18:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          baseSnapshotPath: "docs/dyknow/.state/repo-map.json",
          outputPath: "docs/dyknow/.state/repo-diff.json",
          previousScannedAt: "2026-05-23T18:00:00.000Z",
          currentScannedAt: "2026-05-23T18:00:00.000Z",
          addedFiles: [],
          changedFiles: [],
          removedFiles: [],
          addedWarnings: [],
          removedWarnings: [],
          affectedPages: [],
          summary: {
            addedFiles: 0,
            changedFiles: 0,
            removedFiles: 0,
            addedWarnings: 0,
            removedWarnings: 0,
          },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    const statusExitCode = await runCli(statusArgs, { cwd: root });
    expect(statusExitCode).toBe(0);
    expect(await readFile(join(root, outputPath), "utf8")).toContain(
      "DyKnow Progress and Status Report",
    );
    await writeFile(
      join(root, DEFAULT_UPDATE_OUTPUT_PATH),
      `${JSON.stringify(
        {
          draftedAt: "2026-05-23T18:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          repoDiffPath: "docs/dyknow/.state/repo-diff.json",
          outputPath: DEFAULT_UPDATE_OUTPUT_PATH,
          providerId: "local",
          drafts: [
            {
              affectedPage: {
                pageId: "product-overview",
                outputPath: "docs/dyknow/product-overview.md",
                matchedSourcePaths: ["README.md"],
                reasons: ["changed-file"],
              },
              proposal: {
                pageId: "product-overview",
                summary: "Summary",
                why: "Why",
                sources: ["README.md"],
                proposedText: "# Product Overview\n\nApproved content.",
                confidence: "low",
                risk: "medium",
                reviewState: "Approved",
                requiresHumanReview: true,
              },
            },
          ],
          summary: {
            affectedPages: 1,
            draftedProposals: 1,
          },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    const stdout: string[] = [];
    const stderr: string[] = [];
    const exitCode = await runCli(["commit"], {
      cwd: root,
      stdout: (message) => {
        stdout.push(message);
      },
      stderr: (message) => {
        stderr.push(message);
      },
    });
    const status = await runGit(root, ["status", "--short"]);
    const committedFiles = await runGit(root, [
      "show",
      "--pretty=",
      "--name-only",
      "HEAD",
    ]);

    expect(exitCode).toBe(0);
    expect(stderr).toEqual([]);
    expect(stdout[0]).toContain("Applied 1 approved update proposal(s)");
    expect(status).toBe(`?? ${outputPath}`);
    expect(committedFiles).toContain("dyknow.config.json");
    expect(committedFiles).toContain(DYKNOW_CONFIG_SCHEMA_FILE_NAME);
    expect(committedFiles).toContain("docs/dyknow/.state/repo-map.json");
    expect(committedFiles).toContain("docs/dyknow/.state/repo-diff.json");
    expect(committedFiles).toContain(DEFAULT_UPDATE_OUTPUT_PATH);
    expect(committedFiles).toContain("docs/dyknow/.state/audit-log.jsonl");
    expect(committedFiles).toContain("docs/dyknow/product-overview.md");
    expect(committedFiles).not.toContain(outputPath);
  }, 15000);

  it("commits a custom status path when it is an explicitly approved page output", async () => {
    const root = await mkdtemp(
      join(tmpdir(), "dyknow-commit-status-approved-"),
    );
    const stdout: string[] = [];
    const stderr: string[] = [];
    const outputPath = "custom-status.html";

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await writeFile(
      join(root, "dyknow.config.json"),
      `${JSON.stringify(
        {
          $schema: `./${DYKNOW_CONFIG_SCHEMA_FILE_NAME}`,
          projectName: "Fixture",
          mode: "local-only",
          allowedSources: ["README.md"],
          ignoredSources: [],
          pages: [
            {
              id: "product-overview",
              title: "Product Overview",
              outputPath,
              audience: "mixed",
              sources: ["README.md"],
              reviewRules: { approvalRequired: true },
            },
          ],
          approvalRequired: true,
          llmProvider: "local",
          publishTargets: [],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "README.md"]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);
    await writeFile(join(root, DYKNOW_CONFIG_SCHEMA_FILE_NAME), "{}\n", "utf8");
    await writeFile(
      join(root, "docs", "dyknow", ".state", "repo-map.json"),
      '{\n  "files": []\n}\n',
      "utf8",
    );
    await writeFile(
      join(root, "docs", "dyknow", ".state", "repo-diff.json"),
      `${JSON.stringify(
        {
          comparedAt: "2026-05-23T18:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          baseSnapshotPath: "docs/dyknow/.state/repo-map.json",
          outputPath: "docs/dyknow/.state/repo-diff.json",
          previousScannedAt: "2026-05-23T18:00:00.000Z",
          currentScannedAt: "2026-05-23T18:00:00.000Z",
          addedFiles: [],
          changedFiles: [],
          removedFiles: [],
          addedWarnings: [],
          removedWarnings: [],
          affectedPages: [],
          summary: {
            addedFiles: 0,
            changedFiles: 0,
            removedFiles: 0,
            addedWarnings: 0,
            removedWarnings: 0,
          },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    const statusExitCode = await runCli(["status", "--output", outputPath], {
      cwd: root,
    });
    expect(statusExitCode).toBe(0);
    expect(await readFile(join(root, outputPath), "utf8")).toContain(
      "DyKnow Progress and Status Report",
    );
    await writeFile(
      join(root, DEFAULT_UPDATE_OUTPUT_PATH),
      `${JSON.stringify(
        {
          draftedAt: "2026-05-23T18:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          repoDiffPath: "docs/dyknow/.state/repo-diff.json",
          outputPath: DEFAULT_UPDATE_OUTPUT_PATH,
          providerId: "local",
          drafts: [
            {
              affectedPage: {
                pageId: "product-overview",
                outputPath,
                matchedSourcePaths: ["README.md"],
                reasons: ["changed-file"],
              },
              proposal: {
                pageId: "product-overview",
                summary: "Summary",
                why: "Why",
                sources: ["README.md"],
                proposedText: "# Approved product content",
                confidence: "medium",
                risk: "low",
                reviewState: "Approved",
                requiresHumanReview: true,
              },
            },
          ],
          summary: { affectedPages: 1, draftedProposals: 1 },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    const exitCode = await runCli(["commit"], {
      cwd: root,
      stdout: (message) => stdout.push(message),
      stderr: (message) => stderr.push(message),
    });
    const committedFiles = await runGit(root, [
      "show",
      "--pretty=",
      "--name-only",
      "HEAD",
    ]);
    const status = await runGit(root, ["status", "--short"]);
    const committedPage = await readFile(join(root, outputPath), "utf8");

    expect(exitCode).toBe(0);
    expect(stderr).toEqual([]);
    expect(stdout[0]).toContain("Applied 1 approved update proposal(s)");
    expect(committedFiles).toContain(outputPath);
    expect(committedPage).toBe("# Approved product content\n");
    expect(status).toBe("");
  }, 15000);

  it("ignores the default status report after the status command registers it", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-commit-default-status-"));
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "README.md"]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);

    expect(await runCli(["status"], { cwd: root })).toBe(0);
    const stderr: string[] = [];
    const exitCode = await runCli(["commit"], {
      cwd: root,
      stderr: (message) => stderr.push(message),
    });

    expect(exitCode).toBe(1);
    expect(stderr[0]).toContain("update proposals");
    expect(stderr[0]).not.toContain("requires the worktree to be clean");
  }, 15000);

  it.each([
    {
      name: "an unmarked file at the default report path",
      path: "dyknow-progress-status.html",
      contents: "<html><body>not a DyKnow report</body></html>\n",
    },
    {
      name: "a forged marker in an unrelated file",
      path: "custom-status.html",
      contents:
        "<!-- dyknow-status-report:v1 -->\n<html><body>unrelated</body></html>\n",
    },
    {
      name: "an unregistered marker at the default report path",
      path: "dyknow-progress-status.html",
      contents:
        "<!doctype html>\n<!-- dyknow-status-report:v1 -->\n<html><body>unregistered</body></html>\n",
    },
  ])(
    "blocks $name as an unrelated worktree change",
    async ({ path, contents }) => {
      const root = await mkdtemp(
        join(tmpdir(), "dyknow-commit-unregistered-status-"),
      );
      const stderr: string[] = [];

      await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
      await runGit(root, ["init"]);
      await runGit(root, ["config", "user.name", "DyKnow Test"]);
      await runGit(root, ["config", "user.email", "dyknow@example.com"]);
      await runGit(root, ["add", "README.md"]);
      await runGit(root, ["commit", "-m", "chore: initial fixture"]);
      await writeFile(join(root, path), contents, "utf8");

      const exitCode = await runCli(["commit"], {
        cwd: root,
        stderr: (message) => stderr.push(message),
      });

      expect(exitCode).toBe(1);
      expect(stderr[0]).toContain("requires the worktree to be clean");
      expect(await runGit(root, ["log", "-1", "--pretty=%s"])).toBe(
        "chore: initial fixture",
      );
    },
    15000,
  );

  it("blocks a registered status report after its content is modified", async () => {
    const root = await mkdtemp(
      join(tmpdir(), "dyknow-commit-modified-status-"),
    );
    const stderr: string[] = [];

    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "README.md"]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);
    const statusPath = join(root, "custom-status.html");
    const statusExitCode = await runCli(
      ["status", "--output", "custom-status.html"],
      { cwd: root },
    );
    expect(statusExitCode).toBe(0);
    await writeFile(
      statusPath,
      `${await readFile(statusPath, "utf8")}\nmanual edit\n`,
      "utf8",
    );

    const exitCode = await runCli(["commit"], {
      cwd: root,
      stderr: (message) => stderr.push(message),
    });

    expect(exitCode).toBe(1);
    expect(stderr[0]).toContain("requires the worktree to be clean");
    expect(await runGit(root, ["log", "-1", "--pretty=%s"])).toBe(
      "chore: initial fixture",
    );
  }, 15000);

  it("refuses to commit when unrelated unapproved HTML is a worktree change", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-commit-custom-status-"));
    const stderr: string[] = [];

    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["add", "README.md"]);
    await runGit(root, ["commit", "-m", "chore: initial fixture"]);
    await writeFile(
      join(root, "custom-status.html"),
      "<html><body>custom status</body></html>\n",
      "utf8",
    );

    const exitCode = await runCli(["commit"], {
      cwd: root,
      stderr: (message) => stderr.push(message),
    });
    const status = await runGit(root, ["status", "--short"]);
    const headSubject = await runGit(root, ["log", "-1", "--pretty=%s"]);

    expect(exitCode).toBe(1);
    expect(stderr[0]).toContain("requires the worktree to be clean");
    expect(status).toBe("?? custom-status.html");
    expect(headSubject).toBe("chore: initial fixture");
  }, 15000);
});
