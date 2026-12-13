#!/usr/bin/env bun
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { resolve } from "node:path";
import { validateJsonSchema, validateSchemaDocument } from "./validate-specs.js";

const ROOT = resolve(import.meta.dir, "..");

const files = [
  { name: "manifest", data: ".agent/manifest.json", schema: ".agent/schemas/manifest.schema.json" },
  { name: "map", data: ".agent/map.json", schema: ".agent/schemas/map.schema.json" },
  {
    name: "invariants",
    data: ".agent/invariants.json",
    schema: ".agent/schemas/invariants.schema.json",
  },
  {
    name: "workflows",
    data: ".agent/workflows.json",
    schema: ".agent/schemas/workflows.schema.json",
  },
];

function loadJson<T>(path: string): T {
  if (!existsSync(path)) {
    console.error(`validate-agent-map: missing file ${path}`);
    process.exit(1);
  }
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch (err) {
    console.error(`validate-agent-map: invalid JSON in ${path}: ${(err as Error).message}`);
    process.exit(1);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isRepositoryPath(value: string, root = ROOT): boolean {
  if (value.length === 0) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(value)) return false;
  const resolved = path.resolve(root, value);
  const relative = path.relative(root, resolved);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

export function checkPath(value: unknown, label: string, errors: string[], root = ROOT): void {
  if (typeof value !== "string") return;
  if (!isRepositoryPath(value, root)) {
    errors.push(`${label} is not a repository-relative path: ${value}`);
    return;
  }
  if (!existsSync(resolve(root, value))) errors.push(`${label} path does not exist: ${value}`);
}

export function uniqueIds(items: unknown[], label: string, errors: string[]): void {
  const ids = new Set<string>();
  for (const item of items) {
    if (!isObject(item) || typeof item.id !== "string") continue;
    if (ids.has(item.id)) errors.push(`duplicate ${label} id: ${item.id}`);
    ids.add(item.id);
  }
}

export function validateReferences(
  map: Record<string, unknown>,
  invariants: Record<string, unknown>,
  workflows: Record<string, unknown>,
  errors: string[],
  root = ROOT,
): void {
  const componentIds = new Set<string>();
  const components = Array.isArray(map.components) ? map.components : [];
  for (const component of components) {
    if (isObject(component) && typeof component.id === "string") componentIds.add(component.id);
  }

  for (const component of components) {
    if (!isObject(component)) continue;
    if (Array.isArray(component.relatedComponents)) {
      for (const related of component.relatedComponents) {
        if (typeof related === "string" && !componentIds.has(related))
          errors.push(`unknown related component: ${related}`);
      }
    }
    if (typeof component.path === "string")
      checkPath(component.path, `component ${String(component.id)} path`, errors, root);
  }

  const invariantItems = Array.isArray(invariants.invariants) ? invariants.invariants : [];
  for (const invariant of invariantItems) {
    if (!isObject(invariant)) continue;
    if (
      typeof invariant.source === "string" &&
      !/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(invariant.source)
    ) {
      checkPath(invariant.source, `invariant ${String(invariant.id)} source`, errors, root);
    }
  }

  const relationshipItems = Array.isArray(map.repositoryRelationships)
    ? map.repositoryRelationships
    : [];
  for (const relationship of relationshipItems) {
    if (!isObject(relationship)) continue;
    if (typeof relationship.source === "string") {
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(relationship.source)) continue;
      checkPath(
        relationship.source,
        `repository relationship ${String(relationship.id)} source`,
        errors,
        root,
      );
    }
  }

  const workflowItems = Array.isArray(workflows.workflows) ? workflows.workflows : [];
  for (const workflow of workflowItems) {
    if (!isObject(workflow)) continue;
    if (Array.isArray(workflow.relatedComponents)) {
      for (const related of workflow.relatedComponents) {
        if (typeof related === "string" && !componentIds.has(related))
          errors.push(`unknown related component in workflow ${String(workflow.id)}: ${related}`);
      }
    }
    if (Array.isArray(workflow.authoritativeReferences)) {
      for (const reference of workflow.authoritativeReferences) {
        if (typeof reference !== "string") continue;
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(reference)) continue;
        checkPath(
          reference,
          `workflow ${String(workflow.id)} authoritative reference`,
          errors,
          root,
        );
      }
    }
  }
}

