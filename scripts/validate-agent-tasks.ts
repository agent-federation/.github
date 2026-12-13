#!/usr/bin/env bun
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateJsonSchema, validateSchemaDocument } from "./validate-specs.js";

const ROOT = resolve(import.meta.dir, "..");
const SCHEMA_PATH = resolve(ROOT, ".agent/tasks/task.schema.json");
const INVARIANTS_PATH = resolve(ROOT, ".agent/invariants.json");
const PERMISSION_STATEMENT =
  "Declared operations describe intent only. The execution host, CI, or runtime is responsible for granting and enforcing actual permissions.";

export function validateRepositoryPath(value: string): string | undefined {
  if (!value) return "path must be non-empty";
  if (value.includes("\0")) return "path must not contain NUL";
  if (value.includes("\\")) return "path must use / separators";
  if (value.startsWith("/")) return "path must not be absolute";
  if (/^[A-Za-z]:/.test(value)) return "path must not have a drive prefix";
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(value)) return "path must not have a URI scheme";
  const segments = value.split("/");
  if (segments.some((part) => part.length === 0)) return "path must not contain empty segments";
  if (segments.some((part) => part === "." || part === ".."))
    return "path must not contain . or .. segments";
  return undefined;
}

export function validateGlob(pattern: string): string | undefined {
  const pathError = validateRepositoryPath(pattern);
  if (pathError) return pathError;
  if (/[{}()[\]!]/.test(pattern)) return "unsupported glob construct";
  const segments = pattern.split("/");
  for (const segment of segments) {
    if (segment.includes("**") && segment !== "**")
      return "** is supported only as a complete segment";
  }
  return undefined;
}

function segmentMatches(pattern: string, value: string): boolean {
  let regex = "^";
  for (const char of pattern) {
    if (char === "*") regex += "[\\s\\S]*";
    else if (char === "?") regex += "[\\s\\S]";
    else regex += char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`${regex}(?![\\s\\S])`, "u").test(value);
}

function globMatches(pattern: string, value: string): boolean {
  const p = pattern.split("/");
  const v = value.split("/");
  const memo = new Map<string, boolean>();
  const visit = (i: number, j: number): boolean => {
    const key = `${i}:${j}`;
    if (memo.has(key)) return memo.get(key)!;
    let result: boolean;
    if (i === p.length) result = j === v.length;
    else if (p[i] === "**") result = visit(i + 1, j) || (j < v.length && visit(i, j + 1));
    else result = j < v.length && segmentMatches(p[i]!, v[j]!) && visit(i + 1, j + 1);
    memo.set(key, result);
    return result;
  };
  return visit(0, 0);
}

