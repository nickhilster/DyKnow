import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import {
  type CloudSyncConfig,
  createCloudSyncResult,
  resolveCloudSyncOptions,
} from "@dyknow/app";
import { DYKNOW_CONFIG_FILE_NAME } from "@dyknow/core";
import type { CliContext } from "./index.js";

type CloudSyncOptions = {
  password?: string;
  apiBaseUrl?: string;
  email?: string;
  organizationSlug?: string;
  workspaceSlug?: string;
};

function getContext(context?: CliContext) {
  const defaultWriter = (message: string) => console.log(message);
  return {
    cwd: context?.cwd ?? process.cwd(),
    stderr: context?.stderr ?? defaultWriter,
    stdout: context?.stdout ?? defaultWriter,
  };
}

function parseCloudSyncOptions(args: readonly string[]): CloudSyncOptions {
  let apiBaseUrl: string | undefined;
  let email: string | undefined;
  let organizationSlug: string | undefined;
  let password: string | undefined;
  let workspaceSlug: string | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--api") {
      const value = args[index + 1];
      if (!value) throw new Error("Missing value for --api.");
      apiBaseUrl = value;
      index += 1;
      continue;
    }

    if (argument === "--email") {
      const value = args[index + 1];
      if (!value) throw new Error("Missing value for --email.");
      email = value;
      index += 1;
      continue;
    }

    if (argument === "--organization") {
      const value = args[index + 1];
      if (!value) throw new Error("Missing value for --organization.");
      organizationSlug = value;
      index += 1;
      continue;
    }

    if (argument === "--password") {
      const value = args[index + 1];
      if (!value) throw new Error("Missing value for --password.");
      password = value;
      index += 1;
      continue;
    }

    if (argument === "--workspace") {
      const value = args[index + 1];
      if (!value) throw new Error("Missing value for --workspace.");
      workspaceSlug = value;
      index += 1;
      continue;
    }

    throw new Error(`Unknown cloud sync option: ${argument}`);
  }

  const result: CloudSyncOptions = {};
  if (apiBaseUrl) result.apiBaseUrl = apiBaseUrl;
  if (email) result.email = email;
  if (organizationSlug) result.organizationSlug = organizationSlug;
  if (password) result.password = password;
  if (workspaceSlug) result.workspaceSlug = workspaceSlug;
  return result;
}

async function readCloudConfig(cwd: string): Promise<CloudSyncConfig> {
  const configPath = resolve(cwd, DYKNOW_CONFIG_FILE_NAME);
  try {
    const raw = JSON.parse(await readFile(configPath, "utf8")) as {
      cloud?: CloudSyncConfig;
    };
    return raw.cloud ?? {};
  } catch {
    return {};
  }
}

export async function handleCloudSync(
  args: readonly string[],
  context?: CliContext,
): Promise<number> {
  const { cwd, stderr, stdout } = getContext(context);

  try {
    const cliOptions = parseCloudSyncOptions(args);
    const configOptions = await readCloudConfig(cwd);
    const resolvedOptions = resolveCloudSyncOptions({
      cli: cliOptions,
      config: configOptions,
      cwd,
    });
    const result = await createCloudSyncResult({
      apiBaseUrl: resolvedOptions.apiBaseUrl,
      ...(resolvedOptions.cwd ? { cwd: resolvedOptions.cwd } : {}),
      email: resolvedOptions.email,
      organizationSlug: resolvedOptions.organizationSlug,
      password: resolvedOptions.password,
      workspaceSlug: resolvedOptions.workspaceSlug,
    });

    stdout(
      `Synced ${result.runsRecorded} run(s), ${result.updateBatchesRecorded} update batch(es), and ${result.eventsRecorded} event(s) to Cloud.`,
    );
    return 0;
  } catch (error) {
    stderr(
      error instanceof Error ? error.message : "Unknown cloud sync error.",
    );
    return 1;
  }
}
