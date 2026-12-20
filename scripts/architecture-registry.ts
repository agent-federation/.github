#!/usr/bin/env bun
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const REGISTRY_PATH = resolve(ROOT, "architecture-registry.json");
const COMPAT_PATH = resolve(ROOT, "compat-spec.json");
const VIEW_MD_PATH = resolve(ROOT, "docs", "architecture", "projects.md");
const VIEW_JSON_PATH = resolve(ROOT, "docs", "architecture", "projects.json");
const PROFILE_PATH = resolve(ROOT, "profile", "README.md");
const PROFILE_BEGIN = "<!-- BEGIN GENERATED PROJECT GROUPS -->";
const PROFILE_END = "<!-- END GENERATED PROJECT GROUPS -->";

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
const STATUS_DIMENSIONS = ["specification", "conformance", "release", "deployment"] as const;
const RELATIONSHIP_TYPES = [
  "technical-dependency",
  "integration-gate",
  "evidence-flow",
  "conceptual",
  "planned-integration",
  "blocked-by",
] as const;
const EVIDENCE_KINDS = ["compat-spec", "repository", "issue"] as const;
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

export interface Evidence {
  kind: string;
  ref: string;
}
export interface Relationship {
  target: string;
  type: string;
  evidence?: Evidence;
}
export interface StatusEntry {
  state: string;
  ref?: string;
}
/** Orthogonal status dimensions: never a substitute for project maturity. */
export interface ProjectStatus {
  specification?: StatusEntry;
  conformance?: StatusEntry;
  release?: StatusEntry;
  deployment?: StatusEntry;
}
export interface Project {
  id: string;
  name: string;
  purpose: string;
  classification: string;
  domain: string;
  maturity: string;
  location: { kind: string; url: string };
  status?: ProjectStatus;
  specifications?: { id: string; version: string }[];
  documentation?: string[];
  relationships?: Relationship[];
  provenance?: { status: string; source: string; lastVerified: string };
}
export interface Registry {
  schema: string;
  lastVerified?: string;
  projects: Project[];
}
export interface CompatSpec {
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

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalGithubSlug(url: string): string | undefined {
  const match = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/.exec(url);
  return match ? `${match[1]}/${match[2]}` : undefined;
}

/**
 * Resolve a dot path inside compat-spec.json. Numeric segments index arrays;
 * `key[ID]` selects the array element whose `id` equals ID (for gate lists).
 */
export function resolveCompatPath(
  spec: unknown,
  path: string,
): { found: boolean; value?: unknown } {
  let current: unknown = spec;
  for (const segment of path.split(".")) {
    const selector = /^([^[\]]+)\[([^[\]]+)\]$/.exec(segment);
    if (selector) {
      const key = selector[1]!;
      const id = selector[2]!;
      if (!isObject(current)) return { found: false };
      const list = current[key];
      if (!Array.isArray(list)) return { found: false };
      const match = list.find((item) => isObject(item) && item.id === id);
      if (match === undefined) return { found: false };
      current = match;
      continue;
    }
    if (Array.isArray(current)) {
      const index = Number(segment);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) return { found: false };
      current = current[index];
      continue;
    }
    if (!isObject(current) || !(segment in current)) return { found: false };
    current = current[segment];
  }
  return { found: true, value: current };
}

