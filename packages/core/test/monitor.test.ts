import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  checkStaleness,
  generateHealthReport,
  getLastRunTimestamp,
  getProposalMetrics,
  readAuditLog,
} from "../src/monitor.js";

async function writeRepoDiff(testDir: string, currentScannedAt: string) {
  const repoDiffPath = join(testDir, "repo-diff.json");
  await writeFile(
    repoDiffPath,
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
    }),
    "utf8",
  );
  return repoDiffPath;
}

describe("Core Monitor Module", () => {
  let testDir: string;

  beforeEach(async () => {
    testDir = await mkdtemp(join(tmpdir(), "dyknow-monitor-"));
  });

  afterEach(async () => {
    try {
      await rm(testDir, { recursive: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe("readAuditLog", () => {
    it("returns empty array when file does not exist", async () => {
      const logPath = join(testDir, "nonexistent.jsonl");
      const entries = await readAuditLog(logPath);
      expect(entries).toEqual([]);
    });

    it("parses JSONL format correctly", async () => {
      const logPath = join(testDir, "audit.jsonl");
      const timestamp1 = "2026-07-01T10:00:00Z";
      const timestamp2 = "2026-07-01T11:00:00Z";

      const content = `${JSON.stringify({
        action: "scan",
        actor: "cli",
        sourcesRead: ["README.md"],
        outputsAffected: ["docs/product-overview.md"],
        timestamp: timestamp1,
        hash: "abc12345",
      })}\n${JSON.stringify({
        action: "scan",
        actor: "cli",
        sourcesRead: ["README.md"],
        outputsAffected: ["docs/product-overview.md"],
        timestamp: timestamp2,
        hash: "def45678",
      })}\n`;

      await writeFile(logPath, content, "utf8");

      const entries = await readAuditLog(logPath);
      expect(entries).toHaveLength(2);
      expect(entries[0]?.timestamp).toBe(timestamp1);
      expect(entries[1]?.timestamp).toBe(timestamp2);
    });
  });

  describe("getLastRunTimestamp", () => {
    it("returns null when no entries exist", async () => {
      const logPath = join(testDir, "audit.jsonl");
      const timestamp = await getLastRunTimestamp(logPath);
      expect(timestamp).toBeNull();
    });

    it("returns the most recent timestamp", async () => {
      const logPath = join(testDir, "audit.jsonl");
      const timestamp1 = "2026-07-01T10:00:00Z";
      const timestamp2 = "2026-07-01T11:00:00Z";
      const timestamp3 = "2026-07-01T09:00:00Z";

      const content = `${[timestamp1, timestamp2, timestamp3]
        .map((ts) =>
          JSON.stringify({
            action: "scan",
            actor: "cli",
            sourcesRead: ["README.md"],
            outputsAffected: [],
            timestamp: ts,
            hash: "abc12345",
          }),
        )
        .join("\n")}\n`;

      await writeFile(logPath, content, "utf8");

      const timestamp = await getLastRunTimestamp(logPath);
      expect(timestamp).toBe(timestamp2);
    });
  });

  describe("checkStaleness", () => {
    it("reports stale when timestamp is null", async () => {
      const report = await checkStaleness(null, 24);
      expect(report.isStale).toBe(true);
      expect(report.lastRunTimestamp).toBeNull();
      expect(report.stalenessDurationHours).toBeNull();
    });

    it("reports stale when duration exceeds threshold", async () => {
      const now = new Date();
      const twoHoursAgo = new Date(
        now.getTime() - 2 * 60 * 60 * 1000,
      ).toISOString();

      const report = await checkStaleness(twoHoursAgo, 1);
      expect(report.isStale).toBe(true);
      expect(report.stalenessDurationHours).toBeGreaterThan(1);
    });

    it("reports healthy when duration is within threshold", async () => {
      const now = new Date();
      const fiftyMinutesAgo = new Date(
        now.getTime() - 50 * 60 * 1000,
      ).toISOString();

      const report = await checkStaleness(fiftyMinutesAgo, 2);
      expect(report.isStale).toBe(false);
      expect(report.stalenessDurationHours).toBeLessThan(2);
    });
  });

  describe("getProposalMetrics", () => {
    it("counts maintained pages correctly", () => {
      const config = {
        pages: [
          { reviewRules: { approvalRequired: true } },
          { reviewRules: { approvalRequired: true } },
          { reviewRules: { approvalRequired: false } },
        ],
      };

      const metrics = getProposalMetrics(config);
      expect(metrics.maintainedPages).toBe(3);
      expect(metrics.pagesRequiringApproval).toBe(2);
    });

    it("defaults to approval required when not specified", () => {
      const config = {
        pages: [
          { reviewRules: {} },
          { reviewRules: { approvalRequired: false } },
        ],
      };

      const metrics = getProposalMetrics(config);
      expect(metrics.maintainedPages).toBe(2);
      expect(metrics.pagesRequiringApproval).toBe(1);
    });
  });

  describe("generateHealthReport", () => {
    it("reports healthy when system is up to date", async () => {
      const logPath = join(testDir, "audit.jsonl");
      const now = new Date().toISOString();

      const content = `${JSON.stringify({
        action: "scan",
        actor: "cli",
        sourcesRead: ["README.md"],
        outputsAffected: [],
        timestamp: now,
        hash: "abc12345",
      })}\n`;

      await writeFile(logPath, content, "utf8");
      const repoDiffPath = await writeRepoDiff(testDir, now);

      const report = await generateHealthReport({
        auditLogPath: logPath,
        repoDiffPath,
        stalenessThresholdHours: 24,
      });

      expect(report.warningLevel).toBe("ok");
      expect(report.stalenessDurationHours).toBeLessThan(1);
    });

    it("reports critical when system is stale", async () => {
      const logPath = join(testDir, "audit.jsonl");
      const twoHoursAgo = new Date(
        Date.now() - 2 * 60 * 60 * 1000,
      ).toISOString();

      const content = `${JSON.stringify({
        action: "scan",
        actor: "cli",
        sourcesRead: ["README.md"],
        outputsAffected: [],
        timestamp: twoHoursAgo,
        hash: "abc12345",
      })}\n`;

      await writeFile(logPath, content, "utf8");
      const repoDiffPath = await writeRepoDiff(testDir, twoHoursAgo);

      const report = await generateHealthReport({
        auditLogPath: logPath,
        repoDiffPath,
        stalenessThresholdHours: 1,
      });

      expect(report.warningLevel).toBe("critical");
      expect(report.isHealthy).toBe(false);
    });

    it("reports warning when approaching staleness threshold", async () => {
      const logPath = join(testDir, "audit.jsonl");
      const thirteenHoursAgo = new Date(
        Date.now() - 13 * 60 * 60 * 1000,
      ).toISOString();

      const content = `${JSON.stringify({
        action: "scan",
        actor: "cli",
        sourcesRead: ["README.md"],
        outputsAffected: [],
        timestamp: thirteenHoursAgo,
        hash: "abc12345",
      })}\n`;

      await writeFile(logPath, content, "utf8");
      const repoDiffPath = await writeRepoDiff(testDir, thirteenHoursAgo);

      const report = await generateHealthReport({
        auditLogPath: logPath,
        repoDiffPath,
        stalenessThresholdHours: 24,
        warningThresholdHours: 12,
      });

      expect(report.warningLevel).toBe("warning");
    });
  });
});
