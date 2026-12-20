#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Supported JSON Schema profile (intentionally limited, not full Draft 2020-12):
 * supported keywords: $schema, $id, title, description, type, required,
 * additionalProperties, properties, const, enum, minLength, pattern, format,
 * items, minItems.
 * intentionally unsupported: $ref, allOf/anyOf/oneOf/not, if/then/else,
 * dependentSchemas, unevaluatedProperties, contains, prefixItems, and other
 * Draft 2020-12 features. Schemas using unsupported keywords are rejected.
 * URI format accepts only HTTP(S) URLs.
 */
const ROOT = resolve(import.meta.dir, "..");
const COMPAT_SPEC_PATH = resolve(ROOT, "compat-spec.json");
const SCHEMA_PATH = resolve(ROOT, "specs/well-known-agent-federation.schema.json");
const EXAMPLE_PATH = resolve(ROOT, "specs/examples/gateway.agent-federation.json");
const LLMS_PATH = resolve(ROOT, "llms.txt");

const supportedKeywords = new Set([
  "$schema",
  "$id",
  "title",
  "description",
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
  "if",
  "then",
  "else",
]);

const jsonTypes = new Set(["object", "array", "string", "number", "integer", "boolean", "null"]);

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }
  if (isObject(a) && isObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((key) => Object.hasOwn(b, key) && deepEqual(a[key], b[key]));
  }
  return false;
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

export function validateSchemaDocument(schema: unknown, path = "$schema"): string[] {
  const errors: string[] = [];
  if (!isObject(schema)) {
    errors.push(`${path}: schema must be an object`);
    return errors;
  }

  for (const key of Object.keys(schema)) {
    if (!supportedKeywords.has(key)) errors.push(`${path}: unsupported JSON Schema keyword ${key}`);
  }
  if (errors.length > 0) return errors;

  if (schema.type !== undefined) {
    if (typeof schema.type === "string") {
      if (!jsonTypes.has(schema.type)) errors.push(`${path}: invalid type ${schema.type}`);
    } else if (Array.isArray(schema.type)) {
      if (
        schema.type.length === 0 ||
        schema.type.some((item) => typeof item !== "string" || !jsonTypes.has(item))
      ) {
        errors.push(`${path}: type must be a valid JSON Schema type or array of types`);
      }
    } else {
      errors.push(`${path}: type must be a string or array of strings`);
    }
  }

  if (schema.required !== undefined) {
    if (
      !Array.isArray(schema.required) ||
      schema.required.some((item) => typeof item !== "string")
    ) {
      errors.push(`${path}: required must be an array of strings`);
    } else if (new Set(schema.required).size !== schema.required.length) {
      errors.push(`${path}: required must not contain duplicates`);
    }
  }

  if (schema.properties !== undefined) {
    if (!isObject(schema.properties)) {
      errors.push(`${path}: properties must be an object`);
    } else {
      for (const [key, value] of Object.entries(schema.properties)) {
        errors.push(...validateSchemaDocument(value, `${path}.properties.${key}`));
      }
    }
  }

  if (
    schema.additionalProperties !== undefined &&
    typeof schema.additionalProperties !== "boolean" &&
    !isObject(schema.additionalProperties)
  ) {
    errors.push(`${path}: additionalProperties must be a boolean or schema`);
  } else if (isObject(schema.additionalProperties)) {
    errors.push(
      ...validateSchemaDocument(schema.additionalProperties, `${path}.additionalProperties`),
    );
  }

  if (schema.items !== undefined) {
    if (Array.isArray(schema.items)) {
      errors.push(`${path}: tuple items are not supported`);
    } else if (!isObject(schema.items)) {
      errors.push(`${path}: items must be a schema object`);
    } else {
      errors.push(...validateSchemaDocument(schema.items, `${path}.items`));
    }
  }

  if (
    schema.minLength !== undefined &&
    (typeof schema.minLength !== "number" ||
      !Number.isInteger(schema.minLength) ||
      schema.minLength < 0)
  ) {
    errors.push(`${path}: minLength must be a non-negative integer`);
  }

  if (
    schema.minItems !== undefined &&
    (typeof schema.minItems !== "number" ||
      !Number.isInteger(schema.minItems) ||
      schema.minItems < 0)
  ) {
    errors.push(`${path}: minItems must be a non-negative integer`);
  }

  if (schema.pattern !== undefined) {
    if (typeof schema.pattern !== "string") {
      errors.push(`${path}: pattern must be a string`);
    } else {
      try {
        new RegExp(schema.pattern);
      } catch {
        errors.push(`${path}: pattern must be a valid regular expression`);
      }
    }
  }

  if (schema.format !== undefined && schema.format !== "uri") {
    errors.push(`${path}: unsupported format ${String(schema.format)}`);
  }

  if (schema.enum !== undefined && !Array.isArray(schema.enum)) {
    errors.push(`${path}: enum must be an array`);
  }

  if (schema.const !== undefined && schema.enum !== undefined) {
    errors.push(`${path}: const and enum must not both be present`);
  }

  if (typeof schema.$schema !== "undefined" && typeof schema.$schema !== "string") {
    errors.push(`${path}: $schema must be a string`);
  }
  if (typeof schema.$id !== "undefined" && typeof schema.$id !== "string") {
    errors.push(`${path}: $id must be a string`);
  }
  if (typeof schema.title !== "undefined" && typeof schema.title !== "string") {
    errors.push(`${path}: title must be a string`);
  }
  if (typeof schema.description !== "undefined" && typeof schema.description !== "string") {
    errors.push(`${path}: description must be a string`);
  }

  return errors;
}

