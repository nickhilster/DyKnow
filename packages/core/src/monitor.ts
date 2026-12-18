import { readFile } from "node:fs/promises";

import { type AuditLogEntry, AuditLogEntrySchema } from "./contracts.js";
import { RepoMapDiffSchema } from "./repo-diff.js";
import { UpdateDraftBatchSchema } from "./update-runner.js";

export interface StalenessReport {
  isStale: boolean;
  lastRunTimestamp: string | null;
  stalenessDurationHours: number | null;
  thresholdHours: number;
}

export interface ProposalMetrics {
  configPath: string;
  maintainedPages: number;
  pagesRequiringApproval: number;
}

export interface HealthReport {
  isHealthy: boolean;
  lastRunTimestamp: string | null;
  lastAuditEventTimestamp: string | null;
  stalenessDurationHours: number | null;
  unreviewedProposalCount: number;
  affectedPageCount: number;
  addedWarningCount: number;
  warningLevel: "ok" | "warning" | "critical";
  timestamp: string;
}

const UNREVIEWED_STATES = new Set(["Drafted", "Needs review", "Escalated"]);

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function readAuditLog(
  auditLogPath: string,
): Promise<AuditLogEntry[]> {
  const content = await readOptional(auditLogPath);
  if (!content?.trim()) return [];
  return content
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => AuditLogEntrySchema.parse(JSON.parse(line)));
}

export async function getLastRunTimestamp(
  auditLogPath: string,
): Promise<string | null> {
  const entries = await readAuditLog(auditLogPath);
  return (
    entries
      .map((entry) => entry.timestamp)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? null
  );
}

export function checkStaleness(
  lastRunTimestamp: string | null,
  thresholdHours: number,
  now = new Date(),
): StalenessReport {
  if (lastRunTimestamp === null) {
    return {
      isStale: true,
      lastRunTimestamp: null,
      stalenessDurationHours: null,
      thresholdHours,
    };
  }
  const durationHours =
    (now.getTime() - new Date(lastRunTimestamp).getTime()) / 3_600_000;
  return {
    isStale: durationHours > thresholdHours,
    lastRunTimestamp,
    stalenessDurationHours: Math.round(durationHours * 100) / 100,
    thresholdHours,
  };
}

export function getProposalMetrics(
  config: {
    pages: Array<{ reviewRules?: { approvalRequired?: boolean } }>;
  },
  configPath = "dyknow.config.json",
): ProposalMetrics {
  return {
    configPath,
    maintainedPages: config.pages.length,
    pagesRequiringApproval: config.pages.filter(
      (page) => page.reviewRules?.approvalRequired ?? true,
    ).length,
  };
}

export async function countUnreviewedProposals(
  proposalsPath: string,
): Promise<number> {
  const content = await readOptional(proposalsPath);
  if (!content?.trim()) return 0;
  const batch = UpdateDraftBatchSchema.parse(JSON.parse(content));
  return batch.drafts.filter((draft) =>
    UNREVIEWED_STATES.has(draft.proposal.reviewState),
  ).length;
}

/**
 * Read-only health check. Monitoring can surface drift and unreviewed
 * proposals; it can never approve or publish knowledge. A human review
 * remains the only approval path.
 */
export async function generateHealthReport(options: {
  auditLogPath: string;
  repoDiffPath: string;
  proposalsPath?: string;
  stalenessThresholdHours?: number;
  warningThresholdHours?: number;
}): Promise<HealthReport> {
  const stalenessThreshold = options.stalenessThresholdHours ?? 24;
  const warningThreshold = options.warningThresholdHours ?? 12;
  const diffContent = await readOptional(options.repoDiffPath);
  const repoDiff = diffContent
    ? RepoMapDiffSchema.parse(JSON.parse(diffContent))
    : null;
  const lastRunTimestamp = repoDiff?.currentScannedAt ?? null;
  const lastAuditEventTimestamp = await getLastRunTimestamp(
    options.auditLogPath,
  );
  const staleness = checkStaleness(lastRunTimestamp, stalenessThreshold);
  const unreviewedProposalCount = options.proposalsPath
    ? await countUnreviewedProposals(options.proposalsPath)
    : 0;
  const affectedPageCount = repoDiff?.affectedPages.length ?? 0;
  const addedWarningCount = repoDiff?.summary.addedWarnings ?? 0;
  const hasPendingDrift = affectedPageCount > 0 || addedWarningCount > 0;
  const warningLevel = staleness.isStale
    ? "critical"
    : (staleness.stalenessDurationHours ?? 0) > warningThreshold ||
        unreviewedProposalCount > 0 ||
        hasPendingDrift
      ? "warning"
      : "ok";

  return {
    isHealthy:
      !staleness.isStale && unreviewedProposalCount === 0 && !hasPendingDrift,
    lastRunTimestamp,
    lastAuditEventTimestamp,
    stalenessDurationHours: staleness.stalenessDurationHours,
    unreviewedProposalCount,
    affectedPageCount,
    addedWarningCount,
    warningLevel,
    timestamp: new Date().toISOString(),
  };
}
