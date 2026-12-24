#!/usr/bin/env bun
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateJsonSchema, validateSchemaDocument } from "./validate-specs.js";

const ROOT = resolve(import.meta.dir, "..");
const DEFAULT_SPEC_PATH = resolve(ROOT, "compat-spec.json");
const SCHEMA_PATH = resolve(ROOT, "specs/compat-spec.schema.json");

const SLUG_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const PROFILE_ID_PATTERN = /^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+$/;
const REPOSITORY_RELATIVE_PATH_PATTERN = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+$/;
// The control-plane repository hosts compat-spec.json itself, so topology
// nodes may reference it even though it is not a pinned sibling repository.
const CONTROL_PLANE_REPOSITORY_SLUG = "agent-federation/.github";
// The four established public federation surfaces (gateway, offline verifier,
// registry, and spec index). scripts/validate-specs.ts enforces the same set.
const REQUIRED_NODE_IDS = ["node:gateway", "node:verify", "node:registry", "node:spec"];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMalformedSlug(value: string): boolean {
  if (!SLUG_PATTERN.test(value)) return true;
  const segments = value.split("/");
  return segments.some((segment) => segment === "." || segment === "..");
}

function validateCompatSpecSemantics(spec: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const repositories = spec.repositories;
  const repositorySlugs = new Set<string>();

  if (isObject(repositories)) {
    const keys = Object.keys(repositories);
    if (keys.length === 0) {
      errors.push("$.repositories: must declare at least one repository");
    }
    const slugOwners = new Map<string, string>();
    for (const key of keys) {
      const repository = repositories[key];
      if (!isObject(repository) || typeof repository.slug !== "string") continue;
      const slug = repository.slug;
      if (isMalformedSlug(slug)) {
        errors.push(
          `$.repositories.${key}.slug: malformed repository slug ${JSON.stringify(slug)}; expected owner/name`,
        );
      }
      repositorySlugs.add(slug);
      const existing = slugOwners.get(slug);
      if (existing !== undefined) {
        errors.push(
          `$.repositories.${key}.slug: duplicate repository slug ${JSON.stringify(slug)} (also declared by repositories.${existing})`,
        );
      } else {
        slugOwners.set(slug, key);
      }
    }
  }

  const enginePins = spec.enginePins;
  if (isObject(enginePins)) {
    const keys = Object.keys(enginePins);
    if (keys.length === 0) {
      errors.push("$.enginePins: must declare at least one engine pin");
    }
    for (const key of keys) {
      const pin = enginePins[key];
      if (!isObject(pin) || typeof pin.repository !== "string") continue;
      if (!isMalformedSlug(pin.repository) && !repositorySlugs.has(pin.repository)) {
        errors.push(
          `$.enginePins.${key}.repository: unknown repository slug ${JSON.stringify(pin.repository)}; must match a repositories[].slug`,
        );
      }
    }
  }

  if (isObject(repositories)) {
    for (const section of ["provides", "consumes"] as const) {
      const declarations = spec[section];
      if (!isObject(declarations)) continue;
      for (const repositoryKey of Object.keys(declarations)) {
        if (!Object.hasOwn(repositories, repositoryKey)) {
          errors.push(
            `$.${section}.${repositoryKey}: unknown repository ${JSON.stringify(repositoryKey)} (not declared in repositories)`,
          );
        }
      }
    }
  }

  const profiles = spec.profiles;
  if (isObject(profiles)) {
    for (const [profileId, profile] of Object.entries(profiles)) {
      if (!PROFILE_ID_PATTERN.test(profileId)) {
        errors.push(
          `$.profiles.${profileId}: malformed profile identifier; expected lower-case dotted identifier with a version segment`,
        );
      }
      if (!isObject(profile)) continue;
      for (const field of ["schema", "specification"] as const) {
        const value = profile[field];
        if (typeof value === "string" && !REPOSITORY_RELATIVE_PATH_PATTERN.test(value)) {
          errors.push(
            `$.profiles.${profileId}.${field}: must be a repository-relative path, got ${JSON.stringify(value)}`,
          );
        }
      }
    }
  }

  const integrationGates = spec.integrationGates;
  if (Array.isArray(integrationGates)) {
    const gateIds = new Set<string>();
    for (const [index, gate] of integrationGates.entries()) {
      if (!isObject(gate)) continue;
      if (typeof gate.id === "string" && gate.id.length > 0) {
        if (gateIds.has(gate.id)) {
          errors.push(
            `$.integrationGates[${index}].id: duplicate integration gate id ${JSON.stringify(gate.id)}`,
          );
        } else {
          gateIds.add(gate.id);
        }
      }
      if (!Array.isArray(gate.repos) || !isObject(repositories)) continue;
      for (const [repoIndex, repo] of gate.repos.entries()) {
        if (typeof repo !== "string") continue;
        if (!Object.hasOwn(repositories, repo)) {
          errors.push(
            `$.integrationGates[${index}].repos[${repoIndex}]: unknown repository ${JSON.stringify(repo)} (not declared in repositories)`,
          );
        }
      }
    }
  }

  const links = spec.links;
  if (isObject(links) && typeof links.mcp === "string") {
    const match = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) (\S+)$/.exec(links.mcp);
    if (!match) {
      errors.push('$.links.mcp: must be "<HTTP method> <HTTP(S) URL>"');
    } else {
      let validUrl = false;
      try {
        const url = new URL(match[2]!);
        validUrl =
          (url.protocol === "https:" || url.protocol === "http:") && url.hostname.length > 0;
      } catch {
        validUrl = false;
      }
      if (!validUrl) {
        errors.push('$.links.mcp: must be "<HTTP method> <HTTP(S) URL>" with a valid URL');
      }
    }
  }

  const topology = spec.topology;
  if (isObject(topology) && Array.isArray(topology.federationNodes)) {
    const nodeIds = new Set<string>();
    const allowedTopologySlugs = new Set([...repositorySlugs, CONTROL_PLANE_REPOSITORY_SLUG]);
    for (const [index, node] of topology.federationNodes.entries()) {
      if (!isObject(node)) continue;
      if (typeof node.repo === "string" && !allowedTopologySlugs.has(node.repo)) {
        errors.push(
          `$.topology.federationNodes[${index}].repo: unknown repository slug ${JSON.stringify(node.repo)}; must match a repositories[].slug or ${CONTROL_PLANE_REPOSITORY_SLUG}`,
        );
      }
      if (typeof node.id !== "string" || node.id.length === 0) continue;
      if (nodeIds.has(node.id)) {
        errors.push(
          `$.topology.federationNodes[${index}].id: duplicate federation node id ${JSON.stringify(node.id)}`,
        );
      } else {
        nodeIds.add(node.id);
      }
    }
    for (const id of REQUIRED_NODE_IDS) {
      if (!nodeIds.has(id)) {
        errors.push(
          `$.topology.federationNodes: missing required federation node ${JSON.stringify(id)}`,
        );
      }
    }
  }

  return errors;
}

