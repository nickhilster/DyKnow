import { describe, expect, it } from "vitest";

import {
  DyknowReportEnvelopeSchema,
  createDyknowReport,
  createDyknowRepositoryContext,
} from "../src/json-contracts.js";

describe("DyKnow versioned JSON report contract", () => {
  it("creates a versioned command report with repository context and payload fields", () => {
    const report = createDyknowReport({
      contract: "dyknow.scan",
      repository: createDyknowRepositoryContext("/workspace/example-repo"),
      ok: true,
      payload: {
        filesScanned: 4,
        configPath: "dyknow.config.json",
        outputPath: "docs/dyknow/.state/repo-map.json",
        failOn: [],
      },
    });

    expect(DyknowReportEnvelopeSchema.parse(report)).toMatchObject({
      contract: "dyknow.scan",
      reportVersion: 1,
      repository: { path: "/workspace/example-repo", name: "example-repo" },
      ok: true,
      warnings: [],
      errors: [],
      filesScanned: 4,
      outputPath: "docs/dyknow/.state/repo-map.json",
    });
    expect(Number.isNaN(Date.parse(report.observedAt))).toBe(false);
  });

  it("requires a non-empty errors list for failed reports", () => {
    expect(() =>
      createDyknowReport({
        contract: "dyknow.diff",
        repository: createDyknowRepositoryContext("/workspace/example-repo"),
        ok: false,
      }),
    ).toThrow(/errors/i);
  });

  it("rejects errors on successful reports and unsupported report versions", () => {
    const error = { code: "bad-input", message: "Invalid input." };

    expect(() =>
      createDyknowReport({
        contract: "dyknow.scan",
        repository: createDyknowRepositoryContext("/workspace/example-repo"),
        ok: true,
        errors: [error],
      }),
    ).toThrow(/errors/i);

    expect(() =>
      DyknowReportEnvelopeSchema.parse({
        contract: "dyknow.scan",
        reportVersion: 2,
        observedAt: new Date().toISOString(),
        repository: { path: "/workspace/example-repo", name: "example-repo" },
        ok: true,
        warnings: [],
        errors: [],
      }),
    ).toThrow();
  });

  it("validates command payloads and mutation effect states", () => {
    expect(() =>
      createDyknowReport({
        contract: "dyknow.scan",
        repository: createDyknowRepositoryContext("/workspace/example-repo"),
        ok: true,
        payload: {
          configPath: "dyknow.config.json",
          outputPath: "docs/dyknow/.state/repo-map.json",
          failOn: [],
        },
      }),
    ).toThrow(/filesScanned/i);

    expect(() =>
      createDyknowReport({
        contract: "dyknow.commit",
        repository: createDyknowRepositoryContext("/workspace/example-repo"),
        ok: false,
        errors: [{ code: "command_failed", message: "Commit failed." }],
        payload: {
          effects: {
            localBranch: "not_attempted",
            localCommit: "finished",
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
        },
      }),
    ).toThrow(/localCommit/i);
  });
});