export function validateJsonSchema(schema: unknown, data: unknown, path = "$"): string[] {
  const errors: string[] = [];
  if (!isObject(schema)) {
    errors.push(`${path}: schema must be an object`);
    return errors;
  }

  for (const key of Object.keys(schema)) {
    if (!supportedKeywords.has(key)) errors.push(`${path}: unsupported JSON Schema keyword ${key}`);
  }
  if (errors.length > 0) return errors;

  if (schema.if !== undefined) {
    const condition = validateJsonSchema(schema.if, data, path);
    if (condition.length === 0) {
      if (schema.then !== undefined) errors.push(...validateJsonSchema(schema.then, data, path));
    } else if (schema.else !== undefined) {
      errors.push(...validateJsonSchema(schema.else, data, path));
    }
  }

  if (schema.type !== undefined) {
    const actual = data === null ? "null" : Array.isArray(data) ? "array" : typeof data;
    if (typeof schema.type === "string") {
      if (
        schema.type !== actual &&
        !(schema.type === "integer" && typeof data === "number" && Number.isInteger(data))
      ) {
        errors.push(`${path}: expected ${schema.type}, got ${actual}`);
      }
    } else if (Array.isArray(schema.type)) {
      const allowed =
        schema.type.includes(actual) ||
        (schema.type.includes("integer") && typeof data === "number" && Number.isInteger(data));
      if (!allowed)
        errors.push(`${path}: expected one of ${schema.type.join(", ")}, got ${actual}`);
    }
  }

  if (schema.const !== undefined && !deepEqual(data, schema.const)) {
    errors.push(`${path}: expected constant ${JSON.stringify(schema.const)}`);
  }

  if (Array.isArray(schema.enum) && !schema.enum.some((value) => deepEqual(value, data))) {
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
    errors.push(`${path}: must be a valid HTTP(S) URL`);
  }

  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    const object = data as Record<string, unknown>;
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) {
        if (typeof key === "string" && !Object.hasOwn(object, key))
          errors.push(`${path}: missing required property ${key}`);
      }
    }
    if (isObject(schema.properties)) {
      for (const [key, value] of Object.entries(object)) {
        if (Object.hasOwn(schema.properties, key)) {
          errors.push(...validateJsonSchema(schema.properties[key], value, `${path}.${key}`));
        } else if (schema.additionalProperties === false) {
          errors.push(`${path}: additional property ${key} is not allowed`);
        } else if (isObject(schema.additionalProperties)) {
          errors.push(...validateJsonSchema(schema.additionalProperties, value, `${path}.${key}`));
        }
      }
    } else if (schema.additionalProperties === false) {
      for (const key of Object.keys(object)) {
        errors.push(`${path}: additional property ${key} is not allowed`);
      }
    } else if (isObject(schema.additionalProperties)) {
      for (const [key, value] of Object.entries(object)) {
        errors.push(...validateJsonSchema(schema.additionalProperties, value, `${path}.${key}`));
      }
    }
  }

  if (Array.isArray(data)) {
    if (typeof schema.minItems === "number" && data.length < schema.minItems) {
      errors.push(`${path}: array has fewer than ${schema.minItems} items`);
    }
    if (schema.items !== undefined) {
      if (Array.isArray(schema.items)) {
        errors.push(`${path}: tuple items are not supported`);
      } else if (isObject(schema.items)) {
        data.forEach((item, index) => {
          errors.push(...validateJsonSchema(schema.items, item, `${path}[${index}]`));
        });
      }
    }
  }

  return errors;
}

