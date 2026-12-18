import { stdin, stdout } from "node:process";

import {
  DEFAULT_COMMIT_MESSAGE,
  DEFAULT_PR_BASE_BRANCH,
  DEFAULT_PR_TITLE,
  DEFAULT_REPO_DIFF_OUTPUT_PATH,
  DEFAULT_REPO_MAP_OUTPUT_PATH,
  DEFAULT_REVIEW_AUDIT_LOG_PATH,
  DEFAULT_STATUS_OUTPUT_PATH,
  DEFAULT_UPDATE_OUTPUT_PATH,
  DYKNOW_CONFIG_FILE_NAME,
  DyknowOperationError,
  createAuditLogReport,
  createCommitResult,
  createPrResult,
  createRepoDiff,
  createRepoMapSnapshot,
  createReviewUpdateBatch,
  createStatusReport,
  createUpdateDraftBatch,
  getProposal,
  listProposals,
} from "@dyknow/app";
import {
  DYKNOW_JSON_CONTRACTS,
  type DyknowJsonContract,
  type DyknowReportIssue,
  createDyknowReport,
  createDyknowReportError,
  createDyknowRepositoryContext,
} from "@dyknow/core";

const JSON_RPC_VERSION = "2.0";
const MCP_PROTOCOL_VERSION = "2024-11-05";

type JsonRpcId = number | string | null;

type JsonRpcRequest = {
  id?: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
};

type JsonRpcResponse = {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: unknown;
  error?: {
    code: number;
    message: string;
  };
};

type ToolDefinition = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};

type ToolCallRequest = {
  name: string;
  arguments?: Record<string, unknown>;
};

export type DyknowMcpContext = {
  cwd: string;
};

