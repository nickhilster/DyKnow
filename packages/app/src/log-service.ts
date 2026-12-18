import { readFile } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";

import { type AuditLogEntry, AuditLogEntrySchema } from "@dyknow/core";

import { resolveRuntimeAuditPath } from "./audit.js";
import { resolveWorkspacePath } from "./security.js";

export const DEFAULT_REVIEW_AUDIT_LOG_PATH =
  "docs/dyknow/.state/audit-log.jsonl";

export const LOG_SOURCES = ["all", "committed", "runtime"] as const;
export const LOG_ACTION_FILTERS = ["all", "review", "publish"] as const;

export type LogSource = (typeof LOG_SOURCES)[number];
export type LogActionFilter = (typeof LOG_ACTION_FILTERS)[number];

export type AuditLogReport = {
  inputPath: string;
  report: string;
  shownEntries: number;
  totalEntries: number;
  entries: ReportAuditEntry[];
  filters: { source: LogSource; action: LogActionFilter };
};

export function supportsLogSourceFiltering(inputPath: string): boolean {
  return inputPath === DEFAULT_REVIEW_AUDIT_LOG_PATH;
}

export type ReportAuditEntry = {
  entry: AuditLogEntry;
  inputPath: string;
  source: Exclude<LogSource, "all">;
};

function formatRelativePath(rootPath: string, targetPath: string): string {
  return relative(rootPath, targetPath).replaceAll("\\", "/") || targetPath;
}

function parseAuditLine(line: string, lineNumber: number, inputPath: string) {
  let value: unknown;

  try {
    value = JSON.parse(line);
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown JSON parse error.";
    throw new Error(
      `Invalid audit log JSON at ${inputPath}:${lineNumber}: ${reason}`,
    );
  }

  try {
    return AuditLogEntrySchema.parse(value);
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown schema error.";
    throw new Error(
      `Invalid audit log entry at ${inputPath}:${lineNumber}: ${reason}`,
    );
  }
}

async function readAuditEntries(options: {
  inputPath: string;
  rootPath: string;
  source: Exclude<LogSource, "all">;
}) {
  const absolutePath = isAbsolute(options.inputPath)
    ? options.inputPath
    : await resolveWorkspacePath(
        options.rootPath,
        options.inputPath,
        "Audit log input path",
      );
  let inputText: string;

  try {
    inputText = await readFile(absolutePath, "utf8");
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return {
        entries: [] as ReportAuditEntry[],
        exists: false,
        inputPath: formatRelativePath(options.rootPath, absolutePath),
        source: options.source,
      };
    }

    throw error;
  }

  return {
    entries: inputText
      .split(/\r?\n/u)
      .filter((line) => line.trim().length > 0)
      .map(
        (line, index) =>
          ({
            entry: parseAuditLine(
              line,
              index + 1,
              formatRelativePath(options.rootPath, absolutePath),
            ),
            inputPath: formatRelativePath(options.rootPath, absolutePath),
            source: options.source,
          }) satisfies ReportAuditEntry,
      ),
    exists: true,
    inputPath: formatRelativePath(options.rootPath, absolutePath),
    source: options.source,
  };
}

function formatMissingAuditReport(
  reportPaths: readonly string[],
  inputPath: string,
): string {
  if (reportPaths.length === 1) {
    return `No audit log found at ${reportPaths[0]}.`;
  }

  if (reportPaths.length > 1) {
    return `No audit logs found in ${reportPaths.join(" and ")}.`;
  }

  return `No audit log found at ${inputPath}.`;
}

function formatEntry(reportEntry: ReportAuditEntry): string {
  const { entry, inputPath } = reportEntry;
  const sourceList =
    entry.sourcesRead.length > 0 ? entry.sourcesRead.join(", ") : "none";
  const outputList =
    entry.outputsAffected.length > 0
      ? entry.outputsAffected.join(", ")
      : "none";

  return [
    `[${entry.timestamp}] ${entry.action} by ${entry.actor}`,
    `  log: ${inputPath}`,
    `  sources: ${sourceList}`,
    `  outputs: ${outputList}`,
    `  hash: ${entry.hash}`,
  ].join("\n");
}

function matchesActionFilter(
  entry: AuditLogEntry,
  actionFilter: LogActionFilter,
) {
  if (actionFilter === "all") {
    return true;
  }

  return entry.action.startsWith(`${actionFilter}:`);
}

function formatEmptyAuditReport(options: {
  inputPath: string;
  source: LogSource;
  action: LogActionFilter;
  reportPaths: readonly string[];
  supportsSourceFiltering: boolean;
}) {
  const hasEffectiveSourceFilter =
    options.supportsSourceFiltering && options.source !== "all";
  const hasEffectiveActionFilter = options.action !== "all";

  if (!hasEffectiveSourceFilter && !hasEffectiveActionFilter) {
    return `No audit entries found in ${options.inputPath}.`;
  }

  const scopeLabel =
    options.reportPaths.length > 0
      ? options.reportPaths.join(" and ")
      : options.inputPath;

  return `No audit entries found in ${scopeLabel}${formatFilterLabel({
    source: options.source,
    action: options.action,
    supportsSourceFiltering: options.supportsSourceFiltering,
  })}.`;
}

