import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  canonicalJson,
  findDuplicateJsonKey,
  hasUnpairedSurrogate,
  loadContributionContext,
  sha256Digest,
  validateContributionPackageDir,
  validateContributionPath,
  validateEvidenceReference,
} from "../scripts/validate-contribution-evidence.js";
import { validateSchemaDocument } from "../scripts/validate-specs.js";

const root = resolve(import.meta.dir, "..");
const contribution = resolve(root, ".agent/contribution");
const context = loadContributionContext(root);

test("contribution schemas use the supported schema profile", () => {
  for (const name of [
    "task",
    "changes",
    "tests",
    "invariant-checks",
    "provenance",
    "limitations",
  ]) {
    const schema = JSON.parse(
      readFileSync(resolve(contribution, `schemas/${name}.schema.json`), "utf8"),
    );
    expect(validateSchemaDocument(schema)).toEqual([]);
  }
});

test("valid minimal and full packages pass", () => {
  for (const name of ["valid-minimal", "valid-full"])
    expect(
      validateContributionPackageDir(resolve(contribution, "examples", name), context),
    ).toEqual([]);
});

test("invalid fixtures are rejected for their intended reason", () => {
  const expected: Record<string, string> = {
    "missing-package-document": "task.json: missing package document",
    "malformed-json": "tests.json: invalid JSON",
    "invalid-task-snapshot-digest": "taskContract.digest does not match",
    "invalid-task-contract": "independent validation determined invalid",
    "mismatched-task-ids": "taskId mismatch across documents",
    "duplicate-change-paths": "duplicate change path",
    "invalid-paths": "path must not contain . or .. segments",
    "required-check-missing-result": "required verificationPlan item has no result",
    "required-check-skipped-as-success": "is skipped and must not carry an exitCode",
    "invalid-status-combination": "is failed but exitCode is 0",
    "unknown-and-duplicate-invariants": "references unknown invariant INV-UNKNOWN",
    "invalid-external-uri": "unsupported evidence reference scheme http:",
    "provenance-assurance-overclaim": "claims authenticated assurance without an authentication",
    "missing-limitations-document": "limitations.json: missing package document",
    "forbidden-approval-field": "forbidden approval, attestation, trust, or verdict field",
  };
  for (const [name, message] of Object.entries(expected)) {
    const errors = validateContributionPackageDir(
      resolve(contribution, "examples", "invalid", name),
      context,
    );
    expect(errors.join("\n")).toContain(message);
  }
});

test("duplicate invariant references are rejected", () => {
  const errors = validateContributionPackageDir(
    resolve(contribution, "examples/invalid/unknown-and-duplicate-invariants"),
    context,
  );
  expect(errors.join("\n")).toContain("duplicate invariant reference");
});

test("path safety rejects unsafe and ambiguous paths", () => {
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
    "a/",
    "a/%2e%2e/b",
    "e\u0301",
    "\ud800",
  ])
    expect(validateContributionPath(path)).toBeTruthy();
  for (const path of ["docs/guide.md", ".agent/contribution/README.md", "a/b/c.json"])
    expect(validateContributionPath(path)).toBeUndefined();
});

test("evidence references are repository-relative, package-relative, or HTTPS", () => {
  for (const reference of [
    "repo:docs/a.md",
    "package:task.json",
    "https://example.test/artifact/1",
  ])
    expect(validateEvidenceReference(reference)).toBeUndefined();
  for (const reference of [
    "http://example.test/a",
    "task.json",
    "file:///etc/passwd",
    "repo:../x",
    "package:/abs",
    "repo:",
    "https://",
    "ftp://example.test/x",
  ])
    expect(validateEvidenceReference(reference)).toBeTruthy();
});

test("task digest covers exact source bytes, not a reserialization", () => {
  const task = JSON.parse(
    readFileSync(resolve(contribution, "examples/valid-minimal/task.json"), "utf8"),
  ) as { taskContract: { source: string; digest: string } };
  const source = task.taskContract.source;
  expect(sha256Digest(source)).toBe(task.taskContract.digest);
  const reserialized = `${JSON.stringify(JSON.parse(source))}`;
  expect(reserialized).not.toBe(source);
  expect(sha256Digest(reserialized)).not.toBe(task.taskContract.digest);
});

test("canonical serialization is deterministic and code-point ordered", () => {
  const first = { b: 1, a: { d: [3, 2], c: "x" } };
  const second = { a: { c: "x", d: [3, 2] }, b: 1 };
  expect(canonicalJson(first)).toBe(canonicalJson(second));
  const ordered = JSON.parse(canonicalJson({ "😀": 1, "\uFFFF": 2 }));
  expect(Object.keys(ordered)).toEqual(["\uFFFF", "😀"]);
});

test("duplicate object member names and unpaired surrogates are rejected", () => {
  expect(findDuplicateJsonKey('{"a":1,"a":2}')).toContain("duplicate object member name");
  expect(findDuplicateJsonKey('{"a":{"b":1},"c":[1,2]}')).toBeUndefined();
  expect(hasUnpairedSurrogate("ok")).toBe(false);
  expect(hasUnpairedSurrogate("\ud800")).toBe(true);
  expect(hasUnpairedSurrogate("😀")).toBe(false);
});

test("all example documents are in canonical form", () => {
  for (const packageName of ["valid-minimal", "valid-full"]) {
    for (const file of [
      "task",
      "changes",
      "tests",
      "invariant-checks",
      "provenance",
      "limitations",
    ]) {
      const path = resolve(contribution, "examples", packageName, `${file}.json`);
      const text = readFileSync(path, "utf8");
      expect(canonicalJson(JSON.parse(text))).toBe(text);
    }
  }
});