export function matchesScopePath(
  value: string,
  scope: { allowedPaths: string[]; forbiddenPaths: string[] },
): boolean {
  if (validateRepositoryPath(value)) return false;
  if (scope.allowedPaths.length === 0) return false;
  if (scope.allowedPaths.some((pattern) => validateGlob(pattern))) return false;
  if (scope.forbiddenPaths.some((pattern) => validateGlob(pattern))) return false;
  return (
    scope.allowedPaths.some((pattern) => globMatches(pattern, value)) &&
    !scope.forbiddenPaths.some((pattern) => globMatches(pattern, value))
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateTaskSemantics(task: unknown, invariantIds: Set<string>): string[] {
  const errors: string[] = [];
  if (!isObject(task)) return ["task must be an object"];
  if (task.contractVersion !== "0.1.0")
    errors.push("unsupported contractVersion; supported version is 0.1.0");
  const scope = task.scope;
  if (isObject(scope)) {
    for (const field of ["allowedPaths", "forbiddenPaths"] as const) {
      const paths = scope[field];
      if (Array.isArray(paths))
        paths.forEach((value, i) => {
          if (typeof value !== "string") return;
          const error = validateGlob(value);
          if (error) errors.push(`scope.${field}[${i}]: ${error}: ${JSON.stringify(value)}`);
        });
    }
    if (Array.isArray(scope.allowedPaths) && scope.allowedPaths.length === 0)
      errors.push("scope.allowedPaths must not be empty");
  }
  if (Array.isArray(task.invariants)) {
    const seenInvariants = new Set<string>();
    task.invariants.forEach((id) => {
      if (typeof id !== "string") return;
      if (!invariantIds.has(id)) errors.push(`unknown invariant ID: ${id}`);
      if (seenInvariants.has(id))
        errors.push(`duplicate invariant ID (duplicate invariant reference): ${id}`);
      seenInvariants.add(id);
    });
  }
  for (const [field, label] of [
    ["acceptanceCriteria", "acceptance criterion"],
    ["verificationPlan", "verification item"],
  ] as const) {
    const entries = task[field];
    if (!Array.isArray(entries)) continue;
    const seen = new Set<string>();
    entries.forEach((entry) => {
      if (!isObject(entry) || typeof entry.id !== "string") return;
      if (seen.has(entry.id)) errors.push(`duplicate ${label} id: ${entry.id}`);
      seen.add(entry.id);
    });
  }
  if (Array.isArray(task.acceptanceCriteria)) {
    if (task.acceptanceCriteria.length === 0)
      errors.push("at least one acceptance criterion is required");
    for (const [index, item] of task.acceptanceCriteria.entries()) {
      if (
        isObject(item) &&
        item.verificationMode !== "machine-checkable" &&
        item.verificationMode !== "human-reviewed"
      )
        errors.push(`acceptanceCriteria[${index}].verificationMode is unsupported`);
    }
  }
  if (Array.isArray(task.verificationPlan))
    task.verificationPlan.forEach((item, index) => {
      if (!isObject(item)) return;
      if (
        item.required === true &&
        (typeof item.expectedOutcome !== "string" || item.expectedOutcome.trim() === "")
      )
        errors.push(`verificationPlan[${index}] is required and must have expectedOutcome`);
      if (item.required !== undefined && typeof item.required !== "boolean")
        errors.push(`verificationPlan[${index}].required must be boolean`);
    });
  if (isObject(task.permissions) && task.permissions.enforcementStatement !== PERMISSION_STATEMENT)
    errors.push(
      "permissions.enforcementStatement must state that actual permissions are host-enforced",
    );
  return errors;
}

export function parseTaskJson(source: string, label: string): unknown {
  try {
    return JSON.parse(source) as unknown;
  } catch (error) {
    throw new Error(`invalid JSON in ${label}: ${(error as Error).message}`);
  }
}

function loadJson(path: string): unknown {
  if (!existsSync(path)) throw new Error(`missing file ${path}`);
  return parseTaskJson(readFileSync(path, "utf8"), path);
}

function main(): void {
  let schema: unknown;
  let invariants: unknown;
  try {
    schema = loadJson(SCHEMA_PATH);
    invariants = loadJson(INVARIANTS_PATH);
  } catch (error) {
    console.error(`validate-agent-tasks: ${(error as Error).message}`);
    process.exit(1);
  }
  const schemaDocErrors = validateSchemaDocument(schema);
  if (schemaDocErrors.length) {
    schemaDocErrors.forEach((e) => {
      console.error(`validate-agent-tasks: ${e}`);
    });
    process.exit(1);
  }
  const invariantIds = new Set(
    isObject(invariants) && Array.isArray(invariants.invariants)
      ? invariants.invariants
          .filter(isObject)
          .map((x) => x.id)
          .filter((x): x is string => typeof x === "string")
      : [],
  );
  const files = process.argv.slice(2);
  if (!files.length)
    files.push(
      resolve(ROOT, ".agent/tasks/examples/valid-readonly-task.json"),
      resolve(ROOT, ".agent/tasks/examples/valid-bounded-change-task.json"),
    );
  let failed = false;
  for (const file of files) {
    let task: unknown;
    try {
      task = loadJson(resolve(ROOT, file));
    } catch (error) {
      console.error(`validate-agent-tasks: ${(error as Error).message}`);
      failed = true;
      continue;
    }
    const errors = [
      ...validateJsonSchema(schema, task),
      ...validateTaskSemantics(task, invariantIds),
    ];
    if (errors.length) {
      errors.forEach((error) => {
        console.error(`validate-agent-tasks: ${file}: ${error}`);
      });
      failed = true;
    } else console.log(`validate-agent-tasks: ${file} OK`);
  }
  if (failed) process.exit(1);
  console.log("validate-agent-tasks: OK");
}

if (import.meta.main) main();
