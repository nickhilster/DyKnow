import { describe, expect, it } from "vitest";
import appManifestJson from "../../app/package.json" with { type: "json" };
import cloudApiManifestJson from "../../cloud-api/package.json" with {
  type: "json",
};
import cloudSharedManifestJson from "../../cloud-shared/package.json" with {
  type: "json",
};
import cloudWebManifestJson from "../../cloud-web/package.json" with {
  type: "json",
};
import coreManifestJson from "../../core/package.json" with { type: "json" };
import mcpManifestJson from "../../mcp-server/package.json" with {
  type: "json",
};
import vscodeManifestJson from "../../vscode-extension/package.json" with {
  type: "json",
};
import cliManifestJson from "../package.json" with { type: "json" };

type PackageManifest = {
  private?: boolean;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
};

const internalWorkspaceManifests: PackageManifest[] = [
  appManifestJson as PackageManifest,
  coreManifestJson as PackageManifest,
  cloudSharedManifestJson as PackageManifest,
  cloudApiManifestJson as PackageManifest,
  cloudWebManifestJson as PackageManifest,
  vscodeManifestJson as PackageManifest,
];
const cliManifest = cliManifestJson as PackageManifest;
const mcpManifest = mcpManifestJson as PackageManifest;
const vscodeManifest = vscodeManifestJson as PackageManifest;

describe("Local package distribution boundary", () => {
  it("does not ship the unsupported VSIX packager", () => {
    expect(vscodeManifest.devDependencies?.["@vscode/vsce"]).toBeUndefined();
    expect(vscodeManifest.scripts?.package).toBeUndefined();
    expect(vscodeManifest.scripts?.["acceptance:phase2"]).toBeUndefined();
  });

  it("keeps internal workspaces private while publishing only CLI and MCP surfaces", () => {
    expect(
      internalWorkspaceManifests.every((manifest) => manifest.private),
    ).toBe(true);
    expect(cliManifest.private).not.toBe(true);
    expect(mcpManifest.private).not.toBe(true);
  });
});