export function validateTopology(spec: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const topology = spec.topology;
  if (!isObject(topology)) {
    errors.push("compat-spec.json: topology must be an object");
    return errors;
  }

  const rootWitness = topology.rootWitness;
  if (!isObject(rootWitness)) {
    errors.push("compat-spec.json: topology.rootWitness must be an object");
  } else {
    if (rootWitness.url !== "https://zae.life")
      errors.push("compat-spec.json: topology.rootWitness.url must be https://zae.life");
    if (rootWitness.role !== "observer-map")
      errors.push("compat-spec.json: topology.rootWitness.role must be observer-map");
    if (rootWitness.trustLevel !== "telemetry-only")
      errors.push("compat-spec.json: topology.rootWitness.trustLevel must be telemetry-only");
  }

  const nodes = topology.federationNodes;
  if (!Array.isArray(nodes)) {
    errors.push("compat-spec.json: topology.federationNodes must be an array");
    return errors;
  }

  const ids = new Set<string>();
  const requiredIds = ["node:gateway", "node:verify", "node:registry", "node:spec"];
  for (const [index, raw] of nodes.entries()) {
    if (!isObject(raw)) {
      errors.push(`compat-spec.json: federationNodes[${index}] must be an object`);
      continue;
    }
    if (typeof raw.id !== "string" || raw.id.length === 0)
      errors.push(`compat-spec.json: federationNodes[${index}].id must be a non-empty string`);
    else if (ids.has(raw.id))
      errors.push(`compat-spec.json: duplicate federation node id ${raw.id}`);
    else ids.add(raw.id);
    if (typeof raw.origin !== "string" || !isUrl(raw.origin))
      errors.push(`compat-spec.json: federationNodes[${index}].origin must be a URL`);
    if (raw.status !== "live" && raw.status !== "planned")
      errors.push(`compat-spec.json: federationNodes[${index}].status must be live or planned`);
    if (typeof raw.repo !== "string" || raw.repo.length === 0)
      errors.push(`compat-spec.json: federationNodes[${index}].repo must be a non-empty string`);
    if (raw.endpoints !== undefined) {
      if (
        !Array.isArray(raw.endpoints) ||
        raw.endpoints.some((endpoint) => typeof endpoint !== "string" || !endpoint.startsWith("/"))
      ) {
        errors.push(
          `compat-spec.json: federationNodes[${index}].endpoints must be an array of path strings`,
        );
      }
    }
  }

  for (const id of requiredIds) {
    if (!ids.has(id)) errors.push(`compat-spec.json: topology is missing required node ${id}`);
  }

  return errors;
}

function main(): void {
  const errors: string[] = [];

  let spec: Record<string, unknown>;
  try {
    spec = JSON.parse(readFileSync(COMPAT_SPEC_PATH, "utf8")) as Record<string, unknown>;
  } catch (err) {
    console.error(`validate-specs: invalid JSON in compat-spec.json: ${(err as Error).message}`);
    process.exit(1);
  }

  errors.push(...validateTopology(spec));

  let schema: unknown;
  let example: unknown;
  try {
    schema = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));
    example = JSON.parse(readFileSync(EXAMPLE_PATH, "utf8"));
  } catch (err) {
    console.error(`validate-specs: ${(err as Error).message}`);
    process.exit(1);
  }

  errors.push(...validateSchemaDocument(schema));
  errors.push(...validateJsonSchema(schema, example));

  if (!isObject(example)) errors.push("validate-specs: example must be an object");
  else {
    if (!isObject(example.node)) errors.push("validate-specs: example.node must be an object");
    else {
      const nodeId = example.node.id;
      if (typeof nodeId !== "string")
        errors.push("validate-specs: example.node.id must be a string");
      else {
        const topology = spec.topology as { federationNodes?: Array<{ id?: unknown }> };
        const nodeIds = new Set(
          (topology?.federationNodes ?? [])
            .map((node) => (typeof node.id === "string" ? node.id : ""))
            .filter(Boolean),
        );
        if (!nodeIds.has(nodeId))
          errors.push(
            `validate-specs: example node ${nodeId} is not present in compat-spec topology`,
          );
      }
    }

    if (!isObject(example.pinnedContracts))
      errors.push("validate-specs: example.pinnedContracts must be an object");
    else {
      const expectedDigest = `sha256:${createHash("sha256").update(readFileSync(COMPAT_SPEC_PATH)).digest("hex")}`;
      if (example.pinnedContracts.compatSpecDigest !== expectedDigest) {
        errors.push(
          `validate-specs: example compatSpecDigest ${String(example.pinnedContracts.compatSpecDigest)} != ${expectedDigest}`,
        );
      }
    }
  }

  if (!existsSync(LLMS_PATH)) errors.push("validate-specs: missing llms.txt");
  else {
    const llms = readFileSync(LLMS_PATH, "utf8");
    if (!llms.includes("https://gateway.zae.life"))
      errors.push("validate-specs: llms.txt must mention the live gateway");
  }

  if (errors.length > 0) {
    for (const error of errors) console.error(`validate-specs: ${error}`);
    process.exit(1);
  }

  console.log("validate-specs: OK");
}

if (import.meta.main) main();
