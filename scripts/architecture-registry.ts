#!/usr/bin/env bun
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const REGISTRY_PATH = resolve(ROOT, "architecture-registry.json");
const COMPAT_PATH = resolve(ROOT, "compat-spec.json");
const VIEW_MD_PATH = resolve(ROOT, "docs", "architecture", "projects.md");
const VIEW_JSON_PATH = resolve(ROOT, "docs", "architecture", "projects.json");

const SCHEMA = "architecture-registry/0.1";
const VIEW_JSON_SCHEMA = "architecture-registry-view/0.1";

const CLASSIFICATIONS = ["core", "research", "experimental"] as const;
const MATURITY = [
  "implemented",
  "experimental",
  "proposed",
  "research",
  "blocked",
  "deprecated",
] as const;
const RELATIONSHIP_TYPES = [
  "technical-dependency",
  "integration-gate",
  "evidence-flow",
  "conceptual",
  "planned-integration",
  "blocked-by",
] as const;
const EVIDENCED_TYPES = new Set<string>(["technical-dependency", "integration-gate", "blocked-by"]);
const PROVENANCE_STATUSES = ["verified", "declared", "provisional"] as const;
// compat-spec.json owns these; a registry record restating them is a second source of truth.
const FORBIDDEN_KEYS = [
  "pinnedSha",
  "provides",
  "consumes",
  "contractVersion",
  "papVersion",
  "checkout",
  "trackingRef",
];

interface Relationship {
  target: string;
  type: string;
  evidence?: string;
}
interface Project {
  id: string;
  name: string;
  purpose: string;
  classification: string;
  domain: string;
  maturity: string;
  location: { kind: string; url: string };
  specifications?: { id: string; version: string }[];
  documentation?: string[];
  relationships?: Relationship[];
  provenance?: { status: string; source: string; lastVerified: string };
}
interface Registry {
  schema: string;
  lastVerified?: string;
  projects: Project[];
}
interface CompatSpec {
  repositories?: Record<string, { slug?: unknown }>;
}

