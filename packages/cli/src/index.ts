import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, relative, resolve } from "node:path";
import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";

import {
  DyknowOperationError,
  findExistingWorkspacePathCaseInsensitive,
  listProposals,
} from "@dyknow/app";
import {
  DEFAULT_IGNORED_SOURCE_PATTERNS,
  DEFAULT_REPO_DIFF_OUTPUT_PATH,
  DEFAULT_REPO_MAP_OUTPUT_PATH,
  DEFAULT_ROOT_DOCUMENT_PATTERNS,
  DEFAULT_SOURCE_ROOT_PATTERNS,
  DEFAULT_UPDATE_OUTPUT_PATH,
  DYKNOW_CONFIG_FILE_NAME,
  DYKNOW_CONFIG_SCHEMA_FILE_NAME,
  DYKNOW_JSON_CONTRACTS,
  type DyknowJsonContract,
  type DyknowReportIssue,
  type InitialStackProfile,
  type RepoMapWarning,
  RepoMapWarningCodeSchema,
  createDyknowReport,
  createDyknowReportError,
  createDyknowRepositoryContext,
  createInitialDyknowConfig,
  parseDyknowConfig,
  renderDyknowConfig,
  renderDyknowConfigJsonSchema,
} from "@dyknow/core";

import { INCLUDE_CLOUD_SYNC } from "./build-flags.js";
import { createCommitResult, parseCommitOptions } from "./commit.js";
import { runDemoSmoke } from "./demo-smoke.js";
import { createRepoDiff, parseDiffOptions } from "./diff.js";
import {
  formatRedirectNotice,
  redirectExistingPageOutputs,
} from "./init-safety.js";
import {
  createAuditLogReport,
  parseLogOptions,
  supportsLogSourceFiltering,
} from "./log.js";
import {
  handleMonitorAlert,
  handleMonitorConfig,
  handleMonitorHealth,
  handleMonitorStatus,
  parseMonitorOptions,
} from "./monitor.js";
import { createPrResult, parsePrOptions } from "./pr.js";
import {
  createInteractiveReviewSession,
  createReviewUpdateBatch,
  parseReviewOptions,
} from "./review.js";
import { scanWorkspace } from "./scan.js";
import { resolveWorkspacePath } from "./security.js";
import {
  DEFAULT_STATUS_OUTPUT_PATH,
  createStatusReport,
  parseStatusOptions,
} from "./status.js";
import { createUpdateDraftBatch, parseUpdateOptions } from "./update.js";

export const PLANNED_COMMANDS = [] as const;

type CliWriter = (message: string) => void;

export type CliContext = {
  cwd?: string;
  prompt?: (message: string) => Promise<string>;
  setJsonData?: (data: Record<string, unknown>) => void;
  setJsonErrorCode?: (code: string) => void;
  setJsonWarnings?: (warnings: readonly DyknowReportIssue[]) => void;
  stderr?: CliWriter;
  stdout?: CliWriter;
};

type InitOptions = {
  force: boolean;
  interactive: boolean;
  mode: "connected" | "local-only";
  projectName?: string;
};

type ScanOptions = {
  configPath: string;
  outputPath: string;
  failOn: RepoMapWarning["code"][];
};

function defaultWriter(message: string) {
  console.log(message);
}

async function defaultPrompt(message: string): Promise<string> {
  const terminal = createInterface({ input, output });

  try {
    return (await terminal.question(message)).trim();
  } finally {
    terminal.close();
  }
}

function getContext(context?: CliContext) {
  return {
    cwd: context?.cwd ?? process.cwd(),
    prompt: context?.prompt ?? defaultPrompt,
    stderr: context?.stderr ?? defaultWriter,
    stdout: context?.stdout ?? defaultWriter,
  };
}

async function pathExists(path: string) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function parseInitOptions(args: readonly string[]): InitOptions {
  let force = false;
  let interactive = false;
  let mode: InitOptions["mode"] = "local-only";
  let projectName: string | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--force") {
      force = true;
      continue;
    }

    if (argument === "--connected") {
      mode = "connected";
      continue;
    }

    if (argument === "--interactive") {
      interactive = true;
      continue;
    }

    if (argument === "--project-name") {
      const value = args[index + 1];

      if (!value) {
        throw new Error("Missing value for --project-name.");
      }

      projectName = value;
      index += 1;
      continue;
    }

    throw new Error(`Unknown init option: ${argument}`);
  }

  if (projectName) {
    return { force, interactive, mode, projectName };
  }

  return { force, interactive, mode };
}

type DetectedStack = {
  profile: InitialStackProfile;
  reason: string;
};

