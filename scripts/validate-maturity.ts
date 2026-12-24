#!/usr/bin/env bun
import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { validateJsonSchema, validateSchemaDocument } from "./validate-specs.js";

const ROOT = resolve(import.meta.dir, "..");
const SCHEMA_PATH = resolve(ROOT, "docs/maturity/project-status.schema.json");
const EXAMPLES_DIR = resolve(ROOT, "docs/maturity/examples");

export const MATURITY_VALUES = [
  "implemented",
  "experimental",
  "proposed",
  "research",
  "blocked",
  "deprecated",
] as const;

export const STATUS_DIMENSION_STATES = {
  specification: ["draft", "proposed", "ratified", "superseded", "withdrawn"],
  conformance: [
    "conformant",
    "partially-conformant",
    "non-conformant",
    "not-covered",
    "unverified",
    "blocked",
  ],
  release: ["unreleased", "pre-release", "released", "blocked", "yanked"],
  deployment: ["local", "demo", "hosted", "unavailable"],
} as const;

export type StatusDimension = keyof typeof STATUS_DIMENSION_STATES;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function property(schema: unknown, name: string): unknown {
  if (!isObject(schema) || !isObject(schema.properties)) return undefined;
  return schema.properties[name];
}

function enumValues(schema: unknown): unknown[] | undefined {
  if (!isObject(schema) || !Array.isArray(schema.enum)) return undefined;
  return schema.enum;
}

/**
 * Checks that the published schema encodes the canonical vocabulary exactly.
 * The prose definitions in docs/maturity/README.md are normative; this guard
 * keeps the schema from silently drifting from them.
 */
export function vocabularySchemaErrors(schema: unknown): string[] {
  const errors: string[] = [];
  const maturity = enumValues(property(schema, "maturity"));
  if (!maturity || JSON.stringify(maturity) !== JSON.stringify(MATURITY_VALUES)) {
    errors.push(
      `$.properties.maturity.enum must be ${JSON.stringify(MATURITY_VALUES)} (got ${JSON.stringify(maturity ?? null)})`,
    );
  }

  const status = property(schema, "status");
  for (const [dimension, states] of Object.entries(STATUS_DIMENSION_STATES)) {
    const entry = property(status, dimension);
    const state = property(entry, "state");
    const actual = enumValues(state);
    if (!actual || JSON.stringify(actual) !== JSON.stringify(states)) {
      errors.push(
        `$.properties.status.properties.${dimension}.properties.state.enum must be ${JSON.stringify(states)} (got ${JSON.stringify(actual ?? null)})`,
      );
    }
  }
  return errors;
}

/** Semantic rules that the restricted JSON Schema subset cannot express. */
export function statusSemanticErrors(record: unknown): string[] {
  const errors: string[] = [];
  if (!isObject(record)) return errors;
  if (record.status === undefined) return errors;
  if (isObject(record.status) && Object.keys(record.status).length === 0) {
    errors.push("$.status: must declare at least one dimension; omit the field instead");
  }
  return errors;
}

export function validateProjectStatus(schema: unknown, record: unknown): string[] {
  return [...validateJsonSchema(schema, record), ...statusSemanticErrors(record)];
}

function parseJson(path: string, label: string, errors: string[]): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch (error) {
    errors.push(`${label}: invalid JSON: ${(error as Error).message}`);
    return undefined;
  }
}

function main(): void {
  const errors: string[] = [];
  const schemaLabel = relative(ROOT, SCHEMA_PATH);
  const schema = parseJson(SCHEMA_PATH, schemaLabel, errors);
  if (errors.length === 0) {
    for (const error of validateSchemaDocument(schema)) errors.push(`${schemaLabel}: ${error}`);
    for (const error of vocabularySchemaErrors(schema)) errors.push(`${schemaLabel}: ${error}`);
  }

  let examples: string[] = [];
  try {
    examples = readdirSync(EXAMPLES_DIR)
      .filter((name) => name.endsWith(".json"))
      .sort();
  } catch (error) {
    errors.push(
      `examples: cannot read ${relative(ROOT, EXAMPLES_DIR)}: ${(error as Error).message}`,
    );
  }
  if (examples.length === 0) errors.push("examples: at least one valid example is required");

  if (errors.length === 0) {
    for (const name of examples) {
      const path = resolve(EXAMPLES_DIR, name);
      const label = relative(ROOT, path);
      const example = parseJson(path, label, errors);
      if (example === undefined) continue;
      for (const error of validateProjectStatus(schema, example)) errors.push(`${label}: ${error}`);
    }
  }

  if (errors.length > 0) {
    for (const error of errors) console.error(`validate-maturity: ${error}`);
    process.exit(1);
  }
  for (const name of examples) console.log(`validate-maturity: ${name} OK`);
  console.log("validate-maturity: OK");
}

if (import.meta.main) main();
