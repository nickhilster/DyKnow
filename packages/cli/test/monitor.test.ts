import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { runCli } from "../src/index.js";

type TestRepoWarning = {
  code: "dependency-policy";
  message: string;
  path: string;
};

async function writeRepoDiff(
  testDir: string,
  currentScannedAt: string,
  addedWarnings: TestRepoWarning[] = [],
) {
  await writeFile(
    join(testDir, "docs/dyknow/.state/repo-diff.json"),
    JSON.stringify({
      comparedAt: currentScannedAt,
      rootPath: testDir,
      configPath: "dyknow.config.json",
      baseSnapshotPath: "docs/dyknow/.state/repo-map.json",
      outputPath: "docs/dyknow/.state/repo-diff.json",
      previousScannedAt: currentScannedAt,
      currentScannedAt,
      addedFiles: [],
      changedFiles: [],
      removedFiles: [],
      addedWarnings,
      removedWarnings: [],
      affectedPages: [],
      summary: {
        addedFiles: 0,
        changedFiles: 0,
        removedFiles: 0,
        addedWarnings: addedWarnings.length,
        removedWarnings: 0,
      },
    }),
    "utf8",
  );
}

describe("dyknow monitor command", () => {
  let testDir: string;
  const stderr: string[] = [];
  const stdout: string[] = [];

  beforeEach(async () => {
    testDir = await mkdtemp(join(tmpdir(), "dyknow-monitor-cli-"));
    stderr.length = 0;
    stdout.length = 0;

    // Create the state directory
    await mkdir(join(testDir, "docs/dyknow/.state"), { recursive: true });
  });

  afterEach(async () => {
    try {
      await rm(testDir, { recursive: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe("monitor status", () => {
    it("returns JSON health report when audit log exists", async () => {
      const auditLogPath = join(testDir, "docs/dyknow/.state/audit-log.jsonl");
      const now = new Date().toISOString();

      const entry = `${JSON.stringify({
        action: "scan",
        actor: "test",
        sourcesRead: ["README.md"],
        outputsAffected: [],
        timestamp: now,
        hash: "abc12345",
      })}\n`;

      await writeFile(auditLogPath, entry, "utf8");
      await writeRepoDiff(testDir, now);

      const code = await runCli(["monitor", "status"], {
        cwd: testDir,
        stdout: (msg) => stdout.push(msg),
        stderr: (msg) => stderr.push(msg),
      });

      expect(code).toBe(0);
      expect(stdout.length).toBeGreaterThan(0);
      const output = stdout[0];
      const report = JSON.parse(output);

      expect(report).toHaveProperty("isHealthy");
      expect(report).toHaveProperty("warningLevel");
      expect(report).toHaveProperty("stalenessDurationHours");
      expect(report.warningLevel).toBe("ok");
    });

    it("returns JSON report when no audit log exists", async () => {
      const code = await runCli(["monitor", "status"], {
        cwd: testDir,
        stdout: (msg) => stdout.push(msg),
        stderr: (msg) => stderr.push(msg),
      });

      expect(code).toBe(0);
      expect(stdout.length).toBeGreaterThan(0);
      const output = stdout[0];
      const report = JSON.parse(output);

      expect(report).toHaveProperty("warningLevel");
      expect(report.warningLevel).toBe("critical");
      expect(report.isHealthy).toBe(false);
    });
  });

  describe("monitor health", () => {
    it("returns exit code 0 when healthy", async () => {
      const auditLogPath = join(testDir, "docs/dyknow/.state/audit-log.jsonl");
      const now = new Date().toISOString();

      const entry = `${JSON.stringify({
        action: "scan",
        actor: "test",
        sourcesRead: [],
        outputsAffected: [],
        timestamp: now,
        hash: "abc12345",
      })}\n`;

      await writeFile(auditLogPath, entry, "utf8");
      await writeRepoDiff(testDir, now);

      const code = await runCli(["monitor", "health"], {
        cwd: testDir,
        stdout: (msg) => stdout.push(msg),
        stderr: (msg) => stderr.push(msg),
      });

      expect(code).toBe(0);
      expect(stdout[0]).toContain("0 drifted page(s)");
      expect(stdout[0]).toContain("0 new source warning(s)");
    });

    it("returns nonzero for a fresh warning-only diff", async () => {
      const auditLogPath = join(testDir, "docs/dyknow/.state/audit-log.jsonl");
      const now = new Date().toISOString();
      const entry = `${JSON.stringify({
        action: "scan",
        actor: "test",
        sourcesRead: [],
        outputsAffected: [],
        timestamp: now,
        hash: "abc12345",
      })}\n`;

      await writeFile(auditLogPath, entry, "utf8");
      await writeRepoDiff(testDir, now, [
        {
          code: "dependency-policy",
          message:
            'Dependency "@dyknow/cloud-shared" uses a local source specifier "file:../cloud-shared".',
          path: "packages/app/package.json",
        },
      ]);

      const code = await runCli(["monitor", "health"], {
        cwd: testDir,
        stdout: (message) => stdout.push(message),
        stderr: (message) => stderr.push(message),
      });

      expect(code).toBe(1);
      expect(stderr[0]).toContain("unhealthy (warning)");
      expect(stderr[0]).toContain("0 drifted page(s)");
      expect(stderr[0]).toContain("1 new source warning(s)");
    });
  });

  describe("monitor config", () => {
    it("returns monitoring configuration", async () => {
      const code = await runCli(["monitor", "config"], {
        cwd: testDir,
        stdout: (msg) => stdout.push(msg),
        stderr: (msg) => stderr.push(msg),
      });

      expect(code).toBe(0);
      expect(stdout.length).toBeGreaterThan(0);
      const output = stdout[0];
      const config = JSON.parse(output);

      expect(config).toHaveProperty("monitoring");
      expect(config.monitoring).toHaveProperty("stalenessThresholdHours");
      expect(config.monitoring).toHaveProperty("warningThresholdHours");
      expect(config.monitoring).not.toHaveProperty("criticalThresholdHours");
      expect(config).not.toHaveProperty("autoPublishPolicy");
    });
  });

  describe("monitor alert", () => {
    it("returns alert JSON without webhook", async () => {
      const auditLogPath = join(testDir, "docs/dyknow/.state/audit-log.jsonl");
      const now = new Date().toISOString();

      const entry = `${JSON.stringify({
        action: "scan",
        actor: "test",
        sourcesRead: [],
        outputsAffected: [],
        timestamp: now,
        hash: "abc12345",
      })}\n`;

      await writeFile(auditLogPath, entry, "utf8");

      const code = await runCli(["monitor", "alert"], {
        cwd: testDir,
        stdout: (msg) => stdout.push(msg),
        stderr: (msg) => stderr.push(msg),
      });

      expect(code).toBe(0);
      expect(stdout.length).toBeGreaterThan(0);
      const output = stdout[0];
      const alert = JSON.parse(output);

      expect(alert).toHaveProperty("timestamp");
      expect(alert).toHaveProperty("level");
      expect(alert).toHaveProperty("message");
      expect(alert).toHaveProperty("metadata");
    });
  });

  describe("monitor scan evidence", () => {
    it("uses the diff scan timestamp and reports pending affected pages", async () => {
      const auditLogPath = join(testDir, "docs/dyknow/.state/audit-log.jsonl");
      const diffPath = join(testDir, "docs/dyknow/.state/repo-diff.json");
      const recentAudit = new Date().toISOString();
      const staleScan = new Date(
        Date.now() - 48 * 60 * 60 * 1000,
      ).toISOString();

      await writeFile(
        auditLogPath,
        `${JSON.stringify({
          action: "scan",
          actor: "test",
          sourcesRead: [],
          outputsAffected: [],
          timestamp: recentAudit,
          hash: "abc12345",
        })}\n`,
        "utf8",
      );
      await writeFile(
        diffPath,
        JSON.stringify({
          comparedAt: recentAudit,
          rootPath: testDir,
          configPath: "dyknow.config.json",
          baseSnapshotPath: "docs/dyknow/.state/repo-map.json",
          outputPath: "docs/dyknow/.state/repo-diff.json",
          previousScannedAt: staleScan,
          currentScannedAt: staleScan,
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
        }),
        "utf8",
      );

      const code = await runCli(["monitor", "status"], {
        cwd: testDir,
        stdout: (message) => stdout.push(message),
        stderr: (message) => stderr.push(message),
      });
      const report = JSON.parse(stdout[0] ?? "{}");

      expect(code).toBe(0);
      expect(report.lastRunTimestamp).toBe(staleScan);
      expect(report.affectedPageCount).toBe(1);
      expect(report.isHealthy).toBe(false);
      expect(report.warningLevel).toBe("critical");
    });

    it("marks a recent diff with affected pages as unreviewed drift", async () => {
      const diffPath = join(testDir, "docs/dyknow/.state/repo-diff.json");
      const recentScan = new Date().toISOString();

      await writeFile(
        diffPath,
        JSON.stringify({
          comparedAt: recentScan,
          rootPath: testDir,
          configPath: "dyknow.config.json",
          baseSnapshotPath: "docs/dyknow/.state/repo-map.json",
          outputPath: "docs/dyknow/.state/repo-diff.json",
          previousScannedAt: recentScan,
          currentScannedAt: recentScan,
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
        }),
        "utf8",
      );

      const code = await runCli(["monitor", "status"], {
        cwd: testDir,
        stdout: (message) => stdout.push(message),
        stderr: (message) => stderr.push(message),
      });
      const report = JSON.parse(stdout[0] ?? "{}");

      expect(code).toBe(0);
      expect(report.lastRunTimestamp).toBe(recentScan);
      expect(report.affectedPageCount).toBe(1);
      expect(report.isHealthy).toBe(false);
      expect(report.warningLevel).toBe("warning");
    });
  });

  describe("error handling", () => {
    it("returns error JSON on failure", async () => {
      // Don't create state directory, will cause read errors
      await rm(join(testDir, "docs"), { recursive: true });

      const code = await runCli(["monitor", "status"], {
        cwd: testDir,
        stdout: (msg) => stdout.push(msg),
        stderr: (msg) => stderr.push(msg),
      });

      expect(code).toBe(0); // Status command should still return success with default report
    });
  });
});
