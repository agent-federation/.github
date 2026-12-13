#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const COMPAT_SPEC_PATH = resolve(ROOT, "compat-spec.json");
const SCHEMA_PATH = resolve(ROOT, "specs/well-known-agent-federation.schema.json");
const EXAMPLE_PATH = resolve(ROOT, "specs/examples/gateway.agent-federation.json");
const LLMS_PATH = resolve(ROOT, "llms.txt");

function fail(message: string): never {
  console.error(`validate-specs: ${message}`);
  process.exit(1);
}

function loadJson<T>(path: string): T {
  if (!existsSync(path)) fail(`missing file: ${path}`);
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch (err) {
    fail(`invalid JSON in ${path}: ${(err as Error).message}`);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function validateTopology(spec: Record<string, unknown>): void {
  const topology = spec.topology;
  if (!isObject(topology)) fail("compat-spec.json: topology must be an object");

  const rootWitness = topology.rootWitness;
  if (!isObject(rootWitness)) fail("compat-spec.json: topology.rootWitness must be an object");
  if (rootWitness.url !== "https://zae.life")
    fail("compat-spec.json: topology.rootWitness.url must be https://zae.life");
  if (rootWitness.role !== "observer-map")
    fail("compat-spec.json: topology.rootWitness.role must be observer-map");
  if (rootWitness.trustLevel !== "telemetry-only")
    fail("compat-spec.json: topology.rootWitness.trustLevel must be telemetry-only");

  const nodes = topology.federationNodes;
  if (!Array.isArray(nodes)) fail("compat-spec.json: topology.federationNodes must be an array");

  const ids = new Set<string>();
  const requiredIds = new Set(["node:gateway", "node:verify", "node:registry", "node:spec"]);
  for (const [index, raw] of nodes.entries()) {
    if (!isObject(raw)) fail(`compat-spec.json: federationNodes[${index}] must be an object`);
    if (typeof raw.id !== "string" || raw.id.length === 0)
      fail(`compat-spec.json: federationNodes[${index}].id must be a non-empty string`);
    if (ids.has(raw.id)) fail(`compat-spec.json: duplicate federation node id ${raw.id}`);
    ids.add(raw.id);
    if (typeof raw.origin !== "string" || !isUrl(raw.origin))
      fail(`compat-spec.json: federationNodes[${index}].origin must be a URL`);
    if (raw.status !== "live" && raw.status !== "planned")
      fail(`compat-spec.json: federationNodes[${index}].status must be live or planned`);
    if (typeof raw.repo !== "string" || raw.repo.length === 0)
      fail(`compat-spec.json: federationNodes[${index}].repo must be a non-empty string`);
    if (raw.endpoints !== undefined) {
      if (
        !Array.isArray(raw.endpoints) ||
        raw.endpoints.some((endpoint) => typeof endpoint !== "string" || !endpoint.startsWith("/"))
      ) {
        fail(
          `compat-spec.json: federationNodes[${index}].endpoints must be an array of path strings`,
        );
      }
    }
  }

  for (const id of requiredIds) {
    if (!ids.has(id)) fail(`compat-spec.json: topology is missing required node ${id}`);
  }
}

function validateJsonSchema(schema: unknown, data: unknown, path = "$"): string[] {
  const errors: string[] = [];
  if (!isObject(schema)) {
    errors.push(`${path}: schema must be an object`);
    return errors;
  }

  const supportedKeywords = new Set([
    "$schema",
    "$id",
    "title",
    "type",
    "required",
    "additionalProperties",
    "properties",
    "const",
    "enum",
    "minLength",
    "pattern",
    "format",
    "items",
    "minItems",
  ]);
  for (const key of Object.keys(schema)) {
    if (!supportedKeywords.has(key)) {
      errors.push(`${path}: unsupported JSON Schema keyword ${key}`);
    }
  }
  if (errors.length > 0) return errors;

  if (schema.$schema !== undefined && typeof schema.$schema !== "string") {
    errors.push(`${path}: $schema must be a string`);
  }

  if (Array.isArray(schema.type)) {
    if (
      !schema.type.includes(
        typeof data === "object" && data === null
          ? "null"
          : Array.isArray(data)
            ? "array"
            : typeof data,
      )
    ) {
      errors.push(`${path}: expected one of ${schema.type.join(", ")}`);
    }
  } else if (typeof schema.type === "string") {
    const actual = data === null ? "null" : Array.isArray(data) ? "array" : typeof data;
    if (schema.type !== actual) {
      errors.push(`${path}: expected ${schema.type}, got ${actual}`);
    }
  }

  if (schema.const !== undefined && data !== schema.const) {
    errors.push(`${path}: expected constant ${JSON.stringify(schema.const)}`);
  }

  if (Array.isArray(schema.enum) && !schema.enum.includes(data)) {
    errors.push(
      `${path}: expected one of ${schema.enum.map((value) => JSON.stringify(value)).join(", ")}`,
    );
  }

  if (
    typeof schema.minLength === "number" &&
    typeof data === "string" &&
    data.length < schema.minLength
  ) {
    errors.push(`${path}: string is shorter than minLength ${schema.minLength}`);
  }

  if (
    typeof schema.pattern === "string" &&
    typeof data === "string" &&
    !new RegExp(schema.pattern).test(data)
  ) {
    errors.push(`${path}: does not match pattern ${schema.pattern}`);
  }

  if (schema.format === "uri" && !isUrl(data)) {
    errors.push(`${path}: must be a valid URI`);
  }

  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    const object = data as Record<string, unknown>;
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) {
        if (typeof key === "string" && !(key in object)) {
          errors.push(`${path}: missing required property ${key}`);
        }
      }
    }
    if (isObject(schema.properties)) {
      for (const [key, value] of Object.entries(object)) {
        if (key in schema.properties) {
          errors.push(...validateJsonSchema(schema.properties[key], value, `${path}.${key}`));
        } else if (schema.additionalProperties === false) {
          errors.push(`${path}: additional property ${key} is not allowed`);
        } else if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
          errors.push(...validateJsonSchema(schema.additionalProperties, value, `${path}.${key}`));
        }
      }
    }
  }

  if (Array.isArray(data)) {
    if (typeof schema.minItems === "number" && data.length < schema.minItems) {
      errors.push(`${path}: array has fewer than ${schema.minItems} items`);
    }
    if (schema.items) {
      data.forEach((item, index) => {
        errors.push(...validateJsonSchema(schema.items, item, `${path}[${index}]`));
      });
    }
  }

  return errors;
}

