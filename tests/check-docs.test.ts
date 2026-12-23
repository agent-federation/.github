import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "bun:test";
import {
  llmsInventoryErrors,
  localLinkErrors,
  statusTableErrors,
  type CompatSpec,
  type Registry,
} from "../scripts/check-docs.js";

const spec: CompatSpec = {
  repositories: {
    "contract-builder": {
      pinnedSha: "a".repeat(40),
      provides: ["CORE-000 spec"],
      consumes: ["PAP v0.1 packages"],
    },
  },
  integrationGates: [
    {
      id: "GATE-2",
      name: "CB->PAP pack & verify roundtrip",
      description: "Pack and verify.",
      repos: ["contract-builder"],
    },
  ],
};

const markdown = [
  "| Repository | Role | Pin | Version | Provides | Consumes | Gates |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  "| [contract-builder](https://github.com/agent-federation/contract-builder) | Specification | aaaaaaaaaaaa | 0.1.0 | CORE-000 spec | PAP v0.1 packages | GATE-2 |",
  "",
  "| Gate | Name | Repositories | Description (from `compat-spec.json`) |",
  "| --- | --- | --- | --- |",
  "| GATE-2 | CB->PAP pack & verify roundtrip | contract-builder | Pack and verify. |",
].join("\n");

test("status tables accept an exact copy of compat-spec", () => {
  expect(statusTableErrors(spec, markdown)).toEqual([]);
});

test("status tables reject a paraphrased provides cell", () => {
  const errors = statusTableErrors(spec, markdown.replace("CORE-000 spec", "CORE spec"));
  expect(errors.some((error) => error.includes("provides mismatch"))).toBe(true);
});

test("status tables reject an empty pin", () => {
  const errors = statusTableErrors(spec, markdown.replace("aaaaaaaaaaaa", ""));
  expect(errors.some((error) => error.includes("pin"))).toBe(true);
});

test("llms inventory lists every core repository and nothing else", () => {
  const registry: Registry = {
    projects: [
      {
        classification: "core",
        location: {
          kind: "repository",
          url: "https://github.com/agent-federation/contract-builder",
        },
      },
    ],
  };
  const good =
    "## Repositories\n- contract-builder: https://github.com/agent-federation/contract-builder\n";
  expect(llmsInventoryErrors(registry, good)).toEqual([]);
  const missing = "## Repositories\n- other: https://github.com/agent-federation/other\n";
  expect(
    llmsInventoryErrors(registry, missing).some((error) =>
      error.includes("missing core repository"),
    ),
  ).toBe(true);
});

test("local link guard reports a missing file", () => {
  const root = mkdtempSync(join(tmpdir(), "docs-guard-"));
  try {
    mkdirSync(join(root, "docs"), { recursive: true });
    writeFileSync(join(root, "README.md"), "[a](docs/a.md)\n");
    writeFileSync(join(root, "docs/a.md"), "ok\n");
    expect(localLinkErrors(root)).toEqual([]);
    rmSync(join(root, "docs/a.md"));
    expect(localLinkErrors(root)).toHaveLength(1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
