import type { DyknowOperationEffects, DyknowReportIssue } from "@dyknow/core";

export type { DyknowOperationEffects } from "@dyknow/core";

export function createEmptyOperationEffects(): DyknowOperationEffects {
  return {
    localBranch: "not_attempted",
    localCommit: "not_attempted",
    gitIndex: "unchanged",
    remoteBranch: "not_attempted",
    pullRequest: "not_attempted",
    outputPaths: [],
    auditEvents: {
      commit: "not_written",
      prPrepared: "not_written",
      prOpened: "not_written",
    },
  };
}

export class DyknowOperationError extends Error {
  constructor(
    message: string,
    readonly payload: Record<string, unknown>,
    readonly reportCode = "command_failed",
    readonly warnings: readonly DyknowReportIssue[] = [],
  ) {
    super(message);
    this.name = "DyknowOperationError";
  }
}

export function createOperationError(
  message: string,
  effects: DyknowOperationEffects,
  reportCode = "command_failed",
  warnings: readonly DyknowReportIssue[] = [],
) {
  return new DyknowOperationError(message, { effects }, reportCode, warnings);
}