/**
 * Validates a compat-spec document against the published schema and the
 * cross-field constraints the schema profile cannot express (unique ids,
 * repository references, and required topology nodes).
 */
export function validateCompatSpec(spec: unknown, schema: unknown): string[] {
  const schemaErrors = validateJsonSchema(schema, spec);
  if (schemaErrors.length > 0 || !isObject(spec)) return schemaErrors;
  return validateCompatSpecSemantics(spec);
}

function readJson(path: string, label: string): unknown {
  if (!existsSync(path)) throw new Error(`${label} not found: ${path}`);
  try {
    return JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch (error) {
    throw new Error(`${label} is invalid JSON: ${(error as Error).message}`);
  }
}

function main(): void {
  const specPath = process.argv[2] ? resolve(ROOT, process.argv[2]) : DEFAULT_SPEC_PATH;
  let schema: unknown;
  let spec: unknown;
  try {
    schema = readJson(SCHEMA_PATH, "compat-spec schema");
    spec = readJson(specPath, "compat-spec.json");
  } catch (error) {
    console.error(`validate-compat-spec: ${(error as Error).message}`);
    process.exit(1);
  }

  const errors = [
    ...validateSchemaDocument(schema).map((error) => `schema: ${error}`),
    ...validateCompatSpec(spec, schema),
  ];
  if (errors.length > 0) {
    for (const error of errors) console.error(`validate-compat-spec: ${error}`);
    process.exit(1);
  }

  console.log("validate-compat-spec: OK");
}

if (import.meta.main) main();