const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: "dyknow_scan",
    description:
      "Scan the current repository and write the repo map snapshot artifact.",
    inputSchema: {
      type: "object",
      properties: {
        configPath: { type: "string", default: DYKNOW_CONFIG_FILE_NAME },
        outputPath: {
          type: "string",
          default: DEFAULT_REPO_MAP_OUTPUT_PATH,
        },
        failOn: {
          type: "array",
          items: {
            type: "string",
            enum: ["dependency-policy", "parse-error", "secret-pattern"],
          },
          default: [],
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "dyknow_diff",
    description:
      "Compare the current repository to the saved repo map snapshot and write the repo diff artifact.",
    inputSchema: {
      type: "object",
      properties: {
        configPath: { type: "string", default: DYKNOW_CONFIG_FILE_NAME },
        snapshotPath: {
          type: "string",
          default: DEFAULT_REPO_MAP_OUTPUT_PATH,
        },
        outputPath: {
          type: "string",
          default: DEFAULT_REPO_DIFF_OUTPUT_PATH,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "dyknow_update",
    description:
      "Draft update proposals for affected pages and write the update batch artifact.",
    inputSchema: {
      type: "object",
      properties: {
        configPath: { type: "string", default: DYKNOW_CONFIG_FILE_NAME },
        diffPath: {
          type: "string",
          default: DEFAULT_REPO_DIFF_OUTPUT_PATH,
        },
        outputPath: {
          type: "string",
          default: DEFAULT_UPDATE_OUTPUT_PATH,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "dyknow_list_proposals",
    description:
      "Return a lightweight list view of update proposals from the current proposal batch.",
    inputSchema: {
      type: "object",
      properties: {
        inputPath: {
          type: "string",
          default: DEFAULT_UPDATE_OUTPUT_PATH,
        },
        states: {
          type: "array",
          items: {
            type: "string",
            enum: [
              "Drafted",
              "Needs review",
              "Approved",
              "Rejected",
              "Edited",
              "Published",
              "Archived",
              "Escalated",
            ],
          },
          default: [],
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "dyknow_get_proposal",
    description:
      "Return the full proposal, exact proposed text, and affected page details for one page id.",
    inputSchema: {
      type: "object",
      required: ["pageId"],
      properties: {
        inputPath: {
          type: "string",
          default: DEFAULT_UPDATE_OUTPUT_PATH,
        },
        pageId: {
          type: "string",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "dyknow_review_proposal",
    description:
      "Persist a review decision for one proposal, including approve, reject, escalate, edit, skip, and regenerate.",
    inputSchema: {
      type: "object",
      required: ["pageId", "decision"],
      properties: {
        inputPath: {
          type: "string",
          default: DEFAULT_UPDATE_OUTPUT_PATH,
        },
        outputPath: {
          type: "string",
          default: DEFAULT_UPDATE_OUTPUT_PATH,
        },
        pageId: {
          type: "string",
        },
        decision: {
          type: "string",
          enum: [
            "Approved",
            "Rejected",
            "Escalated",
            "Edited",
            "Skipped",
            "Regenerated",
          ],
        },
        proposedText: {
          type: "string",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "dyknow_log",
    description:
      "Read committed and runtime DyKnow audit logs and return the filtered report plus entry counts.",
    inputSchema: {
      type: "object",
      properties: {
        inputPath: {
          type: "string",
          default: DEFAULT_REVIEW_AUDIT_LOG_PATH,
        },
        limit: {
          type: "integer",
          default: 10,
          minimum: 1,
        },
        source: {
          type: "string",
          enum: ["all", "committed", "runtime"],
          default: "all",
        },
        action: {
          type: "string",
          enum: ["all", "review", "publish"],
          default: "all",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "dyknow_status",
    description:
      "Generate the HTML DyKnow progress status report from live repository state and current artifacts.",
    inputSchema: {
      type: "object",
      properties: {
        outputPath: {
          type: "string",
          default: DEFAULT_STATUS_OUTPUT_PATH,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "dyknow_commit",
    description:
      "Apply approved proposals, mark them published, append publish audit entries, and create one git commit.",
    inputSchema: {
      type: "object",
      properties: {
        inputPath: {
          type: "string",
          default: DEFAULT_UPDATE_OUTPUT_PATH,
        },
        message: {
          type: "string",
          default: DEFAULT_COMMIT_MESSAGE,
        },
        allowHighRisk: {
          type: "boolean",
          default: false,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "dyknow_open_pr",
    description:
      "Create a review branch, apply approved proposals, push it, open a GitHub pull request, and append runtime audit evidence.",
    inputSchema: {
      type: "object",
      properties: {
        inputPath: {
          type: "string",
          default: DEFAULT_UPDATE_OUTPUT_PATH,
        },
        base: {
          type: "string",
          default: DEFAULT_PR_BASE_BRANCH,
        },
        branch: {
          type: "string",
        },
        message: {
          type: "string",
          default: DEFAULT_COMMIT_MESSAGE,
        },
        title: {
          type: "string",
          default: DEFAULT_PR_TITLE,
        },
        allowHighRisk: {
          type: "boolean",
          default: false,
        },
      },
      additionalProperties: false,
    },
  },
];

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

function asFailOn(
  value: unknown,
): Array<"dependency-policy" | "parse-error" | "secret-pattern"> {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (item): item is "dependency-policy" | "parse-error" | "secret-pattern" =>
      item === "dependency-policy" ||
      item === "parse-error" ||
      item === "secret-pattern",
  );
}

function asReviewStates(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (
      item,
    ): item is
      | "Drafted"
      | "Needs review"
      | "Approved"
      | "Rejected"
      | "Edited"
      | "Published"
      | "Archived"
      | "Escalated" =>
      item === "Drafted" ||
      item === "Needs review" ||
      item === "Approved" ||
      item === "Rejected" ||
      item === "Edited" ||
      item === "Published" ||
      item === "Archived" ||
      item === "Escalated",
  );
}

function asBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function asPositiveInt(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : fallback;
}

function asLogSource(value: unknown) {
  if (value === "all" || value === "committed" || value === "runtime") {
    return value;
  }

  return "all";
}

function asLogAction(value: unknown) {
  if (value === "all" || value === "review" || value === "publish") {
    return value;
  }

  return "all";
}

function asReviewDecision(value: unknown) {
  if (
    value === "Approved" ||
    value === "Rejected" ||
    value === "Escalated" ||
    value === "Edited" ||
    value === "Skipped" ||
    value === "Regenerated"
  ) {
    return value;
  }

  return undefined;
}

function createTextResult(text: string, structuredContent: unknown) {
  return {
    content: [
      {
        type: "text",
        text,
      },
    ],
    structuredContent,
  };
}

function createSuccessReport(
  contract: DyknowJsonContract,
  cwd: string,
  payload: Record<string, unknown>,
  warnings: readonly DyknowReportIssue[] = [],
) {
  return createDyknowReport({
    contract,
    repository: createDyknowRepositoryContext(cwd),
    ok: true,
    payload,
    warnings,
  });
}

const TOOL_CONTRACTS: Record<string, DyknowJsonContract> = {
  dyknow_scan: DYKNOW_JSON_CONTRACTS.scan,
  dyknow_diff: DYKNOW_JSON_CONTRACTS.diff,
  dyknow_update: DYKNOW_JSON_CONTRACTS.update,
  dyknow_list_proposals: DYKNOW_JSON_CONTRACTS.listProposals,
  dyknow_get_proposal: DYKNOW_JSON_CONTRACTS.getProposal,
  dyknow_review_proposal: DYKNOW_JSON_CONTRACTS.review,
  dyknow_log: DYKNOW_JSON_CONTRACTS.log,
  dyknow_status: DYKNOW_JSON_CONTRACTS.status,
  dyknow_commit: DYKNOW_JSON_CONTRACTS.commit,
  dyknow_open_pr: DYKNOW_JSON_CONTRACTS.pr,
};

function createToolErrorResult(
  contract: DyknowJsonContract,
  cwd: string,
  error: unknown,
) {
  const message =
    error instanceof Error ? error.message : "Unknown DyKnow tool error.";
  const operationError =
    error instanceof DyknowOperationError ? error : undefined;

  return {
    content: [{ type: "text" as const, text: message }],
    isError: true,
    structuredContent: createDyknowReport({
      contract,
      repository: createDyknowRepositoryContext(cwd),
      ok: false,
      ...(operationError ? { payload: operationError.payload } : {}),
      warnings: operationError?.warnings ?? [],
      errors: [
        createDyknowReportError(
          message,
          operationError?.reportCode ?? "command_failed",
        ),
      ],
    }),
  };
}

export function createToolDefinitions(): ToolDefinition[] {
  return TOOL_DEFINITIONS;
}

export async function handleToolCall(
  request: ToolCallRequest,
  context: DyknowMcpContext,
) {
  const args = request.arguments ?? {};

  if (request.name === "dyknow_scan") {
    const result = await createRepoMapSnapshot({
      cwd: context.cwd,
      configPath: asString(args.configPath, DYKNOW_CONFIG_FILE_NAME),
      outputPath: asString(args.outputPath, DEFAULT_REPO_MAP_OUTPUT_PATH),
      failOn: asFailOn(args.failOn),
    });
    const payload = {
      outputPath: result.outputPath,
      configPath: asString(args.configPath, DYKNOW_CONFIG_FILE_NAME),
      filesScanned: result.repoMap.files.length,
      failOn: result.failOn,
    };
    const warnings = result.repoMap.warnings.map((warning) => ({
      code: warning.code,
      message: warning.message,
      ...(warning.path ? { path: warning.path } : {}),
    }));

    if (result.blockingWarningMessage) {
      return createToolErrorResult(
        DYKNOW_JSON_CONTRACTS.scan,
        context.cwd,
        new DyknowOperationError(
          result.blockingWarningMessage,
          payload,
          "fail_on_warning",
          warnings,
        ),
      );
    }

    return createTextResult(
      `Scanned ${result.repoMap.files.length} files and wrote ${result.outputPath}.`,
      createSuccessReport(
        DYKNOW_JSON_CONTRACTS.scan,
        context.cwd,
        payload,
        warnings,
      ),
    );
  }

  if (request.name === "dyknow_diff") {
    const result = await createRepoDiff({
      cwd: context.cwd,
      configPath: asString(args.configPath, DYKNOW_CONFIG_FILE_NAME),
      snapshotPath: asString(args.snapshotPath, DEFAULT_REPO_MAP_OUTPUT_PATH),
      outputPath: asString(args.outputPath, DEFAULT_REPO_DIFF_OUTPUT_PATH),
    });

    return createTextResult(
      `Compared ${result.baseSnapshotPath} and wrote ${result.outputPath}.`,
      createSuccessReport(
        DYKNOW_JSON_CONTRACTS.diff,
        context.cwd,
        {
          outputPath: result.outputPath,
          baseSnapshotPath: result.baseSnapshotPath,
          summary: result.summary,
          affectedPages: result.affectedPages.map((page) => page.pageId),
        },
        result.addedWarnings.map((warning) => ({
          code: warning.code,
          message: warning.message,
          ...(warning.path ? { path: warning.path } : {}),
        })),
      ),
    );
  }

  if (request.name === "dyknow_update") {
    const result = await createUpdateDraftBatch({
      cwd: context.cwd,
      configPath: asString(args.configPath, DYKNOW_CONFIG_FILE_NAME),
      diffPath: asString(args.diffPath, DEFAULT_REPO_DIFF_OUTPUT_PATH),
      outputPath: asString(args.outputPath, DEFAULT_UPDATE_OUTPUT_PATH),
    });

    return createTextResult(
      `Drafted ${result.summary.draftedProposals} proposals and wrote ${result.outputPath}.`,
      createSuccessReport(DYKNOW_JSON_CONTRACTS.update, context.cwd, {
        outputPath: result.outputPath,
        providerId: result.providerId,
        summary: result.summary,
        proposalStates: result.drafts.map((draft) => ({
          pageId: draft.proposal.pageId,
          reviewState: draft.proposal.reviewState,
          risk: draft.proposal.risk,
          confidence: draft.proposal.confidence,
          ...(draft.proposal.draftKind
            ? { draftKind: draft.proposal.draftKind }
            : {}),
        })),
      }),
    );
  }

  if (request.name === "dyknow_list_proposals") {
    const result = await listProposals({
      cwd: context.cwd,
      inputPath: asString(args.inputPath, DEFAULT_UPDATE_OUTPUT_PATH),
      states: asReviewStates(args.states),
    });

    return createTextResult(
      `Loaded ${result.drafts.length} proposal summaries from ${result.inputPath}.`,
      createSuccessReport(DYKNOW_JSON_CONTRACTS.listProposals, context.cwd, {
        inputPath: result.inputPath,
        summary: {
          total: result.batch.drafts.length,
          matching: result.drafts.length,
        },
        proposals: result.drafts.map((draft) => ({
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
      }),
    );
  }

  if (request.name === "dyknow_get_proposal") {
    const pageId = asString(args.pageId, "");

    if (pageId.length === 0) {
      throw new Error("dyknow_get_proposal requires a pageId.");
    }

    const result = await getProposal({
      cwd: context.cwd,
      inputPath: asString(args.inputPath, DEFAULT_UPDATE_OUTPUT_PATH),
      pageId,
    });

    return createTextResult(
      `Loaded the full proposal for ${result.draft.proposal.pageId}.`,
      createSuccessReport(DYKNOW_JSON_CONTRACTS.getProposal, context.cwd, {
        inputPath: result.inputPath,
        affectedPage: result.draft.affectedPage,
        proposal: result.draft.proposal,
      }),
    );
  }

  if (request.name === "dyknow_review_proposal") {
    const pageId = asString(args.pageId, "");
    const decision = asReviewDecision(args.decision);

    if (pageId.length === 0) {
      throw new Error("dyknow_review_proposal requires a pageId.");
    }

    if (!decision) {
      throw new Error("dyknow_review_proposal requires a valid decision.");
    }

    const proposedText = asString(args.proposedText, "");

    if (decision === "Edited" && proposedText.length === 0) {
      throw new Error(
        "dyknow_review_proposal requires proposedText when decision is Edited.",
      );
    }

    const result = await createReviewUpdateBatch({
      all: false,
      cwd: context.cwd,
      decision,
      ...(decision === "Edited" ? { editText: proposedText } : {}),
      launchEditor: false,
      inputPath: asString(args.inputPath, DEFAULT_UPDATE_OUTPUT_PATH),
      outputPath: asString(args.outputPath, DEFAULT_UPDATE_OUTPUT_PATH),
      pageIds: [pageId],
    });

    return createTextResult(
      `Applied ${decision} to ${pageId}.`,
      createSuccessReport(DYKNOW_JSON_CONTRACTS.review, context.cwd, {
        outputPath: result.outputPath,
        decision,
        updatedProposals: result.updatedProposals,
        totalProposals: result.totalDrafts,
        summary: result.summary,
        targets: [pageId],
      }),
    );
  }

  if (request.name === "dyknow_log") {
    const result = await createAuditLogReport({
      cwd: context.cwd,
      inputPath: asString(args.inputPath, DEFAULT_REVIEW_AUDIT_LOG_PATH),
      limit: asPositiveInt(args.limit, 10),
      source: asLogSource(args.source),
      action: asLogAction(args.action),
    });

    return createTextResult(
      result.report,
      createSuccessReport(DYKNOW_JSON_CONTRACTS.log, context.cwd, {
        inputPath: result.inputPath,
        entries: result.entries.map((reportEntry) => ({
          ...reportEntry.entry,
          sourceLabel: reportEntry.source,
          inputPath: reportEntry.inputPath,
        })),
        totalEntries: result.totalEntries,
        shownEntries: result.shownEntries,
        filters: result.filters,
      }),
    );
  }

  if (request.name === "dyknow_status") {
    const result = await createStatusReport({
      cwd: context.cwd,
      outputPath: asString(args.outputPath, DEFAULT_STATUS_OUTPUT_PATH),
    });

    return createTextResult(
      `Generated status report at ${result.outputPath}.`,
      createSuccessReport(DYKNOW_JSON_CONTRACTS.status, context.cwd, {
        outputPath: result.outputPath,
        repoState: result.repoState,
        proposalSummary: result.proposalSummary,
        auditSummary: result.auditSummary,
        outputRegistered: result.outputRegistered,
      }),
    );
  }

  if (request.name === "dyknow_commit") {
    const result = await createCommitResult({
      cwd: context.cwd,
      inputPath: asString(args.inputPath, DEFAULT_UPDATE_OUTPUT_PATH),
      message: asString(args.message, DEFAULT_COMMIT_MESSAGE),
      allowHighRisk: asBoolean(args.allowHighRisk, false),
    });

    return createTextResult(
      `Created commit ${result.commitHash} from approved proposals.`,
      createSuccessReport(DYKNOW_JSON_CONTRACTS.commit, context.cwd, {
        inputPath: result.inputPath,
        commitHash: result.commitHash,
        effects: result.effects,
        publishedProposals: result.publishedProposals,
        publishedStubProposals: result.publishedStubProposals,
        outputPaths: result.outputPaths,
      }),
    );
  }

  if (request.name === "dyknow_open_pr") {
    const branch = asString(args.branch, "");
    const result = await createPrResult({
      cwd: context.cwd,
      inputPath: asString(args.inputPath, DEFAULT_UPDATE_OUTPUT_PATH),
      base: asString(args.base, DEFAULT_PR_BASE_BRANCH),
      ...(branch.length > 0 ? { branch } : {}),
      message: asString(args.message, DEFAULT_COMMIT_MESSAGE),
      title: asString(args.title, DEFAULT_PR_TITLE),
      allowHighRisk: asBoolean(args.allowHighRisk, false),
    });

    return createTextResult(
      `Opened PR ${result.url} from branch ${result.branch}.`,
      createSuccessReport(DYKNOW_JSON_CONTRACTS.pr, context.cwd, {
        base: result.base,
        branch: result.branch,
        commitHash: result.commitHash,
        effects: result.effects,
        publishedProposals: result.publishedProposals,
        publishedStubProposals: result.publishedStubProposals,
        url: result.url,
        outputPaths: result.outputPaths,
        auditEvents: result.auditEvents,
        publishMode: result.publishMode,
      }),
    );
  }

  throw new Error(`Unknown tool: ${request.name}`);
}

function createSuccessResponse(
  id: JsonRpcId,
  result: unknown,
): JsonRpcResponse {
  return {
    jsonrpc: JSON_RPC_VERSION,
    id,
    result,
  };
}

function createErrorResponse(
  id: JsonRpcId,
  code: number,
  message: string,
): JsonRpcResponse {
  return {
    jsonrpc: JSON_RPC_VERSION,
    id,
    error: {
      code,
      message,
    },
  };
}

export async function handleJsonRpcRequest(
  request: JsonRpcRequest,
  context: DyknowMcpContext,
): Promise<JsonRpcResponse | null> {
  if (request.method === "notifications/initialized") {
    return null;
  }

  const id = request.id ?? null;

  try {
    if (request.method === "initialize") {
      return createSuccessResponse(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: "dyknow-mcp",
          version: "0.1.0",
        },
      });
    }

    if (request.method === "tools/list") {
      return createSuccessResponse(id, {
        tools: createToolDefinitions(),
      });
    }

    if (request.method === "tools/call") {
      const toolName = request.params?.name;

      if (typeof toolName !== "string") {
        return createErrorResponse(id, -32602, "Missing tool name.");
      }

      const contract = TOOL_CONTRACTS[toolName];
      if (!contract) {
        return createErrorResponse(id, -32602, `Unknown tool: ${toolName}`);
      }

      try {
        const result = await handleToolCall(
          {
            name: toolName,
            ...((request.params?.arguments &&
            typeof request.params.arguments === "object"
              ? {
                  arguments: request.params.arguments as Record<
                    string,
                    unknown
                  >,
                }
              : {}) as Partial<ToolCallRequest>),
          },
          context,
        );

        return createSuccessResponse(id, result);
      } catch (error) {
        return createSuccessResponse(
          id,
          createToolErrorResult(contract, context.cwd, error),
        );
      }
    }

    return createErrorResponse(id, -32601, `Unknown method: ${request.method}`);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown MCP server error.";
    return createErrorResponse(id, -32000, message);
  }
}

// The MCP stdio transport is newline-delimited JSON. Content-Length framing
// (LSP style) is still accepted so older DyKnow clients keep working.
export type StdioFraming = "newline" | "content-length";

export function formatMessage(
  message: JsonRpcResponse,
  framing: StdioFraming,
): string {
  const body = JSON.stringify(message);

  if (framing === "newline") {
    return `${body}\n`;
  }

  return `Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`;
}

function startsWithHeaderLine(buffer: string, offset: number) {
  const lineEnd = buffer.indexOf("\n", offset);
  const firstLine = buffer.slice(
    offset,
    lineEnd === -1 ? buffer.length : lineEnd,
  );
  return /^[A-Za-z][A-Za-z0-9-]*:/u.test(firstLine);
}

export function parseMessages(buffer: string) {
  const messages: Array<{ request: JsonRpcRequest; framing: StdioFraming }> =
    [];
  let offset = 0;

  while (offset < buffer.length) {
    while (offset < buffer.length && /\s/u.test(buffer.charAt(offset))) {
      offset += 1;
    }

    if (offset >= buffer.length) {
      break;
    }

    // A newline-delimited message starts with a JSON value. Anything that opens
    // with a "Name:" header line is an LSP-style frame, whichever header comes
    // first (Content-Type may precede Content-Length).
    if (
      !/^[[{]/u.test(buffer.charAt(offset)) &&
      startsWithHeaderLine(buffer, offset)
    ) {
      const headerEnd = buffer.indexOf("\r\n\r\n", offset);

      if (headerEnd === -1) {
        break;
      }

      const header = buffer.slice(offset, headerEnd);
      const lengthMatch = header.match(/Content-Length:\s*(\d+)/iu);

      if (!lengthMatch) {
        throw new Error("Missing Content-Length header.");
      }

      const contentLength = Number.parseInt(lengthMatch[1] ?? "0", 10);
      const bodyStart = headerEnd + 4;
      const bodyEnd = bodyStart + contentLength;

      if (buffer.length < bodyEnd) {
        break;
      }

      messages.push({
        request: JSON.parse(buffer.slice(bodyStart, bodyEnd)) as JsonRpcRequest,
        framing: "content-length",
      });
      offset = bodyEnd;
      continue;
    }

    const lineEnd = buffer.indexOf("\n", offset);

    if (lineEnd === -1) {
      break;
    }

    const line = buffer.slice(offset, lineEnd).trim();
    offset = lineEnd + 1;

    if (line) {
      messages.push({
        request: JSON.parse(line) as JsonRpcRequest,
        framing: "newline",
      });
    }
  }

  return { messages, remainder: buffer.slice(offset) };
}

export function startStdioServer(
  context: DyknowMcpContext,
  streams: {
    input?: NodeJS.ReadableStream;
    output?: NodeJS.WritableStream;
  } = {},
) {
  const input = streams.input ?? stdin;
  const output = streams.output ?? stdout;
  let buffer = "";
  // Replies mirror the request's framing; parse errors use the last one seen.
  let lastFraming: StdioFraming = "newline";

  input.setEncoding("utf8");
  input.on("data", async (chunk: string) => {
    buffer += chunk;

    try {
      const parsed = parseMessages(buffer);
      buffer = parsed.remainder;

      for (const message of parsed.messages) {
        lastFraming = message.framing;
        const response = await handleJsonRpcRequest(message.request, context);

        if (response) {
          output.write(formatMessage(response, message.framing));
        }
      }
    } catch (error) {
      const response = createErrorResponse(
        null,
        -32700,
        error instanceof Error ? error.message : "Failed to parse request.",
      );
      output.write(formatMessage(response, lastFraming));
      buffer = "";
    }
  });
}

export {
  DEFAULT_COMMIT_MESSAGE,
  DEFAULT_PR_BASE_BRANCH,
  DEFAULT_PR_TITLE,
  DEFAULT_REPO_DIFF_OUTPUT_PATH,
  DEFAULT_REPO_MAP_OUTPUT_PATH,
  DEFAULT_STATUS_OUTPUT_PATH,
  DEFAULT_UPDATE_OUTPUT_PATH,
  DYKNOW_CONFIG_FILE_NAME,
};
