#!/usr/bin/env node
import { chmod, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const targets = {
  cli: [
    {
      entryPoint: "packages/cli/src/bin.ts",
      outfile: "packages/cli/dist/bin.js",
      includeCloudSync: false,
    },
    {
      entryPoint: "packages/cli/src/bin.ts",
      outfile: "packages/cli/dist/dev-bin.js",
      includeCloudSync: true,
    },
  ],
  "mcp-server": [
    {
      entryPoint: "packages/mcp-server/src/bin.ts",
      outfile: "packages/mcp-server/dist/bin.js",
    },
  ],
};

const targetName = process.argv[2];
const targetBuilds = targets[targetName];

if (!targetBuilds) {
  throw new Error(
    `Unknown binary target "${targetName ?? ""}". Choose cli or mcp-server.`,
  );
}

const workspaceSources = new Map([
  ["@dyknow/app", "packages/app/src/index.ts"],
  ["@dyknow/core", "packages/core/src/index.ts"],
  ["@dyknow/cloud-shared", "packages/cloud-shared/src/index.ts"],
]);

for (const target of targetBuilds) {
  const outfile = resolve(repositoryRoot, target.outfile);
  await mkdir(dirname(outfile), { recursive: true });

  await build({
    entryPoints: [resolve(repositoryRoot, target.entryPoint)],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile,
    sourcemap: false,
    minify: target.includeCloudSync === false,
    logLevel: "info",
    plugins: [
      ...(target.includeCloudSync === false
        ? [
            {
              name: "dyknow-local-release-build-flags",
              setup(buildContext) {
                buildContext.onResolve(
                  { filter: /^\.\/build-flags\.js$/ },
                  () => ({
                    path: "cloud-sync-disabled",
                    namespace: "dyknow-build-flags",
                    sideEffects: false,
                  }),
                );
                buildContext.onLoad(
                  { filter: /.*/, namespace: "dyknow-build-flags" },
                  () => ({
                    contents: "export const INCLUDE_CLOUD_SYNC = false;",
                    loader: "js",
                  }),
                );
                buildContext.onResolve(
                  { filter: /^\.\/cloud-sync-command\.js$/ },
                  () => ({
                    path: "cloud-sync-disabled",
                    namespace: "dyknow-cloud-sync-disabled",
                    sideEffects: false,
                  }),
                );
                buildContext.onLoad(
                  { filter: /.*/, namespace: "dyknow-cloud-sync-disabled" },
                  () => ({ contents: "export {};", loader: "js" }),
                );
              },
            },
          ]
        : []),
      {
        name: "dyknow-workspace-source-bundler",
        setup(buildContext) {
          buildContext.onResolve(
            { filter: /^@dyknow\/(?:app|core|cloud-shared)$/ },
            (args) => {
              const sourcePath = workspaceSources.get(args.path);
              return sourcePath
                ? { path: resolve(repositoryRoot, sourcePath) }
                : null;
            },
          );
        },
      },
    ],
  });

  await chmod(outfile, 0o755);
}