async function detectInitialStackProfile(cwd: string): Promise<DetectedStack> {
  const packageJsonPath = resolve(cwd, "package.json");
  const pyprojectPath = resolve(cwd, "pyproject.toml");
  const requirementsPath = resolve(cwd, "requirements.txt");

  if (await pathExists(packageJsonPath)) {
    try {
      const packageJson = JSON.parse(
        await readFile(packageJsonPath, "utf8"),
      ) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const dependencyNames = new Set([
        ...Object.keys(packageJson.dependencies ?? {}),
        ...Object.keys(packageJson.devDependencies ?? {}),
      ]);

      if (dependencyNames.has("next")) {
        return {
          profile: "nextjs",
          reason: 'Detected the "next" package in package.json.',
        };
      }

      if (
        dependencyNames.has("express") ||
        dependencyNames.has("fastify") ||
        dependencyNames.has("@nestjs/core")
      ) {
        return {
          profile: "express",
          reason: "Detected a Node server dependency in package.json.",
        };
      }
    } catch {
      // Fall back to file-based detection below if package.json is invalid.
    }
  }

  if (
    (await pathExists(pyprojectPath)) ||
    (await pathExists(requirementsPath))
  ) {
    return {
      profile: "python",
      reason: "Detected Python dependency manifests in the workspace.",
    };
  }

  if (
    (await pathExists(resolve(cwd, "app"))) ||
    (await pathExists(resolve(cwd, "src", "app"))) ||
    (await pathExists(resolve(cwd, "pages")))
  ) {
    return {
      profile: "nextjs",
      reason: "Detected Next.js-style app or pages directories.",
    };
  }

  if (
    (await pathExists(resolve(cwd, "routes"))) ||
    (await pathExists(resolve(cwd, "src", "routes"))) ||
    (await pathExists(resolve(cwd, "server")))
  ) {
    return {
      profile: "express",
      reason: "Detected server or routes directories in the workspace.",
    };
  }

  return {
    profile: "generic",
    reason:
      "Using generic repo defaults because no specific stack markers were found.",
  };
}

function parseInitModeAnswer(answer: string): InitOptions["mode"] | null {
  const normalized = answer.trim().toLowerCase();

  if (
    normalized === "" ||
    normalized === "local" ||
    normalized === "local-only"
  ) {
    return "local-only";
  }

  if (normalized === "connected") {
    return "connected";
  }

  return null;
}

function parseStackProfileAnswer(answer: string): InitialStackProfile | null {
  const normalized = answer.trim().toLowerCase();

  if (normalized === "" || normalized === "auto") {
    return null;
  }

  if (
    normalized === "generic" ||
    normalized === "nextjs" ||
    normalized === "express" ||
    normalized === "python"
  ) {
    return normalized;
  }

  return null;
}

async function resolveInteractiveInitOptions(
  cwd: string,
  options: InitOptions,
  prompt: (message: string) => Promise<string>,
): Promise<{
  mode: InitOptions["mode"];
  projectName: string;
  stackProfile: InitialStackProfile;
}> {
  const detectedStack = await detectInitialStackProfile(cwd);
  const defaultProjectName = options.projectName ?? basename(cwd);
  let projectName = defaultProjectName;
  let mode = options.mode;
  let stackProfile = detectedStack.profile;

  const projectNameAnswer = await prompt(
    `Project name [${defaultProjectName}]: `,
  );

  if (projectNameAnswer.trim().length > 0) {
    projectName = projectNameAnswer.trim();
  }

  while (true) {
    const modeAnswer = await prompt(`Mode [${mode}] (local-only/connected): `);
    const parsedMode = parseInitModeAnswer(modeAnswer);

    if (parsedMode) {
      mode = parsedMode;
      break;
    }
  }

  while (true) {
    const stackAnswer = await prompt(
      `Stack profile [${detectedStack.profile}] (auto/generic/nextjs/express/python): `,
    );
    const parsedStack = parseStackProfileAnswer(stackAnswer);

    if (parsedStack === null && stackAnswer.trim().length > 0) {
      continue;
    }

    stackProfile = parsedStack ?? detectedStack.profile;
    break;
  }

  return { mode, projectName, stackProfile };
}

function parseScanOptions(args: readonly string[]): ScanOptions {
  let configPath = DYKNOW_CONFIG_FILE_NAME;
  let outputPath = DEFAULT_REPO_MAP_OUTPUT_PATH;
  const failOn = new Set<RepoMapWarning["code"]>();

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--config") {
      const value = args[index + 1];

      if (!value) {
        throw new Error("Missing value for --config.");
      }

      configPath = value;
      index += 1;
      continue;
    }

    if (argument === "--output") {
      const value = args[index + 1];

      if (!value) {
        throw new Error("Missing value for --output.");
      }

      outputPath = value;
      index += 1;
      continue;
    }

    if (argument === "--fail-on") {
      const value = args[index + 1];

      if (!value) {
        throw new Error("Missing value for --fail-on.");
      }

      const parsedCode = RepoMapWarningCodeSchema.safeParse(value);

      if (!parsedCode.success) {
        throw new Error(
          `Invalid value for --fail-on: ${value}. Expected one of ${RepoMapWarningCodeSchema.options.join(
            ", ",
          )}.`,
        );
      }

      failOn.add(parsedCode.data);
      index += 1;
      continue;
    }

    throw new Error(`Unknown scan option: ${argument}`);
  }

  return { configPath, outputPath, failOn: [...failOn] };
}

