import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { generateHealthReport, parseDyknowConfig } from "@dyknow/core";

export type MonitorOptions = {
  subcommand?: "status" | "health" | "alert" | "config";
  webhookUrl?: string;
};

const DEFAULTS = {
  stalenessThresholdHours: 24,
  warningThresholdHours: 12,
  criticalThresholdHours: 36,
};

export function parseMonitorOptions(args: readonly string[]): MonitorOptions {
  const result: MonitorOptions = {};
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (
      argument === "status" ||
      argument === "health" ||
      argument === "alert" ||
      argument === "config"
    ) {
      result.subcommand = argument;
      continue;
    }
    if (argument === "--webhook-url") {
      const value = args[index + 1];
      if (!value) throw new Error("Missing value for --webhook-url.");
      result.webhookUrl = value;
      index += 1;
      continue;
    }
    throw new Error(`Unknown monitor option: ${argument}`);
  }
  return result;
}

async function monitoringConfig(cwd: string) {
  try {
    const config = parseDyknowConfig(
      await readFile(resolve(cwd, "dyknow.config.json"), "utf8"),
    );
    return { ...DEFAULTS, ...config.monitoring };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return DEFAULTS;
    throw error;
  }
}

async function report(cwd: string) {
  const monitoring = await monitoringConfig(cwd);
  return generateHealthReport({
    auditLogPath: resolve(cwd, "docs/dyknow/.state/audit-log.jsonl"),
    proposalsPath: resolve(cwd, "docs/dyknow/.state/update-proposals.json"),
    stalenessThresholdHours: monitoring.stalenessThresholdHours,
    warningThresholdHours: monitoring.warningThresholdHours,
  });
}

export async function handleMonitorStatus(cwd: string) {
  const health = await report(cwd);
  return {
    output: JSON.stringify(health, null, 2),
    code: 0,
    data: { action: "status", ...health },
  };
}

export async function handleMonitorHealth(cwd: string) {
  const health = await report(cwd);
  return {
    output: `DyKnow system is ${health.isHealthy ? "healthy" : "unhealthy"} (${health.warningLevel}); ${health.unreviewedProposalCount} unreviewed proposal(s)`,
    code: health.isHealthy ? 0 : 1,
    data: { action: "health", ...health },
  };
}

export async function handleMonitorAlert(cwd: string, webhookUrl?: string) {
  const health = await report(cwd);
  const alert = {
    timestamp: new Date().toISOString(),
    message: "DyKnow monitor health report",
    level: health.warningLevel === "ok" ? "info" : health.warningLevel,
    metadata: health,
  };
  if (webhookUrl) {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(alert),
    });
    if (!response.ok) {
      const error = `Webhook returned status ${response.status}`;
      return {
        output: JSON.stringify({ alert, error }, null, 2),
        code: 1,
        error,
        data: {
          action: "alert",
          alert,
          webhookSent: false,
          webhookStatus: response.status,
        },
      };
    }
    return {
      output: JSON.stringify(alert, null, 2),
      code: 0,
      data: {
        action: "alert",
        alert,
        webhookSent: true,
        webhookStatus: response.status,
      },
    };
  }
  return {
    output: JSON.stringify(alert, null, 2),
    code: 0,
    data: { action: "alert", alert, webhookSent: false },
  };
}

export async function handleMonitorConfig(cwd: string) {
  const monitoring = await monitoringConfig(cwd);
  return {
    output: JSON.stringify({ monitoring }, null, 2),
    code: 0,
    data: { action: "config", monitoring },
  };
}
