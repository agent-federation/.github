import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  matchesScopePath,
  parseTaskJson,
  validateGlob,
  validateRepositoryPath,
  validateTaskSemantics,
} from "../scripts/validate-agent-tasks.js";
import { validateJsonSchema, validateSchemaDocument } from "../scripts/validate-specs.js";

const root = resolve(import.meta.dir, "..");
const schema = JSON.parse(readFileSync(resolve(root, ".agent/tasks/task.schema.json"), "utf8"));
const base = JSON.parse(
  readFileSync(resolve(root, ".agent/tasks/examples/valid-bounded-change-task.json"), "utf8"),
);
const invariantRegistry = JSON.parse(
  readFileSync(resolve(root, ".agent/invariants.json"), "utf8"),
) as { invariants: Array<{ id: string }> };
const invariants = new Set<string>(invariantRegistry.invariants.map((item) => item.id));
const taskErrors = (task: unknown) => [
  ...validateJsonSchema(schema, task),
  ...validateTaskSemantics(task, invariants),
];

test("schema document uses the supported schema profile", () =>
  expect(validateSchemaDocument(schema)).toEqual([]));

test("path safety rejects unsafe and malformed paths", () => {
  for (const path of [
    "/etc/passwd",
    "C:/secret",
    "https://example.test/a",
    "../a",
    "a/../b",
    "a\\b",
    "",
    "a//b",
    "a\0b",
  ])
    expect(validateRepositoryPath(path)).toBeTruthy();
  expect(validateRepositoryPath("docs/guide.md")).toBeUndefined();
});

test("star stays within a segment and matching covers the entire path", () => {
  expect(matchesScopePath("src/a.ts", { allowedPaths: ["src/*.ts"], forbiddenPaths: [] })).toBe(
    true,
  );
  expect(
    matchesScopePath("src/nested/a.ts", { allowedPaths: ["src/*.ts"], forbiddenPaths: [] }),
  ).toBe(false);
  expect(matchesScopePath("x/src/a.ts", { allowedPaths: ["src/*.ts"], forbiddenPaths: [] })).toBe(
    false,
  );
});

test("double star crosses segments and question mark matches one character", () => {
  expect(
    matchesScopePath("src/nested/a.ts", { allowedPaths: ["src/**/*.ts"], forbiddenPaths: [] }),
  ).toBe(true);
  expect(matchesScopePath("docs/a.md", { allowedPaths: ["docs/?.md"], forbiddenPaths: [] })).toBe(
    true,
  );
  expect(matchesScopePath("docs/ab.md", { allowedPaths: ["docs/?.md"], forbiddenPaths: [] })).toBe(
    false,
  );
});

test("wildcards match Unicode code points and line terminators within a segment", () => {
  expect(matchesScopePath("docs/😀.md", { allowedPaths: ["docs/?.md"], forbiddenPaths: [] })).toBe(
    true,
  );
  expect(matchesScopePath("docs/\n.md", { allowedPaths: ["docs/?.md"], forbiddenPaths: [] })).toBe(
    true,
  );
  expect(
    matchesScopePath("docs/a\nb.md", { allowedPaths: ["docs/*.md"], forbiddenPaths: [] }),
  ).toBe(true);
});

test("rejects malformed double star, braces, and negation", () => {
  for (const pattern of ["src/a**", "src/{a,b}", "!src/**"])
    expect(validateGlob(pattern)).toBeTruthy();
});

test("scope accepts allowed paths and rejects outside and forbidden paths", () => {
  const scope = { allowedPaths: ["docs/**"], forbiddenPaths: ["docs/private/**"] };
  expect(matchesScopePath("docs/public/a.md", scope)).toBe(true);
  expect(matchesScopePath("src/a.ts", scope)).toBe(false);
  expect(matchesScopePath("docs/private/a.md", scope)).toBe(false);
  expect(
    matchesScopePath("docs/private/a.md", {
      allowedPaths: ["docs/**"],
      forbiddenPaths: ["docs/private/**"],
    }),
  ).toBe(false);
  expect(matchesScopePath("docs/a.md", { allowedPaths: [], forbiddenPaths: [] })).toBe(false);
});

test("valid reference examples pass structural and semantic validation", () => {
  for (const name of ["valid-readonly-task.json", "valid-bounded-change-task.json"]) {
    const task = JSON.parse(readFileSync(resolve(root, `.agent/tasks/examples/${name}`), "utf8"));
    expect(taskErrors(task)).toEqual([]);
  }
});

test("unknown invariant, duplicate local IDs, and missing criteria are rejected", () => {
  const unknown = structuredClone(base);
  unknown.invariants = ["INV-UNKNOWN"];
  expect(taskErrors(unknown).join(" ")).toContain("unknown invariant ID");
  const duplicate = structuredClone(base);
  duplicate.acceptanceCriteria.push({ ...duplicate.acceptanceCriteria[0] });
  expect(taskErrors(duplicate).join(" ")).toContain("duplicate acceptance criterion id");
  const duplicateCheck = structuredClone(base);
  duplicateCheck.verificationPlan.push({ ...duplicateCheck.verificationPlan[0] });
  expect(taskErrors(duplicateCheck).join(" ")).toContain("duplicate verification item id");
  const duplicateInvariant = structuredClone(base);
  duplicateInvariant.invariants = ["INV-COMPAT-SPEC-AUTHORITY", "INV-COMPAT-SPEC-AUTHORITY"];
  expect(taskErrors(duplicateInvariant).join(" ")).toContain("duplicate invariant ID");
  const uniqueInvariants = structuredClone(base);
  uniqueInvariants.invariants = ["INV-COMPAT-SPEC-AUTHORITY", "INV-SKIP-NOT-SUCCESS"];
  expect(taskErrors(uniqueInvariants)).toEqual([]);
  const empty = structuredClone(base);
  empty.acceptanceCriteria = [];
  expect(taskErrors(empty).join(" ")).toContain("at least one acceptance criterion is required");
});

test("unsupported contract version and acceptance mode are rejected", () => {
  const version = structuredClone(base);
  version.contractVersion = "9.0.0";
  expect(taskErrors(version).join(" ")).toContain("unsupported contractVersion");
  const mode = structuredClone(base);
  mode.acceptanceCriteria[0].verificationMode = "automatic";
  expect(taskErrors(mode).length).toBeGreaterThan(0);
});

test("required verification needs an outcome; malformed documents fail schema validation", () => {
  const missingOutcome = structuredClone(base);
  delete missingOutcome.verificationPlan[0].expectedOutcome;
  expect(taskErrors(missingOutcome).join(" ")).toContain("must have expectedOutcome");
  expect(taskErrors({ taskId: "incomplete" }).length).toBeGreaterThan(0);
});

test("malformed JSON reports a clear parse error", () => {
  expect(() => parseTaskJson('{ "taskId": ', "broken-task.json")).toThrow(
    "invalid JSON in broken-task.json",
  );
});

test("all invalid examples demonstrate a validator rejection", () => {
  const names = [
    "invalid-empty-scope-task.json",
    "invalid-malformed-path-task.json",
    "invalid-unsupported-pattern-task.json",
    "invalid-missing-acceptance-task.json",
    "invalid-duplicate-invariant-task.json",
  ];
  for (const name of names) {
    const task = JSON.parse(readFileSync(resolve(root, `.agent/tasks/examples/${name}`), "utf8"));
    expect(taskErrors(task).length).toBeGreaterThan(0);
  }
});
