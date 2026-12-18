import { basename, resolve } from "node:path";

import { z } from "zod";

export const DYKNOW_JSON_REPORT_VERSION = 1 as const;

export const DYKNOW_JSON_CONTRACTS = {
  init: "dyknow.init",
  scan: "dyknow.scan",
  diff: "dyknow.diff",
  update: "dyknow.update",
  listProposals: "dyknow.list_proposals",
  getProposal: "dyknow.get_proposal",
  review: "dyknow.review",
  log: "dyknow.log",
  status: "dyknow.status",
  commit: "dyknow.commit",
  pr: "dyknow.pr",
  monitor: "dyknow.monitor",
} as const;

const contractNames = Object.values(DYKNOW_JSON_CONTRACTS) as [
  (typeof DYKNOW_JSON_CONTRACTS)[keyof typeof DYKNOW_JSON_CONTRACTS],
  ...(typeof DYKNOW_JSON_CONTRACTS)[keyof typeof DYKNOW_JSON_CONTRACTS][],
];

export const DyknowJsonContractSchema = z.enum(contractNames);

export const DyknowReportIssueSchema = z
  .object({
    code: z.string().min(1),
    message: z.string().min(1),
    path: z.string().min(1).optional(),
  })
  .strict();

export const DyknowRepositoryContextSchema = z
  .object({
    path: z.string().min(1),
    name: z.string().min(1),
  })
  .strict();

export const DyknowOperationEffectsSchema = z
  .object({
    branchName: z.string().min(1).optional(),
    localBranch: z.enum(["not_attempted", "created", "unknown"]),
    localCommit: z.enum([
      "not_attempted",
      "not_created",
      "created",
      "reused",
      "unknown",
    ]),
    localCommitHash: z.string().min(1).optional(),
    gitIndex: z.enum(["unchanged", "updated", "unknown"]),
    remoteBranch: z.enum(["not_attempted", "pushed", "unknown"]),
    pullRequest: z.enum(["not_attempted", "opened", "unknown"]),
    outputPaths: z.array(z.string()),
    auditEvents: z
      .object({
        commit: z.enum(["not_written", "written", "unknown"]),
        prPrepared: z.enum(["not_written", "written", "unknown"]),
        prOpened: z.enum(["not_written", "written", "unknown"]),
      })
      .strict(),
  })
  .strict();

export type DyknowOperationEffects = z.infer<
  typeof DyknowOperationEffectsSchema
>;

const proposalStateSchema = z
  .object({
    pageId: z.string().min(1),
    reviewState: z.string().min(1),
    risk: z.string().min(1),
    confidence: z.string().min(1),
    draftKind: z.string().min(1).optional(),
  })
  .passthrough();

const listProposalSchema = z
  .object({
    pageId: z.string().min(1),
    summary: z.string(),
    reviewState: z.string().min(1),
    risk: z.string().min(1),
    confidence: z.string().min(1),
    draftKind: z.string().min(1).optional(),
    sources: z.array(z.string()),
  })
  .passthrough();

const reportObjectSchema = z.object({}).passthrough();

export const DyknowReportPayloadSchemas: Record<
  DyknowJsonContract,
  z.ZodTypeAny
