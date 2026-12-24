import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "bun:test";
import { validateSchemaDocument } from "../scripts/validate-specs.js";
import {
  MATURITY_VALUES,
  STATUS_DIMENSION_STATES,
  type StatusDimension,
  statusSemanticErrors,
  validateProjectStatus,
  vocabularySchemaErrors,
} from "../scripts/validate-maturity.js";

const root = resolve(import.meta.dir, "..");
const schema = JSON.parse(
  readFileSync(resolve(root, "docs/maturity/project-status.schema.json"), "utf8"),
) as Record<string, unknown>;
const example = JSON.parse(
  readFileSync(
    resolve(root, "docs/maturity/examples/implemented-proposed-release-blocked.json"),
    "utf8",
  ),
) as Record<string, unknown>;

function errorsOf(record: unknown): string[] {
  return validateProjectStatus(schema, record);
}

function freshExample(): Record<string, unknown> {
  return structuredClone(example);
}

describe("published maturity vocabulary schema", () => {
  test("schema document uses the supported subset and canonical enums", () => {
    expect(validateSchemaDocument(schema)).toEqual([]);
    expect(vocabularySchemaErrors(schema)).toEqual([]);
  });

  test("published example validates and shows implemented + proposed spec + blocked release", () => {
    expect(errorsOf(example)).toEqual([]);
    expect(example.maturity).toBe("implemented");
    const status = example.status as Record<string, { state: string }>;
    expect(status.specification?.state).toBe("proposed");
    expect(status.release?.state).toBe("blocked");
  });

  test("all six maturity values are accepted with evidence", () => {
    for (const maturity of MATURITY_VALUES) {
      const record = freshExample();
      record.maturity = maturity;
      if (maturity === "blocked") record.blocker = "https://example.org/blocker";
      if (maturity === "deprecated") record.migration = "Use example-replacement instead.";
      expect(errorsOf(record)).toEqual([]);
    }
  });

  test("normative document names every value and the registry surface links it", () => {
    const doc = readFileSync(resolve(root, "docs/maturity/README.md"), "utf8");
    for (const value of MATURITY_VALUES) expect(doc).toContain(`\`${value}\``);
    for (const label of [
      "Implemented",
      "Experimental",
      "Proposed",
      "Research",
      "Blocked",
      "Deprecated",
    ]) {
      expect(doc).toContain(label);
    }
    for (const [dimension, states] of Object.entries(STATUS_DIMENSION_STATES)) {
      expect(doc).toContain(`\`${dimension}\``);
      for (const state of states) expect(doc).toContain(`\`${state}\``);
    }
    expect(readFileSync(resolve(root, "docs/architecture/README.md"), "utf8")).toContain(
      "../maturity/README.md",
    );
    expect(readFileSync(resolve(root, "README.md"), "utf8")).toContain("docs/maturity/README.md");
  });

  test("all dimension states are accepted in their dimension", () => {
    for (const [dimension, states] of Object.entries(STATUS_DIMENSION_STATES)) {
      for (const state of states) {
        const record = freshExample();
        record.status = {
          [dimension]: { state, ref: `https://example.org/${dimension}/${state}` },
        };
        expect(errorsOf(record)).toEqual([]);
      }
    }
  });
});

