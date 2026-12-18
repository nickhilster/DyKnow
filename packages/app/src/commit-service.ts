import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { promisify } from "node:util";

import {
  DEFAULT_REPO_DIFF_OUTPUT_PATH,
  DEFAULT_REPO_MAP_OUTPUT_PATH,
  DEFAULT_UPDATE_OUTPUT_PATH,
  DYKNOW_CONFIG_FILE_NAME,
  DYKNOW_CONFIG_SCHEMA_FILE_NAME,
  type UpdateDraftBatch,
  UpdateDraftBatchSchema,
  parseDyknowConfig,
} from "@dyknow/core";

import {
  DEFAULT_AUDIT_LOG_PATH,
  appendAuditEntries,
  formatRelativePath,
} from "./audit.js";
import {
  type DyknowOperationEffects,
  DyknowOperationError,
  createEmptyOperationEffects,
  createOperationError,
} from "./operation-error.js";
import {
  assertDraftMatchesConfiguredPage,
  findExistingWorkspacePathCaseInsensitive,
  resolveWorkspacePath,
} from "./security.js";
import { isRegisteredGeneratedStatusReport } from "./status-report-registry.js";

const execFileAsync = promisify(execFile);

export const DEFAULT_COMMIT_MESSAGE = "docs: apply approved dyknow updates";

export type CommitResult = {
  commitHash: string;
  effects: DyknowOperationEffects;
  inputPath: string;
  publishedProposals: number;
  publishedStubProposals: number;
  outputPaths: string[];
};

function getHighRiskPageIds(
  drafts: readonly UpdateDraftBatch["drafts"][number][],
) {
  return drafts
    .filter((draft) => draft.proposal.risk === "high")
    .map((draft) => draft.proposal.pageId)
    .sort((left, right) => left.localeCompare(right));
}

type PendingAuditEntry = {
  action: string;
  entries: readonly {
    outputsAffected: readonly string[];
    sourcesRead: readonly string[];
  }[];
};

function parseUpdateBatch(
  snapshotText: string,
  snapshotPath: string,
): UpdateDraftBatch {
  let value: unknown;

  try {
    value = JSON.parse(snapshotText);
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown JSON parse error.";
    throw new Error(
      `Invalid update proposals JSON at ${snapshotPath}: ${reason}`,
    );
  }

  try {
    return UpdateDraftBatchSchema.parse(value);
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown schema error.";
    throw new Error(`Invalid update proposals at ${snapshotPath}: ${reason}`);
  }
}

async function runGit(
  cwd: string,
  args: readonly string[],
  options?: { trimOutput?: boolean },
): Promise<string> {
  const result = await execFileAsync("git", [...args], {
    cwd,
    encoding: "utf8",
  });

  return options?.trimOutput === false ? result.stdout : result.stdout.trim();
}

function parseStatusPaths(status: string): string[] {
  const entries = status.split("\0").filter((entry) => entry.length >= 4);
  const paths: string[] = [];

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];

    if (!entry) {
      continue;
    }

    const code = entry.slice(0, 2);
    const renamedPath = entries[index + 1];

    if ((code.includes("R") || code.includes("C")) && renamedPath) {
      paths.push(renamedPath.trim().replaceAll("\\", "/"));
      index += 1;
      continue;
    }

    paths.push(entry.slice(3).trim().replaceAll("\\", "/"));
  }

  return paths;
}

async function isGeneratedDyKnowStatusReport(
  cwd: string,
  relativePath: string,
): Promise<boolean> {
  return isRegisteredGeneratedStatusReport(cwd, relativePath);
}

async function ensureCommitableWorktree(
  cwd: string,
  allowedPaths: ReadonlySet<string>,
) {
  const status = await runGit(
    cwd,
    ["status", "--porcelain=v1", "-z", "--untracked-files=all"],
    { trimOutput: false },
  );
  const disallowedPaths: string[] = [];
  for (const path of parseStatusPaths(status)) {
    if (allowedPaths.has(path)) {
      continue;
    }
    if (await isGeneratedDyKnowStatusReport(cwd, path)) {
      continue;
    }
    disallowedPaths.push(path);
  }

  if (disallowedPaths.length > 0) {
    throw new Error(
      "dyknow commit requires the worktree to be clean aside from DyKnow state artifacts and generated status reports so the resulting commit only contains approved DyKnow updates.",
    );
  }
}