> = {
  [DYKNOW_JSON_CONTRACTS.init]: z
    .object({
      created: z.array(z.string()),
      mode: z.enum(["connected", "local-only"]),
      projectName: z.string().min(1),
      stackProfile: z.string().min(1),
      redirected: z.array(z.unknown()),
      allowedSources: z.array(z.string()),
      excludedCommonRoots: z.array(z.string()),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.scan]: z
    .object({
      filesScanned: z.number().int().nonnegative(),
      outputPath: z.string().min(1),
      configPath: z.string().min(1),
      failOn: z.array(z.string()),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.diff]: z
    .object({
      baseSnapshotPath: z.string().min(1),
      outputPath: z.string().min(1),
      summary: z
        .object({
          addedFiles: z.number().int().nonnegative(),
          changedFiles: z.number().int().nonnegative(),
          removedFiles: z.number().int().nonnegative(),
        })
        .passthrough(),
      affectedPages: z.array(z.string()),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.update]: z
    .object({
      outputPath: z.string().min(1),
      providerId: z.string().min(1),
      summary: z
        .object({
          draftedProposals: z.number().int().nonnegative(),
          affectedPages: z.number().int().nonnegative(),
        })
        .passthrough(),
      proposalStates: z.array(proposalStateSchema),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.listProposals]: z
    .object({
      inputPath: z.string().min(1),
      summary: z
        .object({
          total: z.number().int().nonnegative(),
          matching: z.number().int().nonnegative(),
        })
        .passthrough(),
      proposals: z.array(listProposalSchema),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.getProposal]: z
    .object({
      inputPath: z.string().min(1),
      affectedPage: reportObjectSchema,
      proposal: reportObjectSchema,
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.review]: z
    .object({
      outputPath: z.string().min(1),
      decision: z.enum([
        "Approved",
        "Rejected",
        "Escalated",
        "Edited",
        "Skipped",
        "Regenerated",
      ]),
      updatedProposals: z.number().int().nonnegative(),
      totalProposals: z.number().int().nonnegative(),
      summary: z.string(),
      targets: z.union([z.literal("all"), z.array(z.string())]),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.log]: z
    .object({
      inputPath: z.string().min(1),
      entries: z.array(reportObjectSchema),
      totalEntries: z.number().int().nonnegative(),
      shownEntries: z.number().int().nonnegative(),
      filters: z
        .object({ source: z.string(), action: z.string() })
        .passthrough(),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.status]: z
    .object({
      outputPath: z.string().min(1),
      repoState: reportObjectSchema,
      proposalSummary: reportObjectSchema,
      auditSummary: reportObjectSchema,
      outputRegistered: z.boolean(),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.commit]: z
    .object({
      inputPath: z.string().min(1),
      commitHash: z.string().min(1),
      effects: DyknowOperationEffectsSchema,
      publishedProposals: z.number().int().nonnegative(),
      publishedStubProposals: z.number().int().nonnegative(),
      outputPaths: z.array(z.string()),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.pr]: z
    .object({
      base: z.string().min(1),
      branch: z.string().min(1),
      commitHash: z.string().min(1),
      effects: DyknowOperationEffectsSchema,
      publishedProposals: z.number().int().nonnegative(),
      publishedStubProposals: z.number().int().nonnegative(),
      url: z.string().min(1),
      outputPaths: z.array(z.string()),
      auditEvents: z
        .object({ prPrepared: z.boolean(), prOpened: z.boolean() })
        .strict(),
      publishMode: z.enum(["approved", "published"]),
    })
    .passthrough(),
  [DYKNOW_JSON_CONTRACTS.monitor]: z
    .object({ action: z.enum(["status", "health", "alert", "config"]) })
    .passthrough(),
};

const DyknowReportEnvelopeFieldsSchema = z
  .object({
    contract: DyknowJsonContractSchema,
    reportVersion: z.literal(DYKNOW_JSON_REPORT_VERSION),
    observedAt: z.string().datetime({ offset: true }),
    repository: DyknowRepositoryContextSchema,
    ok: z.boolean(),
    warnings: z.array(DyknowReportIssueSchema),
    errors: z.array(DyknowReportIssueSchema),
  })
  .passthrough();

export const DyknowReportEnvelopeSchema =
  DyknowReportEnvelopeFieldsSchema.superRefine((report, context) => {
    if (!report.ok && report.errors.length === 0) {
      context.addIssue({
        code: "custom",
        message: "Failed DyKnow reports must contain at least one error.",
        path: ["errors"],
      });
    }

    if (report.ok && report.errors.length > 0) {
      context.addIssue({
        code: "custom",
        message: "Successful DyKnow reports must not contain errors.",
        path: ["errors"],
      });
    }
  });

export type DyknowJsonContract = z.infer<typeof DyknowJsonContractSchema>;
export type DyknowReportIssue = z.infer<typeof DyknowReportIssueSchema>;
export type DyknowRepositoryContext = z.infer<
  typeof DyknowRepositoryContextSchema
>;
export type DyknowReportEnvelope = z.infer<typeof DyknowReportEnvelopeSchema>;

export function createDyknowRepositoryContext(
  cwd: string,
): DyknowRepositoryContext {
  const repositoryPath = resolve(cwd);
  return {
    path: repositoryPath,
    name: basename(repositoryPath) || repositoryPath,
  };
}

export function createDyknowReport<
  TPayload extends Record<string, unknown>,
>(options: {
  contract: DyknowJsonContract;
  repository: DyknowRepositoryContext;
  ok: boolean;
  payload?: TPayload;
  warnings?: readonly DyknowReportIssue[];
  errors?: readonly DyknowReportIssue[];
  observedAt?: string;
}): DyknowReportEnvelope & TPayload {
  const report = {
    ...options.payload,
    contract: options.contract,
    reportVersion: DYKNOW_JSON_REPORT_VERSION,
    observedAt: options.observedAt ?? new Date().toISOString(),
    repository: options.repository,
    ok: options.ok,
    warnings: [...(options.warnings ?? [])],
    errors: [...(options.errors ?? [])],
  };

  const validatedReport = DyknowReportEnvelopeSchema.parse(report);
  const payload = options.payload ?? {};

  if (options.ok) {
    DyknowReportPayloadSchemas[options.contract].parse(payload);
  } else if ("effects" in payload) {
    DyknowOperationEffectsSchema.parse(payload.effects);
  }

  return validatedReport as DyknowReportEnvelope & TPayload;
}

export function createDyknowReportError(
  message: string,
  code = "command_failed",
): DyknowReportIssue {
  return { code, message };
}
