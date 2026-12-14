import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  canonicalJson,
  compareRfc3339Timestamps,
  findDuplicateJsonKey,
  hasUnpairedSurrogate,
  loadContributionContext,
  parseRfc3339Timestamp,
  sha256Digest,
  validateContributionPackage,
  validateContributionPackageDir,
  validateContributionPath,
  validateEvidenceReference,
} from "../scripts/validate-contribution-evidence.js";
import { validateSchemaDocument } from "../scripts/validate-specs.js";

const root = resolve(import.meta.dir, "..");
const contribution = resolve(root, ".agent/contribution");
const context = loadContributionContext(root);

const documentNames = [
  "task",
  "changes",
  "tests",
  "invariant-checks",
  "provenance",
  "limitations",
] as const;
type DocumentName = (typeof documentNames)[number];

function readPackage(name: string): Partial<Record<DocumentName, unknown>> {
  const documents: Partial<Record<DocumentName, unknown>> = {};
  for (const document of documentNames)
    documents[document] = JSON.parse(
      readFileSync(resolve(contribution, "examples", name, `${document}.json`), "utf8"),
    );
  return documents;
}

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
    "rename-duplicate-destination": "duplicate change path",
    "rename-duplicate-source": "duplicate rename source path",
    "rename-source-vs-destination": "touched path collision",
    "rename-destination-vs-source": "touched path collision",
    "verification-passed-then-failed": "multiple results reference verification plan item",
    "verification-failed-then-passed": "multiple results reference verification plan item",
    "verification-skipped-plus-passed": "multiple results reference verification plan item",
    "duplicate-result-ids": "duplicate result id",
    "multiple-results-optional-plan-item": "multiple results reference verification plan item",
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

test("rename paths are unique across sources and destinations", () => {
  const documents = readPackage("valid-minimal");
  const changes = documents.changes as { changes: unknown[] };
  changes.changes = [
    {
      path: ".agent/contribution/a.json",
      operation: "renamed",
      previousPath: ".agent/contribution/b.json",
    },
    { path: ".agent/contribution/c.json", operation: "modified" },
  ];
  expect(validateContributionPackage(documents, context)).toEqual([]);
});

test("duplicate plan results cannot produce an ambiguous requiredChecksPassed summary", () => {
  const documents = readPackage("valid-minimal");
  const tests = documents.tests as {
    results: Array<Record<string, unknown>>;
    summary: Record<string, unknown>;
  };
  const failed = structuredClone(tests.results[0]!);
  failed.id = "RESULT-VP-MAP-FAILED";
  failed.status = "failed";
  failed.exitCode = 1;
  tests.results.unshift(failed);
  tests.summary = {
    passed: 1,
    failed: 1,
    skipped: 0,
    notRun: 0,
    requiredChecksPassed: true,
  };
  const errors = validateContributionPackage(documents, context).join("\n");
  expect(errors).toContain("multiple results reference verification plan item");
  expect(errors).toContain("summary.requiredChecksPassed");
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
    "https://example.test:443/a?b=c#d",
    "https://sub.example.test/path/@user",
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
    "https://user@example.test/a",
    "https://user:pass@example.test/a",
    "https://example.test@evil.test/a",
    "https://example.test\\@evil.test/a",
    "https://example.test/a b",
    " https://example.test/a",
    "https://example.test/a\\b",
  ])
    expect(validateEvidenceReference(reference)).toBeTruthy();
});