async function findExcludedCommonRoots(
  cwd: string,
  allowedSources: readonly string[],
): Promise<string[]> {
  const { matchesGlob } = await import("node:path");
  // Warn about these common roots without implicitly allowing them because
  // data directories may contain material a user does not want scanned.
  const optionalSourceRootPatterns = ["data/**", "scripts/**"];
  const probeMap: Array<{ pattern: string; probe: string }> = [
    ...[...DEFAULT_SOURCE_ROOT_PATTERNS, ...optionalSourceRootPatterns].map(
      (pattern) => ({
        pattern,
        probe: pattern.replace(/\/\*\*$/, "/__dyknow_probe"),
      }),
    ),
    ...[...DEFAULT_ROOT_DOCUMENT_PATTERNS].map((pattern) => ({
      pattern,
      probe: pattern,
    })),
  ];
  const excluded: string[] = [];
  for (const { pattern, probe } of probeMap) {
    const checkPath = pattern.endsWith("/**")
      ? resolve(cwd, pattern.replace(/\/\*\*$/, ""))
      : resolve(cwd, probe);
    if (!(await pathExists(checkPath))) {
      continue;
    }
    const isCovered = allowedSources.some((allowed) =>
      matchesGlob(probe, allowed),
    );
    if (!isCovered) {
      excluded.push(pattern);
    }
  }
  return excluded;
}

function formatExcludedRootsNotice(excluded: readonly string[]): string {
  return `Note: common source roots exist on disk but are not covered by allowedSources: ${excluded.join(", ")}. Add them to allowedSources in dyknow.config.json if they contain source material; intentional omission is fine.`;
}

function formatBlockingWarnings(
  warnings: readonly RepoMapWarning[],
  failOn: readonly RepoMapWarning["code"][],
): string | null {
  const blockingWarnings = warnings.filter((warning) =>
    failOn.includes(warning.code),
  );

  if (blockingWarnings.length === 0) {
    return null;
  }

  const counts = new Map<RepoMapWarning["code"], number>();

  for (const warning of blockingWarnings) {
    counts.set(warning.code, (counts.get(warning.code) ?? 0) + 1);
  }

  const summary = [...counts.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([code, count]) => `${count} ${code}`)
    .join(", ");

  return `Blocking warnings prevented a clean scan: ${summary}.`;
}

function getStatusExternalExamplePath(): string {
  return process.platform === "win32"
    ? "C:/temp/dyknow-status.html"
    : "/tmp/dyknow-status.html";
}

function formatHelp(): string {
  const statusExample = getStatusExternalExamplePath();
  const lines = [
    "DyKnow Local CLI",
    "",
    "Implemented commands:",
    "Add --json to supported Local commands for a versioned report (reportVersion 1).",
    "- dyknow init [--force] [--connected] [--interactive] [--project-name <name>]",
    "- dyknow scan [--config <path>] [--output <path>] [--fail-on <dependency-policy|parse-error|secret-pattern>]...",
    "- dyknow diff [--config <path>] [--snapshot <path>] [--output <path>]",
    "- dyknow update [--config <path>] [--diff <path>] [--output <path>]",
    "- dyknow review [--input <path>] [--output <path>] [--approve|--reject|--escalate|--skip|--regenerate] (--all | --page <id>...)",
    "- dyknow review [--input <path>] [--output <path>] --edit --page <id> (--text <value> | --editor)",
    "- dyknow log [--input <path>] [--limit <count>] [--source <all|committed|runtime>] [--action <all|review|publish>]",
    `- dyknow status [--output <path>]  (default: dyknow-progress-status.html at repo root; may appear as an untracked/worktree change if not tracked or ignored; DyKnow does not edit .gitignore; use --output ${statusExample} to keep reports outside the repo)`,
    "- dyknow monitor status|health|config",
    "- dyknow monitor alert [--webhook-url <url>]",
    "- dyknow commit [--input <path>] [--message <text>] [--allow-high-risk]",
    "- dyknow pr [--input <path>] [--base <branch>] [--branch <name>] [--message <text>] [--title <text>] [--allow-high-risk]",
    ...(INCLUDE_CLOUD_SYNC
      ? [
          "- dyknow cloud-sync [--api <url>] [--email <value>] [--password <value>] [--organization <slug>] [--workspace <slug>]",
        ]
      : []),
    "- dyknow demo-smoke [--workspace <path>] [--config <path>] [--handoff <path>] [--checklist <path>] [--index <path>] [--log <path>]",
    "",
    `Default repo diff output: ${DEFAULT_REPO_DIFF_OUTPUT_PATH}`,
    `Default update output: ${DEFAULT_UPDATE_OUTPUT_PATH}`,
    "",
    "Default ignored source patterns:",
    ...DEFAULT_IGNORED_SOURCE_PATTERNS.map((pattern) => `- ${pattern}`),
  ];

  if (PLANNED_COMMANDS.length > 0) {
    lines.push(
      "",
      "Planned commands:",
      ...PLANNED_COMMANDS.map((command) => `- ${command}`),
    );
  }

  return lines.join("\n");
}