function main(): void {
  const spec = loadJson<Record<string, unknown>>(COMPAT_SPEC_PATH);
  validateTopology(spec);

  const schema = loadJson<unknown>(SCHEMA_PATH);
  const example = loadJson<unknown>(EXAMPLE_PATH);
  const schemaErrors = validateJsonSchema(schema, example);
  if (schemaErrors.length > 0) {
    for (const error of schemaErrors) console.error(`validate-specs: ${error}`);
    process.exit(1);
  }

  if (!isObject(example)) fail("example must be an object");
  if (!isObject(example.node)) fail("example.node must be an object");
  const nodeId = example.node.id;
  if (typeof nodeId !== "string") fail("example.node.id must be a string");

  const topology = spec.topology as { federationNodes: Array<{ id: string }> };
  if (!topology.federationNodes.some((node) => node.id === nodeId)) {
    fail(`example node ${nodeId} is not present in compat-spec topology`);
  }

  const pinnedContracts = example.pinnedContracts;
  if (!isObject(pinnedContracts)) fail("example.pinnedContracts must be an object");
  const expectedDigest = `sha256:${createHash("sha256").update(readFileSync(COMPAT_SPEC_PATH)).digest("hex")}`;
  if (pinnedContracts.compatSpecDigest !== expectedDigest) {
    fail(
      `example compatSpecDigest ${String(pinnedContracts.compatSpecDigest)} != ${expectedDigest}`,
    );
  }

  if (!existsSync(LLMS_PATH)) fail("missing llms.txt");
  const llms = readFileSync(LLMS_PATH, "utf8");
  if (!llms.includes("https://gateway.zae.life")) fail("llms.txt must mention the live gateway");

  console.log("validate-specs: OK");
}

main();