function createAllowedDyknowPaths(options: {
  inputPathRelative: string;
}): Set<string> {
  return new Set([
    DYKNOW_CONFIG_FILE_NAME,
    DYKNOW_CONFIG_SCHEMA_FILE_NAME,
    DEFAULT_REPO_MAP_OUTPUT_PATH,
    DEFAULT_REPO_DIFF_OUTPUT_PATH,
    options.inputPathRelative,
    DEFAULT_AUDIT_LOG_PATH,
  ]);
}

function createAllowedCommitDirtyPaths(
  allowedStatePaths: ReadonlySet<string>,
): Set<string> {
  return new Set(allowedStatePaths);
}

async function pathExists(path: string) {
  try {
    await readFile(path, "utf8");
    return true;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return false;
    }

    throw error;
  }
}

async function createCommitResultWithEffects(
  options: {
    additionalAuditEntries?: readonly PendingAuditEntry[];
    allowHighRisk?: boolean;
    cwd: string;
    inputPath: string;
    message: string;
  },
  effects: DyknowOperationEffects,
): Promise<CommitResult> {
  const rootPath = resolve(options.cwd);
  const inputPath = await resolveWorkspacePath(
    rootPath,
    options.inputPath,
    "Commit input path",
  );
  const inputPathRelative = formatRelativePath(rootPath, inputPath);
  const allowedStatePaths = createAllowedDyknowPaths({ inputPathRelative });
  const allowedDirtyPaths = createAllowedCommitDirtyPaths(allowedStatePaths);
  let snapshotText: string;

  await ensureCommitableWorktree(rootPath, allowedDirtyPaths);

  try {
    snapshotText = await readFile(inputPath, "utf8");
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      throw new Error(
        `Could not find update proposals at ${inputPathRelative}. Run dyknow update first.`,
      );
    }

    throw error;
  }

  const updateBatch = parseUpdateBatch(snapshotText, inputPathRelative);
  const approvedDrafts = updateBatch.drafts.filter(
    (draft) => draft.proposal.reviewState === "Approved",
  );

  if (approvedDrafts.length === 0) {
    throw new Error(
      `No approved update proposals were found in ${formatRelativePath(rootPath, inputPath)}. Run dyknow review --approve first.`,
    );
  }

  const highRiskPageIds = getHighRiskPageIds(approvedDrafts);

  if (highRiskPageIds.length > 0 && !options.allowHighRisk) {
    effects.localCommit = "not_created";
    throw createOperationError(
      `Approved high-risk update proposals require --allow-high-risk before publish. Affected pages: ${highRiskPageIds.join(", ")}.`,
      effects,
      "high_risk_requires_override",
    );
  }

  const configPath = await resolveWorkspacePath(
    rootPath,
    updateBatch.configPath,
    "Commit config path",
  );
  const config = parseDyknowConfig(await readFile(configPath, "utf8"));

  const approvedPageUpdates: {
    draft: (typeof approvedDrafts)[number];
    outputPath: string;
  }[] = [];

  for (const draft of approvedDrafts) {
    const page = config.pages.find(
      (candidate) => candidate.id === draft.proposal.pageId,
    );

    if (!page) {
      throw new Error(
        `Approved update proposal referenced unknown page "${draft.proposal.pageId}". Regenerate dyknow update with the current config.`,
      );
    }

    assertDraftMatchesConfiguredPage(draft, page, "Approved update proposal");
    const outputPath = await resolveWorkspacePath(
      rootPath,
      page.outputPath,
      "Approved page output path",
    );

    const existingPath = await findExistingWorkspacePathCaseInsensitive(
      rootPath,
      page.outputPath,
      "Approved page output path",
    );
    const expectedPath = formatRelativePath(rootPath, outputPath);

    if (
      existingPath &&
      existingPath.normalize("NFC") !== expectedPath.normalize("NFC")
    ) {
      throw new Error(
        `Approved page output path "${expectedPath}" collides case-insensitively with existing path "${existingPath}". Refusing to write; choose a distinct outputPath in dyknow.config.json.`,
      );
    }

    approvedPageUpdates.push({ draft, outputPath });
  }

  for (const { draft, outputPath } of approvedPageUpdates) {
    await mkdir(dirname(outputPath), { recursive: true });
    effects.outputPaths.push(formatRelativePath(rootPath, outputPath));
    await writeFile(outputPath, `${draft.proposal.proposedText}\n`, "utf8");
  }

  const nextBatch = UpdateDraftBatchSchema.parse({
    ...updateBatch,
    outputPath: formatRelativePath(rootPath, inputPath),
    drafts: updateBatch.drafts.map((draft) => {
      if (draft.proposal.reviewState !== "Approved") {
        return draft;
      }

      return {
        ...draft,
        proposal: {
          ...draft.proposal,
          reviewState: "Published",
        },
      };
    }),
  });

  effects.outputPaths.push(inputPathRelative);
  await writeFile(inputPath, `${JSON.stringify(nextBatch, null, 2)}\n`, "utf8");

  effects.auditEvents.commit = "unknown";
  effects.outputPaths.push(DEFAULT_AUDIT_LOG_PATH);
  await appendAuditEntries({
    action: "publish:commit",
    entries: approvedDrafts.map((draft) => ({
      outputsAffected: [draft.affectedPage.outputPath, inputPathRelative],
      sourcesRead: draft.proposal.sources,
    })),
    rootPath,
  });
  effects.auditEvents.commit = "written";

  for (const pendingEntry of options.additionalAuditEntries ?? []) {
    const auditEvent =
      pendingEntry.action === "publish:pr-prepared"
        ? "prPrepared"
        : pendingEntry.action === "publish:pr-opened"
          ? "prOpened"
          : undefined;
    if (auditEvent) effects.auditEvents[auditEvent] = "unknown";
    if (!effects.outputPaths.includes(DEFAULT_AUDIT_LOG_PATH)) {
      effects.outputPaths.push(DEFAULT_AUDIT_LOG_PATH);
    }
    await appendAuditEntries({
      action: pendingEntry.action,
      entries: pendingEntry.entries,
      rootPath,
    });
    if (auditEvent) effects.auditEvents[auditEvent] = "written";
  }

  const filesToAdd = [
    ...(
      await Promise.all(
        [...allowedStatePaths].map(async (relativePath) =>
          (await pathExists(resolve(rootPath, relativePath)))
            ? relativePath
            : null,
        ),
      )
    ).filter((path): path is string => path !== null),
    ...approvedDrafts.map((draft) => draft.affectedPage.outputPath),
  ];

  effects.gitIndex = "unknown";
  await runGit(rootPath, ["add", ...filesToAdd]);
  effects.gitIndex = "updated";
  effects.localCommit = "unknown";
  await runGit(rootPath, ["commit", "-m", options.message]);
  effects.localCommit = "created";
  const commitHash = await runGit(rootPath, ["rev-parse", "--short", "HEAD"]);
  effects.localCommitHash = commitHash;

  return {
    commitHash,
    effects,
    inputPath: inputPathRelative,
    publishedProposals: approvedDrafts.length,
    publishedStubProposals: approvedDrafts.filter(
      (draft) => draft.proposal.draftKind === "stub",
    ).length,
    outputPaths: approvedPageUpdates.map(({ outputPath }) =>
      formatRelativePath(rootPath, outputPath),
    ),
  };
}

export async function createCommitResult(options: {
  additionalAuditEntries?: readonly PendingAuditEntry[];
  allowHighRisk?: boolean;
  cwd: string;
  inputPath: string;
  message: string;
}): Promise<CommitResult> {
  const effects = createEmptyOperationEffects();

  try {
    return await createCommitResultWithEffects(options, effects);
  } catch (error) {
    if (error instanceof DyknowOperationError) throw error;

    if (effects.localCommit === "not_attempted") {
      effects.localCommit = "not_created";
    }

    throw createOperationError(
      error instanceof Error ? error.message : "Unknown commit error.",
      effects,
    );
  }
}