export function validateCommands(
  workflows: Record<string, unknown>,
  packageJson: Record<string, unknown>,
  errors: string[],
): void {
  const scripts = isObject(packageJson.scripts) ? packageJson.scripts : {};
  const workflowItems = Array.isArray(workflows.workflows) ? workflows.workflows : [];
  for (const workflow of workflowItems) {
    if (!isObject(workflow) || !Array.isArray(workflow.commands)) continue;
    for (const command of workflow.commands) {
      if (typeof command !== "string") continue;
      const match = command.match(/^bun run ([A-Za-z0-9:._-]+)(?:\s.*)?$/);
      if (!match?.[1]) {
        errors.push(`workflow ${String(workflow.id)} uses unsupported command syntax: ${command}`);
        continue;
      }
      const scriptName = match[1];
      if (!(scriptName in scripts))
        errors.push(`workflow ${String(workflow.id)} references unknown script: ${scriptName}`);
    }
  }
}

export function validateRepositoryRelationships(
  map: Record<string, unknown>,
  compatSpec: Record<string, unknown>,
  errors: string[],
): void {
  const compatRepos = isObject(compatSpec.repositories) ? compatSpec.repositories : {};
  const relationships = Array.isArray(map.repositoryRelationships)
    ? map.repositoryRelationships
    : [];
  for (const relationship of relationships) {
    if (!isObject(relationship)) continue;
    const repoId = typeof relationship.id === "string" ? relationship.id : "";
    const repository = typeof relationship.repository === "string" ? relationship.repository : "";
    const role = typeof relationship.role === "string" ? relationship.role : "";
    const source = typeof relationship.source === "string" ? relationship.source : "";
    if (source !== "compat-spec.json")
      errors.push(
        `repository relationship ${repoId || "<unknown>"} must reference compat-spec.json`,
      );
    const compatRepo = isObject(compatRepos[repoId])
      ? (compatRepos[repoId] as Record<string, unknown>)
      : undefined;
    if (!compatRepo)
      errors.push(
        `repository relationship ${repoId || "<unknown>"} is not present in compat-spec.json`,
      );
    else {
      if (typeof compatRepo.slug === "string" && compatRepo.slug !== repository)
        errors.push(`repository relationship ${repoId} repository does not match compat-spec.json`);
      if (typeof compatRepo.role === "string" && compatRepo.role !== role)
        errors.push(`repository relationship ${repoId} role does not match compat-spec.json`);
    }
  }
}

function main(): void {
  const packageJson = loadJson<Record<string, unknown>>(resolve(ROOT, "package.json"));
  const compatSpec = loadJson<Record<string, unknown>>(resolve(ROOT, "compat-spec.json"));
  const loaded: Record<string, unknown> = {};

  for (const file of files) {
    const dataPath = resolve(ROOT, file.data);
    const schemaPath = resolve(ROOT, file.schema);
    const schema = loadJson<unknown>(schemaPath);
    const data = loadJson<unknown>(dataPath);

    const schemaErrors = validateSchemaDocument(schema);
    if (schemaErrors.length > 0) {
      for (const error of schemaErrors) console.error(`validate-agent-map: ${error}`);
      process.exit(1);
    }
    const dataErrors = validateJsonSchema(schema, data);
    if (dataErrors.length > 0) {
      for (const error of dataErrors) console.error(`validate-agent-map: ${error}`);
      process.exit(1);
    }
    loaded[file.name] = data;
    console.log(`validate-agent-map: ${file.name} OK`);
  }

  const manifest = loaded.manifest as Record<string, unknown>;
  const map = loaded.map as Record<string, unknown>;
  const invariants = loaded.invariants as Record<string, unknown>;
  const workflows = loaded.workflows as Record<string, unknown>;

  const errors: string[] = [];

  if (isObject(manifest.knowledgeFiles)) {
    for (const value of Object.values(manifest.knowledgeFiles)) {
      if (typeof value === "string") checkPath(value, "knowledge file", errors);
    }
  }
  if (Array.isArray(manifest.authoritativeSources)) {
    for (const source of manifest.authoritativeSources) {
      if (isObject(source) && typeof source.path === "string")
        checkPath(source.path, "authoritative source", errors);
    }
  }

  if (Array.isArray(map.components)) uniqueIds(map.components, "component", errors);
  if (Array.isArray(invariants.invariants)) uniqueIds(invariants.invariants, "invariant", errors);
  if (Array.isArray(workflows.workflows)) uniqueIds(workflows.workflows, "workflow", errors);

  validateReferences(map, invariants, workflows, errors);
  validateRepositoryRelationships(map, compatSpec, errors);
  validateCommands(workflows, packageJson, errors);

  if (errors.length > 0) {
    for (const error of errors) console.error(`validate-agent-map: ${error}`);
    process.exit(1);
  }

  console.log("validate-agent-map: OK");
}

if (import.meta.main) main();
