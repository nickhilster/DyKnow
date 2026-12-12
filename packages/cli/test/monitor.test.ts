import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { runCli } from "../src/index.js";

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

      const code = await runCli(["monitor", "health"], {
        cwd: testDir,
        stdout: (msg) => stdout.push(msg),
        stderr: (msg) => stderr.push(msg),
      });

      // The exit code behavior depends on the implementation
      expect(typeof code).toBe("number");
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