async function handleInit(args: readonly string[], context?: CliContext) {
  const { cwd, prompt, stderr, stdout } = getContext(context);
  const options = parseInitOptions(args);
  const configPath = resolve(cwd, DYKNOW_CONFIG_FILE_NAME);
  const schemaPath = resolve(cwd, DYKNOW_CONFIG_SCHEMA_FILE_NAME);

  if (!options.force) {
    const existingTargets = await Promise.all([
      pathExists(configPath),
      pathExists(schemaPath),
    ]);

    if (existingTargets.some(Boolean)) {
      stderr(
        `Refusing to overwrite existing DyKnow config artifacts. Re-run with --force to replace ${relative(
          cwd,
          configPath,
        )} and ${relative(cwd, schemaPath)}.`,
      );
      return 1;
    }
  }

  const detectedStack = await detectInitialStackProfile(cwd);
  const initSelection = options.interactive
    ? await resolveInteractiveInitOptions(cwd, options, prompt)
    : {
        mode: options.mode,
        projectName: options.projectName ?? basename(cwd),
        stackProfile: detectedStack.profile,
      };

  const initialConfig = createInitialDyknowConfig({
    mode: initSelection.mode,
    projectName: initSelection.projectName,
    stackProfile: initSelection.stackProfile,
  });
  const { pages, redirected } = await redirectExistingPageOutputs(
    initialConfig.pages,
    (path) =>
      findExistingWorkspacePathCaseInsensitive(cwd, path, "Page output path"),
  );
  const config = { ...initialConfig, pages };

  await writeFile(schemaPath, renderDyknowConfigJsonSchema(), "utf8");
  await writeFile(configPath, renderDyknowConfig(config), "utf8");

  stdout(
    `Created ${relative(cwd, configPath)} and ${relative(cwd, schemaPath)} for project ${initSelection.projectName} using the ${initSelection.stackProfile} stack profile. ${detectedStack.reason}`,
  );
  stdout(`Configured allowedSources: ${config.allowedSources.join(", ")}`);
  for (const redirect of redirected) {
    stdout(formatRedirectNotice(redirect));
  }
  const excluded = await findExcludedCommonRoots(cwd, config.allowedSources);
  if (excluded.length > 0) {
    stdout(formatExcludedRootsNotice(excluded));
  }
  context?.setJsonData?.({
    created: [relative(cwd, configPath), relative(cwd, schemaPath)],
    mode: initSelection.mode,
    projectName: initSelection.projectName,
    stackProfile: initSelection.stackProfile,
    redirected,
    allowedSources: config.allowedSources,
    excludedCommonRoots: excluded,
  });
  context?.setJsonWarnings?.(
    excluded.map((root) => ({
      code: "common_source_root_excluded",
      message: `Common source root ${root} is not covered by allowedSources.`,
      path: root,
    })),
  );
  return 0;
}

async function handleScan(args: readonly string[], context?: CliContext) {
  const { cwd, stderr, stdout } = getContext(context);

  try {
    const options = parseScanOptions(args);
    const configPath = await resolveWorkspacePath(
      cwd,
      options.configPath,
      "Scan config path",
    );
    const outputPath = await resolveWorkspacePath(
      cwd,
      options.outputPath,
      "Scan output path",
    );
    const configText = await readFile(configPath, "utf8");
    const config = parseDyknowConfig(configText);
    const repoMap = await scanWorkspace({
      config,
      configPath,
      outputPath,
      rootPath: cwd,
    });

    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(
      `${outputPath}`,
      `${JSON.stringify(repoMap, null, 2)}\n`,
      "utf8",
    );
    const failOn = repoMap.warnings
      .filter((warning) => options.failOn.includes(warning.code))
      .map((warning) => warning.code);
    context?.setJsonData?.({
      filesScanned: repoMap.files.length,
      outputPath: relative(cwd, outputPath),
      configPath: relative(cwd, configPath),
      failOn,
    });
    context?.setJsonWarnings?.(
      repoMap.warnings.map((warning) => ({
        code: warning.code,
        message: warning.message,
        ...(warning.path ? { path: warning.path } : {}),
      })),
    );

    stdout(
      `Scanned ${repoMap.files.length} files and wrote ${relative(cwd, outputPath)} with ${repoMap.warnings.length} warning(s).`,
    );
    stdout(`Configured allowedSources: ${config.allowedSources.join(", ")}`);
    {
      const excluded = await findExcludedCommonRoots(
        cwd,
        config.allowedSources,
      );
      if (excluded.length > 0) {
        stdout(formatExcludedRootsNotice(excluded));
      }
    }

    const blockingWarningMessage = formatBlockingWarnings(
      repoMap.warnings,
      options.failOn,
    );

    if (blockingWarningMessage) {
      stderr(blockingWarningMessage);
      return 1;
    }

    return 0;
  } catch (error) {
    stderr(error instanceof Error ? error.message : "Unknown scan error.");
    return 1;
  }
}

