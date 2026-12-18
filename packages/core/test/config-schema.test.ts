import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  DYKNOW_CONFIG_SCHEMA_FILE_NAME,
  buildDyknowConfigJsonSchema,
  createInitialDyknowConfig,
  renderDyknowConfig,
  renderDyknowConfigJsonSchema,
} from "../src/index.js";

describe("DyKnow config schema helpers", () => {
  it("builds a JSON Schema with local-only safeguards", () => {
    const schema = buildDyknowConfigJsonSchema();

    expect(schema.properties).toHaveProperty("projectName");
    expect(schema.properties).toHaveProperty("pages");
    expect(schema.properties).toHaveProperty("dependencyPolicy");
    expect(schema.allOf).toHaveLength(1);
    expect(schema.properties.allowedSources.items).toHaveProperty("pattern");
    expect(schema.properties.ignoredSources.items).toHaveProperty("pattern");
    expect(schema.properties.pages.items.properties.outputPath).toHaveProperty(
      "pattern",
    );
    expect(
      schema.properties.pages.items.properties.sources.items,
    ).toHaveProperty("pattern");
    expect(schema.properties.dependencyPolicy.properties).toHaveProperty(
      "allow",
    );
    expect(schema.properties.dependencyPolicy.properties).toHaveProperty(
      "deny",
    );
    expect(schema.properties.monitoring.properties).toEqual({
      stalenessThresholdHours: {
        type: "integer",
        minimum: 1,
        default: 24,
      },
      warningThresholdHours: {
        type: "integer",
        minimum: 1,
        default: 12,
      },
    });
  });

  it("renders a config file that points at the local schema", () => {
    const rendered = renderDyknowConfig(createInitialDyknowConfig());
    const parsed = JSON.parse(rendered) as {
      $schema?: string;
      cloud?: Record<string, unknown>;
      projectName: string;
    };

    expect(parsed.$schema).toBe(`./${DYKNOW_CONFIG_SCHEMA_FILE_NAME}`);
    expect(parsed.projectName).toBe("DyKnow");
    expect(parsed.cloud).toEqual({});
  });

  it("renders the checked-in JSON schema as parseable, current text", async () => {
    const rendered = renderDyknowConfigJsonSchema();
    const parsed = JSON.parse(rendered) as { title: string };
    const checkedIn = JSON.parse(
      await readFile(
        new URL("../../../dyknow.config.schema.json", import.meta.url),
        "utf8",
      ),
    );

    expect(parsed.title).toBe("DyKnow Config");
    expect(checkedIn).toEqual(JSON.parse(rendered));
  });
});