test("timestamps require real RFC 3339 components and announced leap seconds", () => {
  for (const timestamp of [
    "2025-02-29T00:00:00Z",
    "2026-04-31T00:00:00Z",
    "2026-13-01T00:00:00Z",
    "2026-00-10T00:00:00Z",
    "2026-01-00T00:00:00Z",
    "2026-01-01T24:00:00Z",
    "2026-01-01T00:60:00Z",
    "2026-01-01T00:00:61Z",
    "2026-01-01T12:00:60Z",
    "2026-01-01T00:00:00+24:00",
    "2026-01-01T00:00:00+00:60",
    "2026-01-01T00:00:00",
    "2026-12-31T22:59:60Z",
    "2026-12-15T23:59:60Z",
    "2016-12-31T23:59:60+01:00",
    "2017-01-01T00:59:60Z",
    "2016-12-30T23:59:60Z",
    "2026-04-30T23:59:60Z",
    "2026-12-31T23:59:60Z",
    "2027-06-30T23:59:60Z",
  ])
    expect(parseRfc3339Timestamp(timestamp)).toBeUndefined();
  for (const timestamp of [
    "2024-02-29T00:00:00Z",
    "2026-12-13T22:00:00+03:00",
    "2026-12-13T22:00:00.123Z",
    "2015-06-30T23:59:60Z",
    "2016-12-31T23:59:60Z",
    "2017-01-01T00:59:60+01:00",
    "2016-12-31T18:29:60-05:30",
  ])
    expect(parseRfc3339Timestamp(timestamp)).toBeDefined();

  const parse = (value: string) => {
    const timestamp = parseRfc3339Timestamp(value);
    expect(timestamp).toBeDefined();
    return timestamp!;
  };
  const compare = (a: string, b: string) => compareRfc3339Timestamps(parse(a), parse(b));

  expect(compare("2026-01-01T00:00:00Z", "2026-01-01T00:00:01Z")).toBeLessThan(0);
  expect(compare("2026-01-01T00:00:01Z", "2026-01-01T00:00:00.999Z")).toBeGreaterThan(0);
  expect(parse("1970-01-01T00:00:00Z")).toEqual({
    referenceSecond: 0,
    leapPhase: 0,
    fraction: "",
  });
  expect(compare("2026-12-13T22:00:00+03:00", "2026-12-13T19:00:00Z")).toBe(0);

  expect(compare("2016-12-31T23:59:60Z", "2017-01-01T00:00:00Z")).toBeLessThan(0);
  expect(compare("2016-12-31T23:59:60Z", "2016-12-31T23:59:59Z")).toBeGreaterThan(0);
  expect(compare("2016-12-31T23:59:59.9Z", "2016-12-31T23:59:60Z")).toBeLessThan(0);
  expect(compare("2016-12-31T23:59:60.2Z", "2016-12-31T23:59:60.5Z")).toBeLessThan(0);
  expect(compare("2016-12-31T23:59:60.5Z", "2017-01-01T00:00:00Z")).toBeLessThan(0);
  expect(compare("2016-12-31T23:59:60Z", "2017-01-01T00:59:60+01:00")).toBe(0);
  expect(compare("2016-12-31T23:59:60Z", "2016-12-31T18:29:60-05:30")).toBe(0);
  expect(compare("2016-12-31T23:59:60.25Z", "2017-01-01T00:59:60.25+01:00")).toBe(0);

  const longFractionA = "2026-01-01T00:00:00.1234567890123456789012345678901Z";
  const longFractionB = "2026-01-01T00:00:00.1234567890123456789012345678902Z";
  expect(compare(longFractionA, longFractionB)).toBeLessThan(0);
  expect(parse(longFractionA).fraction).toBe("1234567890123456789012345678901");
  expect(compare("2026-01-01T00:00:00.5Z", "2026-01-01T00:00:00.50Z")).toBe(0);
  expect(compare("2026-01-01T00:00:00.1200Z", "2026-01-01T00:00:00.12Z")).toBe(0);
  expect(parse("2026-01-01T00:00:00.1200Z").fraction).toBe("12");
  expect(compare("2026-01-01T00:00:00.05Z", "2026-01-01T00:00:00.5Z")).toBeLessThan(0);
  expect(
    compare(
      "2016-12-31T23:59:59.9999999999999999999999Z",
      "2016-12-31T23:59:60.0000000000000000000001Z",
    ),
  ).toBeLessThan(0);
  expect(
    compare(
      "2016-12-31T23:59:60.0000000000000000000001Z",
      "2017-01-01T00:00:00.0000000000000000000001Z",
    ),
  ).toBeLessThan(0);
  expect(
    compare(
      "2016-12-31T23:59:60.12345678901234567890Z",
      "2017-01-01T00:59:60.12345678901234567890+01:00",
    ),
  ).toBe(0);
  expect(
    compare(
      "2016-12-31T23:59:60.12345678901234567890Z",
      "2016-12-31T23:59:60.12345678901234567891Z",
    ),
  ).toBeLessThan(0);
});

test("a leap-second finishedAt cannot pass a later startedAt", () => {
  const documents = readPackage("valid-minimal");
  const tests = documents.tests as { results: Array<Record<string, unknown>> };
  tests.results[0]!.startedAt = "2017-01-01T00:00:00Z";
  tests.results[0]!.finishedAt = "2016-12-31T23:59:60Z";
  expect(validateContributionPackage(documents, context).join("\n")).toContain(
    "finishedAt precedes startedAt",
  );

  const ordered = readPackage("valid-minimal");
  const orderedTests = ordered.tests as { results: Array<Record<string, unknown>> };
  orderedTests.results[0]!.startedAt = "2016-12-31T23:59:60Z";
  orderedTests.results[0]!.finishedAt = "2017-01-01T00:00:00Z";
  expect(validateContributionPackage(ordered, context)).toEqual([]);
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

  const integerLike = canonicalJson({ 2: "two", 10: "ten" });
  expect(integerLike.indexOf('"10"')).toBeLessThan(integerLike.indexOf('"2"'));
  const nestedIntegerLike = canonicalJson({ outer: { 2: "two", 10: "ten" } });
  expect(nestedIntegerLike.indexOf('"10"')).toBeLessThan(nestedIntegerLike.indexOf('"2"'));

  const unicode = canonicalJson({ "😀": 1, "\uFFFF": 2, a: 3 });
  expect(unicode.indexOf(JSON.stringify("a"))).toBeLessThan(
    unicode.indexOf(JSON.stringify("\uFFFF")),
  );
  expect(unicode.indexOf(JSON.stringify("\uFFFF"))).toBeLessThan(
    unicode.indexOf(JSON.stringify("😀")),
  );

  const nested = JSON.parse(canonicalJson({ z: { b: 1, a: 2 } })) as { z: Record<string, number> };
  expect(Object.keys(nested.z)).toEqual(["a", "b"]);

  const escaped = { 'key"': 'value"\\\n\t', control: "\u0001" };
  const escapedText = canonicalJson(escaped);
  expect(escapedText).toContain(`${JSON.stringify('key"')}: ${JSON.stringify('value"\\\n\t')}`);
  expect(escapedText).toContain(`"control": ${JSON.stringify("\u0001")}`);

  expect((JSON.parse(canonicalJson({ a: [3, 1, 2] })) as { a: number[] }).a).toEqual([3, 1, 2]);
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

test("all readable fixture documents are in canonical form", () => {
  const invalidRoot = resolve(contribution, "examples", "invalid");
  for (const entry of readdirSync(invalidRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const directory = resolve(invalidRoot, entry.name);
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json")) continue;
      const text = readFileSync(resolve(directory, file), "utf8");
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        continue;
      }
      expect(canonicalJson(parsed)).toBe(text);
    }
  }
});
