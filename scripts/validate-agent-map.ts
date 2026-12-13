#!/usr/bin/env bun
import { existsSync, readFileSync } from "node:fs";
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

function fail(message: string): never {
  console.error(`validate-agent-map: ${message}`);
  process.exit(1);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function uniqueIds(items: unknown[], label: string): void {
  const ids = new Set<string>();
  for (const item of items) {
    if (!isObject(item) || typeof item.id !== "string") continue;
    if (ids.has(item.id)) fail(`duplicate ${label} id: ${item.id}`);
    ids.add(item.id);
  }
}

function checkPaths(value: unknown, label: string): void {
  if (typeof value !== "string") return;
  if (!existsSync(resolve(ROOT, value))) fail(`${label} path does not exist: ${value}`);
}

function collectComponentIds(map: Record<string, unknown>): Set<string> {
  const components = Array.isArray(map.components) ? map.components : [];
  const ids = new Set<string>();
  for (const component of components) {
    if (isObject(component) && typeof component.id === "string") ids.add(component.id);
  }
  return ids;
}

function collectInvariantIds(invariants: Record<string, unknown>): Set<string> {
  const items = Array.isArray(invariants.invariants) ? invariants.invariants : [];
  const ids = new Set<string>();
  for (const item of items) {
    if (isObject(item) && typeof item.id === "string") ids.add(item.id);
  }
  return ids;
}

function collectWorkflowIds(workflows: Record<string, unknown>): Set<string> {
  const items = Array.isArray(workflows.workflows) ? workflows.workflows : [];
  const ids = new Set<string>();
  for (const item of items) {
    if (isObject(item) && typeof item.id === "string") ids.add(item.id);
  }
  return ids;
}

function validateReferences(
  map: Record<string, unknown>,
  invariants: Record<string, unknown>,
  workflows: Record<string, unknown>,
): void {
  const componentIds = collectComponentIds(map);
  const invariantIds = collectInvariantIds(invariants);
  const workflowIds = collectWorkflowIds(workflows);

  const components = Array.isArray(map.components) ? map.components : [];
  for (const component of components) {
    if (!isObject(component)) continue;
    if (Array.isArray(component.relatedComponents)) {
      for (const related of component.relatedComponents) {
        if (typeof related === "string" && !componentIds.has(related))
          fail(`unknown related component: ${related}`);
      }
    }
    if (typeof component.path === "string")
      checkPaths(component.path, `component ${String(component.id)}`);
  }

  const invariantItems = Array.isArray(invariants.invariants) ? invariants.invariants : [];
  for (const invariant of invariantItems) {
    if (!isObject(invariant)) continue;
    if (typeof invariant.source === "string" && !invariant.source.startsWith("http"))
      checkPaths(invariant.source, `invariant ${String(invariant.id)} source`);
  }

  const workflowItems = Array.isArray(workflows.workflows) ? workflows.workflows : [];
  for (const workflow of workflowItems) {
    if (!isObject(workflow)) continue;
    if (Array.isArray(workflow.relatedComponents)) {
      for (const related of workflow.relatedComponents) {
        if (typeof related === "string" && !componentIds.has(related))
          fail(`unknown related component in workflow ${String(workflow.id)}: ${related}`);
      }
    }
  }

  void invariantIds;
  void workflowIds;
}

function validateCommands(
  workflows: Record<string, unknown>,
  packageJson: Record<string, unknown>,
): void {
  const scripts = isObject(packageJson.scripts) ? packageJson.scripts : {};
  const workflowItems = Array.isArray(workflows.workflows) ? workflows.workflows : [];
  for (const workflow of workflowItems) {
    if (!isObject(workflow) || !Array.isArray(workflow.commands)) continue;
    for (const command of workflow.commands) {
      if (typeof command !== "string") continue;
      const match = command.match(/^bun run ([A-Za-z0-9:._-]+)$/);
      if (match?.[1] && !(match[1] in scripts))
        fail(`workflow ${String(workflow.id)} references unknown script: ${match[1]}`);
    }
  }
}

function main(): void {
  const packageJson = loadJson<Record<string, unknown>>(resolve(ROOT, "package.json"));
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

  if (isObject(manifest.knowledgeFiles)) {
    for (const value of Object.values(manifest.knowledgeFiles)) checkPaths(value, "knowledge file");
  }
  if (Array.isArray(manifest.authoritativeSources)) {
    for (const source of manifest.authoritativeSources) {
      if (isObject(source)) checkPaths(source.path, "authoritative source");
    }
  }

  if (Array.isArray(map.components)) uniqueIds(map.components, "component");
  if (Array.isArray(invariants.invariants)) uniqueIds(invariants.invariants, "invariant");
  if (Array.isArray(workflows.workflows)) uniqueIds(workflows.workflows, "workflow");

  validateReferences(map, invariants, workflows);
  validateCommands(workflows, packageJson);

  console.log("validate-agent-map: OK");
}

main();