function validateEvidence(
  project: Project,
  rel: Relationship,
  compat: CompatSpec,
  projectsById: Map<string, Project>,
  errors: string[],
): void {
  const where = `${project.id} -> ${rel.target}`;
  const evidence = rel.evidence;
  if (!evidence) {
    errors.push(`${where}: missing evidence for '${rel.type}'`);
    return;
  }
  if (!EVIDENCE_KINDS.includes(evidence.kind as (typeof EVIDENCE_KINDS)[number])) {
    errors.push(`${where}: unknown evidence kind '${evidence.kind}'`);
    return;
  }
  if (!evidence.ref?.trim()) {
    errors.push(`${where}: missing evidence.ref`);
    return;
  }
  if (rel.type === "integration-gate" && evidence.kind !== "compat-spec") {
    errors.push(`${where}: 'integration-gate' requires compat-spec evidence`);
  }
  if (evidence.kind === "compat-spec") {
    const resolved = resolveCompatPath(compat, evidence.ref);
    if (!resolved.found) {
      errors.push(`${where}: compat-spec evidence '${evidence.ref}' does not resolve`);
      return;
    }
    if (rel.type === "integration-gate") {
      const value = resolved.value;
      if (!isObject(value) || typeof value.id !== "string" || !value.id.startsWith("GATE-")) {
        errors.push(`${where}: integration-gate evidence must resolve to a GATE-* definition`);
      } else {
        const gateId = value.id;
        const participants = Array.isArray(value.repos)
          ? value.repos.filter((repo): repo is string => typeof repo === "string")
          : [];
        const participantSlugs = new Set<string>();
        for (const repo of participants) {
          const slug = compat.repositories?.[repo]?.slug;
          if (typeof slug !== "string") {
            errors.push(
              `${where}: gate ${gateId} participant '${repo}' has no compat-spec repository entry`,
            );
            continue;
          }
          participantSlugs.add(slug);
        }
        for (const endpoint of [project, projectsById.get(rel.target)]) {
          if (endpoint?.location.kind !== "repository") {
            errors.push(
              `${where}: integration-gate endpoints must be repository projects (${endpoint?.id ?? rel.target})`,
            );
            continue;
          }
          const slug = canonicalGithubSlug(endpoint.location.url);
          if (!slug) {
            errors.push(
              `${where}: '${endpoint.id}' location is not a canonical GitHub repository URL`,
            );
            continue;
          }
          const pinned = compat.repositories?.[endpoint.id]?.slug;
          if (typeof pinned !== "string") {
            errors.push(`${where}: '${endpoint.id}' is not a compat-spec repository`);
            continue;
          }
          if (slug !== pinned) {
            errors.push(
              `${where}: '${endpoint.id}' location '${slug}' does not match compat-spec slug '${pinned}'`,
            );
            continue;
          }
          if (!participantSlugs.has(slug)) {
            errors.push(`${where}: '${endpoint.id}' is not a declared participant of ${gateId}`);
          }
        }
      }
    }
  }
  if (evidence.kind === "repository" && !/^https:\/\//.test(evidence.ref)) {
    errors.push(`${where}: repository evidence must be an https URL`);
  }
  if (
    evidence.kind === "issue" &&
    !/^(https:\/\/github\.com\/)?[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+#\d+$/.test(evidence.ref)
  ) {
    errors.push(`${where}: issue evidence must be '<owner>/<repo>#<n>' or a GitHub URL`);
  }
}

export function validate(registry: Registry, compat: CompatSpec): string[] {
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
    if (project.status !== undefined) {
      const status = project.status as unknown;
      if (!isObject(status)) errors.push(`${where}: status must be an object`);
      else if (Object.keys(status).length === 0) {
        errors.push(`${where}: status must declare at least one dimension; omit it instead`);
      } else {
        for (const [dimension, entry] of Object.entries(status)) {
          if (!STATUS_DIMENSIONS.includes(dimension as (typeof STATUS_DIMENSIONS)[number])) {
            errors.push(`${where}: unknown status dimension '${dimension}'`);
          }
          if (!isObject(entry)) {
            errors.push(`${where}: status.${dimension} must be an object`);
            continue;
          }
          const unknown = Object.keys(entry).filter((key) => key !== "state" && key !== "ref");
          if (unknown.length > 0) {
            errors.push(`${where}: status.${dimension} has unknown fields: ${unknown.join(", ")}`);
          }
          if (typeof entry.state !== "string") {
            errors.push(`${where}: status.${dimension}.state must be a string`);
          } else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.state)) {
            errors.push(`${where}: status.${dimension}.state must be lower-kebab-case`);
          } else if (MATURITY.includes(entry.state as (typeof MATURITY)[number])) {
            errors.push(
              `${where}: status.${dimension} repeats the maturity '${entry.state}'; maturity is a separate dimension`,
            );
          }
          if (entry.ref !== undefined) {
            let valid = false;
            if (typeof entry.ref === "string") {
              try {
                valid = new URL(entry.ref).protocol === "https:";
              } catch {
                valid = false;
              }
            }
            if (!valid) errors.push(`${where}: status.${dimension}.ref must be an https URL`);
          }
        }
      }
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

  const locations = new Map<string, string>();
  for (const project of registry.projects) {
    const existing = locations.get(project.location.url);
    if (existing) errors.push(`${project.id}: duplicate location URL (also used by ${existing})`);
    else locations.set(project.location.url, project.id);
  }

  const projectsById = new Map(registry.projects.map((project) => [project.id, project]));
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
      validateEvidence(project, rel, compat, projectsById, errors);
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

export function renderMarkdown(registry: Registry): string {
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

export function renderJson(registry: Registry): string {
  const projects = registry.projects
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((project) => ({
      id: project.id,
      name: project.name,
      purpose: project.purpose,
      location: { kind: project.location.kind, url: project.location.url },
      classification: project.classification,
      domain: project.domain,
      maturity: project.maturity,
      status: project.status ?? null,
      specifications: project.specifications ?? [],
      documentation: project.documentation ?? [],
      relationships: (project.relationships ?? []).map((rel) => ({
        target: rel.target,
        type: rel.type,
        evidence: rel.evidence ?? null,
      })),
      provenance: project.provenance ?? null,
    }));
  return `${JSON.stringify(
    { schema: VIEW_JSON_SCHEMA, generatedFrom: "architecture-registry.json", projects },
    null,
    2,
  )}\n`;
}

const PROFILE_GROUP_TITLES: Record<(typeof CLASSIFICATIONS)[number], string> = {
  core: "Core ecosystem",
  research: "Research",
  experimental: "Experimental projects and demonstrations",
};

/** Renders the organization profile's project groups from the registry. */
export function renderProfileGroups(registry: Registry): string {
  const lines: string[] = [];
  for (const classification of CLASSIFICATIONS) {
    const projects = registry.projects
      .filter((p) => p.classification === classification)
      .sort((a, b) => a.domain.localeCompare(b.domain) || a.id.localeCompare(b.id));
    if (projects.length === 0) continue;
    lines.push(`### ${PROFILE_GROUP_TITLES[classification]}`);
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
  const external = registry.projects.filter((p) => p.location.kind === "external");
  if (external.length > 0) {
    lines.push(
      `External to this organization: ${external.map((p) => `[${escapeCell(p.name)}](${p.location.url})`).join(", ")}.`,
    );
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}

/** Replaces the content between one BEGIN/END marker pair, keeping everything around it. */
export function applyGeneratedBlock(
  document: string,
  begin: string,
  end: string,
  generated: string,
): string {
  const beginCount = document.split(begin).length - 1;
  const endCount = document.split(end).length - 1;
  if (beginCount !== 1 || endCount !== 1) {
    throw new Error(
      `expected exactly one '${begin}' and '${end}' (found ${beginCount} and ${endCount})`,
    );
  }
  const start = document.indexOf(begin) + begin.length;
  const stop = document.indexOf(end);
  return `${document.slice(0, start)}\n${generated}\n${document.slice(stop)}`;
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
  const profile = applyGeneratedBlock(
    readFileSync(PROFILE_PATH, "utf8"),
    PROFILE_BEGIN,
    PROFILE_END,
    renderProfileGroups(registry),
  );
  const counts = CLASSIFICATIONS.map(
    (c) => `${registry.projects.filter((p) => p.classification === c).length} ${c}`,
  ).join(", ");

  if (check) {
    const stale: string[] = [];
    for (const [path, expected] of [
      [VIEW_MD_PATH, markdown],
      [VIEW_JSON_PATH, json],
      [PROFILE_PATH, profile],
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
  writeFileSync(PROFILE_PATH, profile);
  console.log(
    `architecture-registry: wrote 3 views (${registry.projects.length} projects: ${counts})`,
  );
}

if (import.meta.main) main();