async function handleDiff(args: readonly string[], context?: CliContext) {
  const { cwd, stderr, stdout } = getContext(context);

  try {
    const options = parseDiffOptions(args);
    const repoDiff = await createRepoDiff({
      cwd,
      configPath: options.configPath,
      outputPath: options.outputPath,
      snapshotPath: options.snapshotPath,
    });
    const outputPath = repoDiff.outputPath || DEFAULT_REPO_DIFF_OUTPUT_PATH;
    context?.setJsonData?.({
      baseSnapshotPath: repoDiff.baseSnapshotPath,
      outputPath,
      summary: repoDiff.summary,
      affectedPages: repoDiff.affectedPages.map((page) => page.pageId),
    });
    context?.setJsonWarnings?.(
      repoDiff.addedWarnings.map((warning) => ({
        code: warning.code,
        message: warning.message,
        ...(warning.path ? { path: warning.path } : {}),
      })),
    );

    stdout(
      `Compared ${repoDiff.baseSnapshotPath} to the current workspace and wrote ${outputPath} with ${repoDiff.summary.addedFiles} added, ${repoDiff.summary.changedFiles} changed, and ${repoDiff.summary.removedFiles} removed file(s).`,
    );
    return 0;
  } catch (error) {
    stderr(error instanceof Error ? error.message : "Unknown diff error.");
    return 1;
  }
}

async function handleUpdate(args: readonly string[], context?: CliContext) {
  const { cwd, stderr, stdout } = getContext(context);

  try {
    const options = parseUpdateOptions(args);
    const updateBatch = await createUpdateDraftBatch({
      cwd,
      configPath: options.configPath,
      diffPath: options.diffPath,
      outputPath: options.outputPath,
    });
    context?.setJsonData?.({
      outputPath: updateBatch.outputPath,
      providerId: updateBatch.providerId,
      summary: updateBatch.summary,
      proposalStates: updateBatch.drafts.map((draft) => ({
        pageId: draft.proposal.pageId,
        reviewState: draft.proposal.reviewState,
        risk: draft.proposal.risk,
        confidence: draft.proposal.confidence,
        ...(draft.proposal.draftKind
          ? { draftKind: draft.proposal.draftKind }
          : {}),
      })),
    });

    stdout(
      `Drafted ${updateBatch.summary.draftedProposals} update proposal(s) from ${updateBatch.summary.affectedPages} affected page(s) and wrote ${updateBatch.outputPath}.`,
    );
    return 0;
  } catch (error) {
    stderr(error instanceof Error ? error.message : "Unknown update error.");
    return 1;
  }
}

async function handleReview(args: readonly string[], context?: CliContext) {
  const { cwd, stderr, stdout } = getContext(context);

  try {
    const options = parseReviewOptions(args);

    if (options.interactive) {
      const result = await createInteractiveReviewSession({
        cwd,
        inputPath: options.inputPath,
        outputPath: options.outputPath,
        stdout,
        ...(context?.prompt ? { prompt: context.prompt } : {}),
      });

      stdout(
        `Interactive review updated ${result.updatedProposals} proposal(s) and left ${result.remainingProposals} pending in ${result.outputPath}.`,
      );
      return 0;
    }

    const reviewBatchOptions = {
      cwd,
      inputPath: options.inputPath,
      outputPath: options.outputPath,
      pageIds: options.pageIds,
      all: options.all,
      launchEditor: options.launchEditor,
      ...(options.decision ? { decision: options.decision } : {}),
      ...(options.editText ? { editText: options.editText } : {}),
    };
    const result = await createReviewUpdateBatch(reviewBatchOptions);

    if (!result.decision) {
      const proposals = await listProposals({
        cwd,
        inputPath: options.inputPath,
      });
      context?.setJsonData?.({
        inputPath: proposals.inputPath,
        summary: {
          total: proposals.batch.drafts.length,
          matching: proposals.drafts.length,
        },
        proposals: proposals.drafts.map((draft) => ({
          pageId: draft.proposal.pageId,
          summary: draft.proposal.summary,
          reviewState: draft.proposal.reviewState,
          risk: draft.proposal.risk,
          confidence: draft.proposal.confidence,
          ...(draft.proposal.draftKind
            ? { draftKind: draft.proposal.draftKind }
            : {}),
          sources: draft.proposal.sources,
        })),
      });
      stdout(
        `Loaded ${result.totalDrafts} update proposal(s) from ${result.outputPath}: ${result.summary}.`,
      );
      return 0;
    }

    context?.setJsonData?.({
      outputPath: result.outputPath,
      decision: result.decision,
      updatedProposals: result.updatedProposals,
      totalProposals: result.totalDrafts,
      summary: result.summary,
      targets: options.all ? "all" : options.pageIds,
    });

    if (result.decision === "Skipped") {
      stdout(
        `Skipped ${result.updatedProposals} update proposal(s) and left ${result.outputPath} unchanged.`,
      );
      return 0;
    }

    if (result.decision === "Regenerated") {
      stdout(
        `Regenerated ${result.updatedProposals} update proposal(s) and wrote ${result.outputPath}.`,
      );
      return 0;
    }

    stdout(
      `Marked ${result.updatedProposals} update proposal(s) as ${result.decision} and wrote ${result.outputPath}.`,
    );
    return 0;
  } catch (error) {
    stderr(error instanceof Error ? error.message : "Unknown review error.");
    return 1;
  }
}

