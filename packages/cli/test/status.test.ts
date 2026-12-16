import { execFile } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

import { describe, expect, it } from "vitest";

import { runCli } from "../src/index.js";

const execFileAsync = promisify(execFile);

async function runGit(cwd: string, args: readonly string[]) {
  const result = await execFileAsync("git", [...args], {
    cwd,
    encoding: "utf8",
  });

  return result.stdout.trim();
}

describe("dyknow status", () => {
  it("generates an HTML status report from repo state and DyKnow artifacts", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-status-"));
    const stdout: string[] = [];
    const stderr: string[] = [];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await writeFile(
      join(root, "docs", "dyknow", ".state", "repo-diff.json"),
      `${JSON.stringify(
        {
          comparedAt: "2026-05-24T09:00:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          baseSnapshotPath: "docs/dyknow/.state/repo-map.json",
          outputPath: "docs/dyknow/.state/repo-diff.json",
          previousScannedAt: "2026-05-24T08:59:00.000Z",
          currentScannedAt: "2026-05-24T09:00:00.000Z",
          addedFiles: [],
          changedFiles: [],
          removedFiles: [],
          addedWarnings: [],
          removedWarnings: [],
          affectedPages: [
            {
              pageId: "product-overview",
              outputPath: "docs/product-overview.md",
              matchedSourcePaths: ["README.md"],
              reasons: ["changed-file"],
            },
          ],
          summary: {
            addedFiles: 0,
            changedFiles: 1,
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
    await writeFile(
      join(root, "docs", "dyknow", ".state", "update-proposals.json"),
      `${JSON.stringify(
        {
          draftedAt: "2026-05-24T09:05:00.000Z",
          rootPath: root,
          configPath: "dyknow.config.json",
          repoDiffPath: "docs/dyknow/.state/repo-diff.json",
          outputPath: "docs/dyknow/.state/update-proposals.json",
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
                summary: "Refresh product overview",
                why: "README changed",
                sources: ["README.md"],
                proposedText: "# Product Overview\n",
                confidence: "medium",
                risk: "low",
                reviewState: "Needs review",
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
    await writeFile(
      join(root, "docs", "dyknow", ".state", "audit-log.jsonl"),
      `${JSON.stringify({
        action: "review:approve",
        actor: "copilot",
        sourcesRead: ["README.md"],
        outputsAffected: ["docs/product-overview.md"],
        timestamp: "2026-05-24T09:10:00.000Z",
        hash: "abcdef12",
      })}\n`,
      "utf8",
    );

    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["branch", "-M", "main"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: fixture"]);

    const exitCode = await runCli(["status"], {
      cwd: root,
      stdout: (message) => {
        stdout.push(message);
      },
      stderr: (message) => {
        stderr.push(message);
      },
    });

    expect(exitCode).toBe(0);
    expect(stderr).toEqual([]);
    expect(stdout[0]).toContain(
      "Generated DyKnow status report at dyknow-progress-status.html",
    );
    expect(stdout[0]).toContain(
      "may appear as an untracked/worktree change if not tracked or ignored",
    );
    expect(stdout[0]).toContain("DyKnow does not edit .gitignore");
    expect(stdout[0]).toContain("excluded from dyknow commit");

    const report = await readFile(
      join(root, "dyknow-progress-status.html"),
      "utf8",
    );

    expect(report).toContain("DyKnow Progress and Status Report");
    expect(report).toContain("<strong>Branch:</strong> main");
    expect(report).toContain("<strong>Total Commits:</strong> 1");
    expect(report).toContain("Latest Commit:</strong> chore: fixture");
    expect(report).toContain('class="value">1</div>');
    expect(report).toContain("Working Tree Changes");
    expect(report).toContain("Affected Pages in Current Repo Diff");
    expect(report).toContain("Draft Proposals in Current Update Batch");
    expect(report).toContain("Needs review");
    expect(report).toContain("review:approve");
    expect(report).toContain("README.md");
  });

  it("writes default report to repo root and does not create or modify .gitignore", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-status-default-"));
    const stdout: string[] = [];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["branch", "-M", "main"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: fixture"]);

    const gitignorePath = join(root, ".gitignore");
    let gitignoreBefore: string | null = null;
    try {
      gitignoreBefore = await readFile(gitignorePath, "utf8");
    } catch {
      gitignoreBefore = null;
    }

    const exitCode = await runCli(["status"], {
      cwd: root,
      stdout: (message) => stdout.push(message),
    });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toContain("dyknow-progress-status.html");
    expect(stdout[0]).toContain(
      "may appear as an untracked/worktree change if not tracked or ignored",
    );
    expect(stdout[0]).toContain("DyKnow does not edit .gitignore");
    expect(stdout[0]).toContain("excluded from dyknow commit");
    expect(stdout[0]).toContain("edits after generation block commit");
    expect(stdout[0]).not.toContain("can block dyknow commit");

    const reportExists = await access(join(root, "dyknow-progress-status.html"))
      .then(() => true)
      .catch(() => false);
    expect(reportExists).toBe(true);

    let gitignoreAfter: string | null = null;
    try {
      gitignoreAfter = await readFile(gitignorePath, "utf8");
    } catch {
      gitignoreAfter = null;
    }
    expect(gitignoreAfter).toBe(gitignoreBefore);
  });

  it("writes a custom in-repo report when --output is inside the workspace", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-status-custom-"));
    const stdout: string[] = [];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["branch", "-M", "main"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: fixture"]);

    const customRelative = "docs/dyknow/status.html";
    const exitCode = await runCli(["status", "--output", customRelative], {
      cwd: root,
      stdout: (message) => stdout.push(message),
    });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toContain(customRelative);
    expect(stdout[0]).toContain(
      "may appear as an untracked/worktree change if not tracked or ignored",
    );
    expect(stdout[0]).toContain(
      "excluded from dyknow commit unless this path is also a configured page output with an approved proposal",
    );
    expect(stdout[0]).toContain("edits after generation block commit");
    expect(stdout[0]).not.toContain("can block dyknow commit");

    const report = await readFile(join(root, customRelative), "utf8");
    expect(report).toContain("DyKnow Progress and Status Report");
  });

  it("classifies explicit ./dyknow-progress-status.html as the default report", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-status-dot-slash-"));
    const stdout: string[] = [];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["branch", "-M", "main"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: fixture"]);

    const exitCode = await runCli(
      ["status", "--output", "./dyknow-progress-status.html"],
      {
        cwd: root,
        stdout: (message) => stdout.push(message),
      },
    );

    expect(exitCode).toBe(0);
    expect(stdout[0]).toContain("dyknow-progress-status.html");
    expect(stdout[0]).toContain("excluded from dyknow commit");
    expect(stdout[0]).toContain(
      "may appear as an untracked/worktree change if not tracked or ignored",
    );
    expect(stdout[0]).not.toContain("can block dyknow commit");
    expect(stdout[0]).not.toContain("outside repository");

    const report = await readFile(
      join(root, "dyknow-progress-status.html"),
      "utf8",
    );
    expect(report).toContain("DyKnow Progress and Status Report");
  });

  it("classifies an absolute in-repo path to the default as the default report", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-status-abs-default-"));
    const stdout: string[] = [];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["branch", "-M", "main"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: fixture"]);

    const absoluteDefault = join(root, "dyknow-progress-status.html");
    const exitCode = await runCli(["status", "--output", absoluteDefault], {
      cwd: root,
      stdout: (message) => stdout.push(message),
    });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toContain("dyknow-progress-status.html");
    expect(stdout[0]).toContain("excluded from dyknow commit");
    expect(stdout[0]).not.toContain("can block dyknow commit");
    expect(stdout[0]).not.toContain("outside repository");

    const report = await readFile(absoluteDefault, "utf8");
    expect(report).toContain("DyKnow Progress and Status Report");
  });

  it("writes an explicit CLI report outside the repository and leaves no status file in the repo", async () => {
    const root = await mkdtemp(join(tmpdir(), "dyknow-status-external-"));
    const externalDir = await mkdtemp(join(tmpdir(), "dyknow-external-"));
    const externalPath = join(externalDir, "dyknow-status.html");
    const stdout: string[] = [];

    await mkdir(join(root, "docs", "dyknow", ".state"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Fixture\n", "utf8");
    await runGit(root, ["init"]);
    await runGit(root, ["config", "user.name", "DyKnow Test"]);
    await runGit(root, ["config", "user.email", "dyknow@example.com"]);
    await runGit(root, ["branch", "-M", "main"]);
    await runGit(root, ["add", "."]);
    await runGit(root, ["commit", "-m", "chore: fixture"]);

    const exitCode = await runCli(["status", "--output", externalPath], {
      cwd: root,
      stdout: (message) => stdout.push(message),
    });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toContain(externalPath.replaceAll("\\", "/"));
    expect(stdout[0]).toContain("outside repository");

    const externalReport = await readFile(externalPath, "utf8");
    expect(externalReport).toContain("DyKnow Progress and Status Report");

    const defaultExists = await access(
      join(root, "dyknow-progress-status.html"),
    )
      .then(() => true)
      .catch(() => false);
    expect(defaultExists).toBe(false);

    const repoStatus = await runGit(root, ["status", "--short"]);
    expect(repoStatus).not.toContain("dyknow-progress-status.html");
    expect(repoStatus).not.toContain("dyknow-status.html");
  });
});