describe("maturity semantics", () => {
  test("optional status dimensions may be omitted", () => {
    const record = freshExample();
    delete record.status;
    expect(errorsOf(record)).toEqual([]);
  });

  test("rejects unknown or wrongly cased maturity values", () => {
    for (const bad of ["production-ready", "Implemented", "active", "stable"]) {
      const record = freshExample();
      record.maturity = bad;
      expect(errorsOf(record).some((error) => error.includes("expected one of"))).toBe(true);
    }
  });

  test("rejects missing or empty evidence", () => {
    const missing = freshExample();
    delete missing.maturityEvidence;
    expect(
      errorsOf(missing).some((error) =>
        error.includes("missing required property maturityEvidence"),
      ),
    ).toBe(true);

    const empty = freshExample();
    empty.maturityEvidence = [];
    expect(errorsOf(empty).some((error) => error.includes("array has fewer than 1 items"))).toBe(
      true,
    );

    const duplicate = freshExample();
    duplicate.maturityEvidence = ["https://example.org/evidence", "https://example.org/evidence"];
    expect(errorsOf(duplicate).some((error) => error.includes("not unique"))).toBe(true);

    const insecure = freshExample();
    insecure.maturityEvidence = ["http://example.org/evidence"];
    expect(errorsOf(insecure).some((error) => error.includes("pattern"))).toBe(true);
  });

  test("blocked maturity requires a traceable blocker", () => {
    const record = freshExample();
    record.maturity = "blocked";
    expect(
      errorsOf(record).some((error) => error.includes("missing required property blocker")),
    ).toBe(true);

    record.blocker = "https://example.org/blocker";
    expect(errorsOf(record)).toEqual([]);
  });

  test("deprecated maturity requires migration guidance", () => {
    const record = freshExample();
    record.maturity = "deprecated";
    expect(
      errorsOf(record).some((error) => error.includes("missing required property migration")),
    ).toBe(true);

    record.migration = "No replacement; new use is not recommended.";
    expect(errorsOf(record)).toEqual([]);
  });
});

describe("orthogonal status dimensions", () => {
  test("rejects unknown dimensions and unknown fields", () => {
    const unknownDimension = freshExample();
    unknownDimension.status = { popularity: { state: "high", ref: "https://example.org/pop" } };
    expect(
      errorsOf(unknownDimension).some((error) => error.includes("additional property popularity")),
    ).toBe(true);

    const extraField = freshExample();
    extraField.status = {
      deployment: {
        state: "local",
        ref: "https://example.org/local",
        authority: "self",
      },
    };
    expect(
      errorsOf(extraField).some((error) => error.includes("additional property authority")),
    ).toBe(true);
  });

  test("rejects states outside the dimension vocabulary", () => {
    const cases: [StatusDimension, string][] = [
      ["specification", "approved"],
      ["conformance", "pass"],
      ["release", "production-ready"],
      ["deployment", "production-ready"],
    ];
    for (const [dimension, state] of cases) {
      const record = freshExample();
      record.status = { [dimension]: { state, ref: "https://example.org/ref" } };
      expect(errorsOf(record).some((error) => error.includes("expected one of"))).toBe(true);
    }
  });

  test("requires an https ref and state for every asserted dimension", () => {
    const noRef = freshExample();
    noRef.status = { release: { state: "unreleased" } };
    expect(errorsOf(noRef).some((error) => error.includes("missing required property ref"))).toBe(
      true,
    );

    const httpRef = freshExample();
    httpRef.status = { release: { state: "unreleased", ref: "http://example.org/release" } };
    expect(errorsOf(httpRef).some((error) => error.includes("pattern"))).toBe(true);

    const blockedNoRef = freshExample();
    blockedNoRef.status = { release: { state: "blocked" } };
    expect(
      errorsOf(blockedNoRef).some((error) => error.includes("missing required property ref")),
    ).toBe(true);
  });

  test("rejects an empty status block", () => {
    const record = freshExample();
    record.status = {};
    expect(errorsOf(record).some((error) => error.includes("at least one dimension"))).toBe(true);
    expect(statusSemanticErrors(record).length).toBe(1);
  });

  test("rejects a collapsed composite status field", () => {
    const record = freshExample();
    record.productionReady = true;
    expect(
      errorsOf(record).some((error) => error.includes("additional property productionReady")),
    ).toBe(true);

    const composite = freshExample();
    composite.status = { composite: { state: "production-ready", ref: "https://example.org/ref" } };
    expect(
      errorsOf(composite).some((error) => error.includes("additional property composite")),
    ).toBe(true);
  });
});