async function handleLog(args: readonly string[], context?: CliContext) {
  const { cwd, stderr, stdout } = getContext(context);

  try {
    const options = parseLogOptions(args);

    if (
      options.source !== "all" &&
      !supportsLogSourceFiltering(options.inputPath)
    ) {
      stderr(
        `Ignoring --source ${options.source} for custom audit log input ${options.inputPath}. Source filtering only applies to the default merged log view.`,
      );
    }

    const result = await createAuditLogReport({
      cwd,
      inputPath: options.inputPath,
      limit: options.limit,
      source: options.source,
      action: options.action,
    });
    context?.setJsonData?.({
      inputPath: result.inputPath,
      entries: result.entries.map((reportEntry) => ({
        ...reportEntry.entry,
        sourceLabel: reportEntry.source,
        inputPath: reportEntry.inputPath,
      })),
      totalEntries: result.totalEntries,
      shownEntries: result.shownEntries,
      filters: result.filters,
    });

    stdout(result.report);
    return 0;
  } catch (error) {
    stderr(error instanceof Error ? error.message : "Unknown log error.");
    return 1;
  }
}

async function handleCommit(args: readonly string[], context?: CliContext) {
  const { cwd, stderr, stdout } = getContext(context);

  try {
    const options = parseCommitOptions(args);
    const result = await createCommitResult({
      allowHighRisk: options.allowHighRisk,
      cwd,
      inputPath: options.inputPath,
      message: options.message,
    });
    context?.setJsonData?.({
      inputPath: result.inputPath,
      commitHash: result.commitHash,
      effects: result.effects,
      publishedProposals: result.publishedProposals,
      publishedStubProposals: result.publishedStubProposals,
      outputPaths: result.outputPaths,
    });

    stdout(
      `Applied ${result.publishedProposals} approved update proposal(s) and created commit ${result.commitHash}.`,
    );
    if (result.publishedStubProposals > 0) {
      stdout(
        `Note: ${result.publishedStubProposals} of these ${result.publishedStubProposals === 1 ? "is a placeholder stub" : "are placeholder stubs"} from the offline provider, with no generated content. Configure a model provider for real drafts.`,
      );
    }
    return 0;
  } catch (error) {
    if (error instanceof DyknowOperationError) {
      context?.setJsonData?.(error.payload);
      context?.setJsonErrorCode?.(error.reportCode);
    }
    stderr(error instanceof Error ? error.message : "Unknown commit error.");
    return 1;
  }
}

async function handleStatus(args: readonly string[], context?: CliContext) {
  const { cwd, stderr, stdout } = getContext(context);

  try {
    const options = parseStatusOptions(args);
    const result = await createStatusReport({
      allowExternalOutput: options.outputPathExplicit,
      cwd,
      outputPath: options.outputPath,
    });
    context?.setJsonData?.({
      outputPath: result.outputPath,
      repoState: result.repoState,
      proposalSummary: result.proposalSummary,
      auditSummary: result.auditSummary,
      outputRegistered: result.outputRegistered,
    });

    const isExternalOutput =
      result.outputPath.startsWith("/") ||
      /^[A-Za-z]:\//u.test(result.outputPath);
    const isDefaultOutput =
      !isExternalOutput && result.outputPath === DEFAULT_STATUS_OUTPUT_PATH;
    const externalExample = getStatusExternalExamplePath();
    if (isExternalOutput) {
      stdout(
        `Generated DyKnow status report at ${result.outputPath} (outside repository).`,
      );
    } else if (isDefaultOutput) {
      stdout(
        `Generated DyKnow status report at ${result.outputPath} (may appear as an untracked/worktree change if not tracked or ignored; excluded from dyknow commit unless this path is also a configured page output with an approved proposal; edits after generation block commit; DyKnow does not edit .gitignore — use --output ${externalExample} to keep reports outside the repository).`,
      );
    } else {
      stdout(
        `Generated DyKnow status report at ${result.outputPath} (may appear as an untracked/worktree change if not tracked or ignored; excluded from dyknow commit unless this path is also a configured page output with an approved proposal; edits after generation block commit; unrelated unapproved worktree changes still block commit — use --output ${externalExample} to keep reports outside the repository).`,
      );
    }
    return 0;
  } catch (error) {
    stderr(error instanceof Error ? error.message : "Unknown status error.");
    return 1;
  }
}

