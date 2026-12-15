import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import { resolveGitLocalPath } from "./audit.js";
import { formatRelativePath, resolveWorkspacePath } from "./security.js";

export const DYKNOW_STATUS_REPORT_MARKER = "<!-- dyknow-status-report:v1 -->";
export const DYKNOW_STATUS_REPORT_PREFIX = `<!doctype html>\n${DYKNOW_STATUS_REPORT_MARKER}\n`;

const STATUS_REPORT_REGISTRY_ROOT = "dyknow/status-reports";

type StatusReportRegistration = {
  version: 1;
  path: string;
  sha256: string;
};

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function getRegistrationPath(relativePath: string): string {
  const pathHash = sha256(relativePath);
  return `${STATUS_REPORT_REGISTRY_ROOT}/${pathHash}.json`;
}

function isStatusReportRegistration(
  value: unknown,
  expectedPath: string,
): value is StatusReportRegistration {
  if (!value || typeof value !== "object") {
    return false;
  }

  const record = value as Record<string, unknown>;
  return (
    record.version === 1 &&
    record.path === expectedPath &&
    typeof record.sha256 === "string" &&
    /^[a-f0-9]{64}$/u.test(record.sha256)
  );
}

async function resolveStatusReportPaths(
  rootPath: string,
  relativePath: string,
) {
  const absoluteRoot = resolve(rootPath);
  const absoluteReportPath = await resolveWorkspacePath(
    absoluteRoot,
    relativePath,
    "Status report path",
  );
  const normalizedRelativePath = formatRelativePath(
    absoluteRoot,
    absoluteReportPath,
  );
  const registrationPath = await resolveGitLocalPath(
    absoluteRoot,
    getRegistrationPath(normalizedRelativePath),
  );

  return { absoluteReportPath, normalizedRelativePath, registrationPath };
}

export async function registerGeneratedStatusReport(options: {
  content: string;
  rootPath: string;
  relativePath: string;
}): Promise<void> {
  const { normalizedRelativePath, registrationPath } =
    await resolveStatusReportPaths(options.rootPath, options.relativePath);
  if (!registrationPath) {
    throw new Error(
      "Could not resolve a safe Git-local status-report registration path.",
    );
  }

  const registration: StatusReportRegistration = {
    version: 1,
    path: normalizedRelativePath,
    sha256: sha256(options.content),
  };
  await mkdir(dirname(registrationPath), { recursive: true });
  await writeFile(
    registrationPath,
    `${JSON.stringify(registration)}\n`,
    "utf8",
  );
}

export async function isRegisteredGeneratedStatusReport(
  rootPath: string,
  relativePath: string,
): Promise<boolean> {
  const { absoluteReportPath, normalizedRelativePath, registrationPath } =
    await resolveStatusReportPaths(rootPath, relativePath);
  if (!registrationPath) {
    return false;
  }

  let registrationText: string;
  try {
    registrationText = await readFile(registrationPath, "utf8");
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

  let registrationValue: unknown;
  try {
    registrationValue = JSON.parse(registrationText);
  } catch {
    return false;
  }
  if (!isStatusReportRegistration(registrationValue, normalizedRelativePath)) {
    return false;
  }

  let reportContent: string;
  try {
    reportContent = await readFile(absoluteReportPath, "utf8");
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

  return (
    reportContent.startsWith(DYKNOW_STATUS_REPORT_PREFIX) &&
    sha256(reportContent) === registrationValue.sha256
  );
}