function formatAuditReportHeader(options: {
  sourceLabels: readonly string[];
  shownEntries: number;
  totalEntries: number;
  source: LogSource;
  action: LogActionFilter;
  supportsSourceFiltering: boolean;
}) {
  return `Recent audit entries from ${options.sourceLabels.join(" and ")}${formatFilterLabel(
    {
      source: options.source,
      action: options.action,
      supportsSourceFiltering: options.supportsSourceFiltering,
    },
  )} (showing ${options.shownEntries} of ${options.totalEntries}):`;
}

function formatFilterLabel(options: {
  source: LogSource;
  action: LogActionFilter;
  supportsSourceFiltering: boolean;
}) {
  const filters: string[] = [];

  if (options.action !== "all") {
    filters.push(`action=${options.action}`);
  }

  if (options.supportsSourceFiltering && options.source !== "all") {
    filters.push(`source=${options.source}`);
  }

  return filters.length > 0 ? ` for ${filters.join(" and ")}` : "";
}

function getOrderedSourceLabels(
  entries: readonly ReportAuditEntry[],
): string[] {
  const sourceOrder: Record<Exclude<LogSource, "all">, number> = {
    committed: 0,
    runtime: 1,
  };

  return [
    ...new Map(
      entries
        .slice()
        .sort(
          (left, right) => sourceOrder[left.source] - sourceOrder[right.source],
        )
        .map((entry) => [entry.inputPath, entry.inputPath]),
    ).values(),
  ];
}

export async function createAuditLogReport(options: {
  cwd: string;
  inputPath: string;
  limit: number;
  source: LogSource;
  action: LogActionFilter;
}): Promise<AuditLogReport> {
  if (isAbsolute(options.inputPath)) {
    throw new Error(
      `Audit log input path must stay within the workspace root. Received ${options.inputPath}.`,
    );
  }

  const sourceFiltering = supportsLogSourceFiltering(options.inputPath);
  const reports = [
    await readAuditEntries({
      inputPath: options.inputPath,
      rootPath: options.cwd,
      source: "committed",
    }),
  ];

  if (
    options.inputPath === DEFAULT_REVIEW_AUDIT_LOG_PATH &&
    options.source !== "committed"
  ) {
    const runtimeAuditPath = await resolveRuntimeAuditPath(options.cwd);

    if (runtimeAuditPath) {
      reports.push(
        await readAuditEntries({
          inputPath: runtimeAuditPath,
          rootPath: options.cwd,
          source: "runtime",
        }),
      );
    }
  }

  const entries = reports
    .flatMap((report) => report.entries)
    .filter(
      (reportEntry) =>
        (!sourceFiltering ||
          options.source === "all" ||
          reportEntry.source === options.source) &&
        matchesActionFilter(reportEntry.entry, options.action),
    );

  const reportPaths = reports
    .filter(
      (report) => options.source === "all" || report.source === options.source,
    )
    .map((report) => report.inputPath);
  const relevantReports = reports.filter(
    (report) =>
      !sourceFiltering ||
      options.source === "all" ||
      report.source === options.source,
  );
  const existingRelevantReportPaths = relevantReports
    .filter((report) => report.exists)
    .map((report) => report.inputPath);

  if (entries.length === 0) {
    const hasExistingRelevantReport = relevantReports.some(
      (report) => report.exists,
    );

    return {
      inputPath: options.inputPath,
      report: hasExistingRelevantReport
        ? formatEmptyAuditReport({
            inputPath: options.inputPath,
            source: options.source,
            action: options.action,
            reportPaths: existingRelevantReportPaths,
            supportsSourceFiltering: sourceFiltering,
          })
        : formatMissingAuditReport(reportPaths, options.inputPath),
      shownEntries: 0,
      totalEntries: 0,
      entries: [],
      filters: { source: options.source, action: options.action },
    };
  }

  const shownEntries = entries
    .slice()
    .sort((left, right) =>
      right.entry.timestamp.localeCompare(left.entry.timestamp),
    )
    .slice(0, options.limit);
  const sourceLabels = getOrderedSourceLabels(shownEntries);
  const header = formatAuditReportHeader({
    sourceLabels,
    shownEntries: shownEntries.length,
    totalEntries: entries.length,
    source: options.source,
    action: options.action,
    supportsSourceFiltering: sourceFiltering,
  });

  return {
    inputPath: options.inputPath,
    report: [header, ...shownEntries.map((entry) => formatEntry(entry))].join(
      "\n\n",
    ),
    shownEntries: shownEntries.length,
    totalEntries: entries.length,
    entries: shownEntries,
    filters: { source: options.source, action: options.action },
  };
}