async function handlePr(args: readonly string[], context?: CliContext) {
  const { cwd, stderr, stdout } = getContext(context);

  try {
    const options = parsePrOptions(args);
    const result = await createPrResult({
      allowHighRisk: options.allowHighRisk,
      cwd,
      base: options.base,
      inputPath: options.inputPath,
      message: options.message,
      title: options.title,
      ...(options.branch ? { branch: options.branch } : {}),
    });
    context?.setJsonData?.({
      base: result.base,
      branch: result.branch,
      commitHash: result.commitHash,
      publishedProposals: result.publishedProposals,
      publishedStubProposals: result.publishedStubProposals,
      url: result.url,
      effects: result.effects,
      auditEvents: result.auditEvents,
      outputPaths: result.outputPaths,
      publishMode: result.publishMode,
    });

    if (result.publishMode === "approved") {
      stdout(
        `Applied ${result.publishedProposals} approved update proposal(s), pushed branch ${result.branch}, and opened PR ${result.url}.`,
      );
      return 0;
    }

    stdout(
      `Reused published DyKnow commit ${result.commitHash}, pushed branch ${result.branch}, and opened PR ${result.url}.`,
    );
    return 0;
  } catch (error) {
    if (error instanceof DyknowOperationError) {
      context?.setJsonData?.(error.payload);
      context?.setJsonErrorCode?.(error.reportCode);
    }
    stderr(error instanceof Error ? error.message : "Unknown pr error.");
    return 1;
  }
}

async function handleMonitor(args: readonly string[], context?: CliContext) {
  const { cwd, stderr, stdout } = getContext(context);
  try {
    const options = parseMonitorOptions(args);
    const result =
      options.subcommand === "health"
        ? await handleMonitorHealth(cwd)
        : options.subcommand === "alert"
          ? await handleMonitorAlert(cwd, options.webhookUrl)
          : options.subcommand === "config"
            ? await handleMonitorConfig(cwd)
            : await handleMonitorStatus(cwd);
    if (context?.setJsonData) {
      context.setJsonData(result.data);
      if (result.code === 0) {
        stdout(result.output);
      } else {
        stderr(
          "error" in result && typeof result.error === "string"
            ? result.error
            : result.output,
        );
      }
    } else {
      (result.code === 0 ? stdout : stderr)(result.output);
    }
    return result.code;
  } catch (error) {
    stderr(error instanceof Error ? error.message : "Unknown monitor error.");
    return 1;
  }
}

export function formatBootstrapStatus(): string {
  return formatHelp();
}

async function dispatchCliCommand(
  args: readonly string[],
  context?: CliContext,
): Promise<number> {
  const { stderr, stdout } = getContext(context);
  const [command, ...commandArgs] = args;

  if (!command || command === "help" || command === "--help") {
    stdout(formatHelp());
    return 0;
  }

  if (command === "init") {
    return handleInit(commandArgs, context);
  }

  if (command === "scan") {
    return handleScan(commandArgs, context);
  }

  if (command === "diff") {
    return handleDiff(commandArgs, context);
  }

  if (command === "update") {
    return handleUpdate(commandArgs, context);
  }

  if (command === "review") {
    return handleReview(commandArgs, context);
  }

  if (command === "log") {
    return handleLog(commandArgs, context);
  }

  if (command === "commit") {
    return handleCommit(commandArgs, context);
  }

  if (command === "status") {
    return handleStatus(commandArgs, context);
  }

  if (command === "monitor") {
    return handleMonitor(commandArgs, context);
  }

  if (command === "pr") {
    return handlePr(commandArgs, context);
  }

  if (INCLUDE_CLOUD_SYNC && command === "cloud-sync") {
    const { handleCloudSync } = await import("./cloud-sync-command.js");
    return handleCloudSync(commandArgs, context);
  }

  if (command === "demo-smoke") {
    return runDemoSmoke(commandArgs, context);
  }

  if (
    PLANNED_COMMANDS.includes(
      `dyknow ${command}` as (typeof PLANNED_COMMANDS)[number],
    )
  ) {
    stderr(`Command not implemented yet: dyknow ${command}`);
    return 1;
  }

  stderr(`Unknown command: ${command}`);
  return 1;
}