function title(value: string): string {
  return value.length === 0 ? value : value[0]!.toUpperCase() + value.slice(1);
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function isIsoDate(value: unknown): boolean {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function validate(registry: Registry, compat: CompatSpec): string[] {
  const errors: string[] = [];
  if (registry.schema !== SCHEMA) {
    errors.push(`schema must be '${SCHEMA}' (got '${registry.schema}')`);
  }
  if (!Array.isArray(registry.projects) || registry.projects.length === 0) {
    errors.push("projects must be a non-empty array");
    return errors;
  }

  const ids = new Set<string>();
  for (const project of registry.projects) {
    const where = project.id || "<missing id>";
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(project.id)) {
      errors.push(`${where}: id must be lower-kebab-case`);
    }
    if (ids.has(project.id)) errors.push(`${where}: duplicate id`);
    ids.add(project.id);

    if (!project.name?.trim()) errors.push(`${where}: missing name`);
    if (!project.purpose?.trim()) errors.push(`${where}: missing purpose`);
    if (!CLASSIFICATIONS.includes(project.classification as (typeof CLASSIFICATIONS)[number])) {
      errors.push(`${where}: unknown classification '${project.classification}'`);
    }
    if (!MATURITY.includes(project.maturity as (typeof MATURITY)[number])) {
      errors.push(`${where}: unknown maturity '${project.maturity}'`);
    }
    if (project.location?.kind !== "repository" && project.location?.kind !== "external") {
      errors.push(`${where}: location.kind must be 'repository' or 'external'`);
    }
    if (!/^https:\/\//.test(project.location?.url ?? "")) {
      errors.push(`${where}: location.url must be an https URL`);
    }
    const provenance = project.provenance;
    if (!provenance) {
      errors.push(`${where}: missing provenance`);
    } else {
      if (
        !PROVENANCE_STATUSES.includes(provenance.status as (typeof PROVENANCE_STATUSES)[number])
      ) {
        errors.push(`${where}: unknown provenance.status '${provenance.status}'`);
      }
      if (!provenance.source?.trim()) errors.push(`${where}: missing provenance.source`);
      if (!isIsoDate(provenance.lastVerified)) {
        errors.push(`${where}: provenance.lastVerified must be YYYY-MM-DD`);
      }
    }
    for (const key of Object.keys(project)) {
      if (FORBIDDEN_KEYS.includes(key)) {
        errors.push(`${where}: field '${key}' duplicates compat-spec.json; reference it instead`);
      }
    }
  }

  for (const project of registry.projects) {
    const relationships = project.relationships ?? [];
    for (const rel of relationships) {
      if (!ids.has(rel.target)) {
        errors.push(`${project.id}: relationship target '${rel.target}' is not a registry project`);
      }
      if (rel.target === project.id) errors.push(`${project.id}: relationship to itself`);
      if (!RELATIONSHIP_TYPES.includes(rel.type as (typeof RELATIONSHIP_TYPES)[number])) {
        errors.push(`${project.id}: unknown relationship type '${rel.type}'`);
      }
      if (EVIDENCED_TYPES.has(rel.type) && !rel.evidence?.trim()) {
        errors.push(`${project.id} -> ${rel.target}: '${rel.type}' requires evidence`);
      }
    }
    if (project.maturity === "blocked" && !relationships.some((r) => r.type === "blocked-by")) {
      errors.push(`${project.id}: maturity 'blocked' requires a 'blocked-by' relationship`);
    }
  }

  const pinned = Object.values(compat.repositories ?? {});
  const registryUrls = new Set(
    registry.projects.filter((p) => p.location.kind === "repository").map((p) => p.location.url),
  );
  for (const repo of pinned) {
    if (typeof repo.slug !== "string") continue;
    const url = `https://github.com/${repo.slug}`;
    if (!registryUrls.has(url)) {
      errors.push(`compat-spec repository '${repo.slug}' is missing from the registry`);
    }
  }
  return errors;
}

function renderMarkdown(registry: Registry): string {
  const lines: string[] = [];
  lines.push("# Architecture registry view");
  lines.push("");
  lines.push(
    "> Generated from `architecture-registry.json` by `scripts/architecture-registry.ts`. Do not edit by hand.",
  );
  lines.push("");
  lines.push(
    "Maturity is project maturity only: it is not specification status, conformance, release or deployment status. Compatibility pins and integration gates live in `compat-spec.json`.",
  );
  lines.push("");
  for (const classification of CLASSIFICATIONS) {
    const projects = registry.projects
      .filter((p) => p.classification === classification)
      .sort((a, b) => a.domain.localeCompare(b.domain) || a.id.localeCompare(b.id));
    if (projects.length === 0) continue;
    lines.push(`## ${title(classification)}`);
    lines.push("");
    lines.push("| Project | Domain | Maturity | Purpose |");
    lines.push("|---|---|---|---|");
    for (const project of projects) {
      lines.push(
        `| [${escapeCell(project.name)}](${project.location.url}) | ${escapeCell(project.domain)} | ${title(project.maturity)} | ${escapeCell(project.purpose)} |`,
      );
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

function renderJson(registry: Registry): string {
  const projects = registry.projects
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((project) => ({
      id: project.id,
      name: project.name,
      purpose: project.purpose,
      repository: project.location.url,
      classification: project.classification,
      domain: project.domain,
      maturity: project.maturity,
      specifications: project.specifications ?? [],
      documentation: project.documentation ?? [],
    }));
  return `${JSON.stringify(
    { schema: VIEW_JSON_SCHEMA, generatedFrom: "architecture-registry.json", projects },
    null,
    2,
  )}\n`;
}

function main(): void {
  const check = process.argv.includes("--check");
  const registry = JSON.parse(readFileSync(REGISTRY_PATH, "utf8")) as Registry;
  const compat = JSON.parse(readFileSync(COMPAT_PATH, "utf8")) as CompatSpec;

  const errors = validate(registry, compat);
  if (errors.length > 0) {
    console.error(`architecture-registry: ${errors.length} invalid`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }

  const markdown = renderMarkdown(registry);
  const json = renderJson(registry);
  const counts = CLASSIFICATIONS.map(
    (c) => `${registry.projects.filter((p) => p.classification === c).length} ${c}`,
  ).join(", ");

  if (check) {
    const stale: string[] = [];
    for (const [path, expected] of [
      [VIEW_MD_PATH, markdown],
      [VIEW_JSON_PATH, json],
    ] as const) {
      let actual = "";
      try {
        actual = readFileSync(path, "utf8");
      } catch {
        stale.push(`${path} is missing`);
        continue;
      }
      if (actual !== expected) stale.push(`${path} is out of date`);
    }
    if (stale.length > 0) {
      console.error("architecture-registry:check failed");
      for (const line of stale) console.error(`  - ${line}`);
      process.exit(1);
    }
    console.log(
      `architecture-registry:check passed (${registry.projects.length} projects: ${counts})`,
    );
    return;
  }

  writeFileSync(VIEW_MD_PATH, markdown);
  writeFileSync(VIEW_JSON_PATH, json);
  console.log(
    `architecture-registry: wrote 2 views (${registry.projects.length} projects: ${counts})`,
  );
}

main();