const JSON_VALUE_OPTIONS = new Set([
  "--api",
  "--action",
  "--base",
  "--branch",
  "--config",
  "--diff",
  "--email",
  "--input",
  "--limit",
  "--message",
  "--organization",
  "--output",
  "--page",
  "--password",
  "--project-name",
  "--snapshot",
  "--source",
  "--text",
  "--title",
  "--webhook-url",
  "--workspace",
]);

function extractJsonOption(args: readonly string[]) {
  let json = false;
  let duplicate = false;
  const commandArgs: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index] ?? "";
    const previousArgument = index > 0 ? args[index - 1] : undefined;
    if (
      argument === "--json" &&
      !JSON_VALUE_OPTIONS.has(previousArgument ?? "")
    ) {
      if (json) duplicate = true;
      json = true;
      continue;
    }
    commandArgs.push(argument);
  }

  return { commandArgs, duplicate, json };
}

function getJsonContract(
  args: readonly string[],
): DyknowJsonContract | undefined {
  const [command, ...commandArgs] = args;
  if (
    command === "init" ||
    command === "scan" ||
    command === "diff" ||
    command === "update" ||
    command === "log" ||
    command === "status" ||
    command === "commit" ||
    command === "pr"
  ) {
    return DYKNOW_JSON_CONTRACTS[
      command === "pr" ? "pr" : command
    ] as DyknowJsonContract;
  }

  if (command === "review") {
    const mutationFlags = [
      "--approve",
      "--reject",
      "--escalate",
      "--edit",
      "--skip",
      "--regenerate",
    ];
    return mutationFlags.some((flag) => commandArgs.includes(flag))
      ? DYKNOW_JSON_CONTRACTS.review
      : DYKNOW_JSON_CONTRACTS.listProposals;
  }

  if (command === "monitor") return DYKNOW_JSON_CONTRACTS.monitor;
  return undefined;
}

function getJsonInteractionError(args: readonly string[]): string | undefined {
  const [command, ...commandArgs] = args;
  if (command === "init" && commandArgs.includes("--interactive")) {
    return "dyknow init --interactive cannot be combined with --json.";
  }
  if (
    command === "review" &&
    (commandArgs.includes("--interactive") || commandArgs.includes("--editor"))
  ) {
    return "dyknow review --interactive/--editor cannot be combined with --json.";
  }
  return undefined;
}

export async function runCli(
  args: readonly string[],
  context?: CliContext,
): Promise<number> {
  const extracted = extractJsonOption(args);
  if (!extracted.json) return dispatchCliCommand(args, context);

  const contract = getJsonContract(extracted.commandArgs);
  if (!contract) return 1;

  const baseContext = getContext(context);
  const errorLines: string[] = [];
  let payload: Record<string, unknown> | undefined;
  let commandErrorCode: string | undefined;
  let commandWarnings: readonly DyknowReportIssue[] = [];
  const commandContext: CliContext = {
    ...context,
    stdout: () => {},
    stderr: (message) => errorLines.push(message),
    setJsonData: (data) => {
      payload = { ...payload, ...data };
    },
    setJsonErrorCode: (code) => {
      commandErrorCode = code;
    },
    setJsonWarnings: (warnings) => {
      commandWarnings = [...warnings];
    },
  };

  let exitCode = 1;
  const interactionError = getJsonInteractionError(extracted.commandArgs);
  if (extracted.duplicate || interactionError) {
    errorLines.push(
      interactionError ?? "Specify --json only once per command.",
    );
  } else {
    try {
      exitCode = await dispatchCliCommand(
        extracted.commandArgs,
        commandContext,
      );
    } catch (error) {
      errorLines.push(
        error instanceof Error ? error.message : "Unknown command error.",
      );
    }
  }

  const warnings = [...commandWarnings];
  if (exitCode === 0) {
    warnings.push(
      ...errorLines.map((message) =>
        createDyknowReportError(message, "command_warning"),
      ),
    );
  }

  const failOnWarnings =
    extracted.commandArgs[0] === "scan" &&
    Array.isArray(payload?.failOn) &&
    payload.failOn.length > 0;
  let errors =
    exitCode === 0
      ? []
      : errorLines.map((message) =>
          createDyknowReportError(
            message,
            commandErrorCode ??
              (failOnWarnings ? "fail_on_warning" : "command_failed"),
          ),
        );
  if (exitCode !== 0 && errors.length === 0) {
    errors = [createDyknowReportError("Command failed.")];
  }
  if (exitCode === 0 && !payload) {
    exitCode = 1;
    errors = [
      createDyknowReportError(
        "This command completed without a structured JSON result.",
        "missing_json_result",
      ),
    ];
  }

  const report = createDyknowReport({
    contract,
    repository: createDyknowRepositoryContext(baseContext.cwd),
    ok: exitCode === 0,
    ...(payload ? { payload } : {}),
    warnings,
    errors,
  });
  baseContext.stdout(JSON.stringify(report, null, 2));
  return exitCode;
}
