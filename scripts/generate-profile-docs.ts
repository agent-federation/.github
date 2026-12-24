#!/usr/bin/env bun
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const DEFAULT_SPEC = resolve(ROOT, "compat-spec.json");
const DEFAULT_README = resolve(ROOT, "profile", "README.md");
const DEFAULT_LLMS = resolve(ROOT, "llms.txt");

export const BEGIN_MARKER = "<!-- BEGIN GENERATED REPOSITORY INDEX -->";
export const END_MARKER = "<!-- END GENERATED REPOSITORY INDEX -->";
export const LLMS_BEGIN_MARKER = "<!-- BEGIN GENERATED REPOSITORY INVENTORY -->";
export const LLMS_END_MARKER = "<!-- END GENERATED REPOSITORY INVENTORY -->";

interface RepositoryRecord {
  slug: unknown;
  role: unknown;
  provides: unknown;
  consumes: unknown;
}

export interface CompatSpec {
  repositories: unknown;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string, repo: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`repository ${repo}: missing or malformed '${field}'`);
  }
  return value;
}

function requireStringArray(value: unknown, field: string, repo: string): string[] {
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
    throw new Error(`repository ${repo}: missing or malformed '${field}'`);
  }
  return value as string[];
}

function validateSlug(slug: string, repo: string): void {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug)) {
    throw new Error(`repository ${repo}: malformed slug '${slug}'`);
  }
  const [owner, name] = slug.split("/");
  if (owner === "." || owner === ".." || name === "." || name === "..") {
    throw new Error(`repository ${repo}: malformed slug '${slug}'`);
  }
}

function escapeCell(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r\n/g, " ")
    .replace(/\r/g, " ")
    .replace(/\n/g, " ")
    .replace(/\t/g, " ");
}

function repositoryRows(
  spec: CompatSpec,
): { slug: string; role: string; provides: string[]; consumes: string[] }[] {
  const repos = spec.repositories;
  const entries: { key: string; record: RepositoryRecord }[] = [];
  if (Array.isArray(repos)) {
    repos.forEach((r, i) => {
      if (!isObject(r)) throw new Error(`repositories[${i}] is not an object`);
      entries.push({ key: `repositories[${i}]`, record: r as unknown as RepositoryRecord });
    });
  } else if (isObject(repos)) {
    for (const [key, r] of Object.entries(repos)) {
      if (!isObject(r)) throw new Error(`repository ${key} is not an object`);
      entries.push({ key, record: r as unknown as RepositoryRecord });
    }
  } else {
    throw new Error("missing or malformed 'repositories'");
  }

  const seen = new Set<string>();
  const rows = entries.map(({ key, record }) => {
    const slug = requireString(record.slug, "slug", key);
    validateSlug(slug, key);
    if (seen.has(slug)) throw new Error(`duplicate repository slug '${slug}'`);
    seen.add(slug);
    const role = requireString(record.role, "role", key);
    const provides = requireStringArray(record.provides, "provides", key);
    const consumes = requireStringArray(record.consumes, "consumes", key);
    return { slug, role, provides, consumes };
  });

  rows.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  return rows;
}

function repositoryName(slug: string): string {
  return slug.split("/").pop() ?? slug;
}

export function renderRepositoryIndex(spec: CompatSpec): string {
  const rows = repositoryRows(spec);
  const lines: string[] = [];
  lines.push("| Repository | Role | Provides | Consumes |");
  lines.push("|---|---|---|---|");
  for (const r of rows) {
    const name = repositoryName(r.slug);
    const link = `[${escapeCell(name)}](https://github.com/${r.slug})`;
    const provides = r.provides.map(escapeCell).join(", ");
    const consumes = r.consumes.map(escapeCell).join(", ");
    lines.push(`| ${link} | ${escapeCell(r.role)} | ${provides} | ${consumes} |`);
  }
  return lines.join("\n");
}

export function renderRepositoryInventory(spec: CompatSpec): string {
  return repositoryRows(spec)
    .map((r) => `- ${repositoryName(r.slug)}: https://github.com/${r.slug}`)
    .join("\n");
}

export function applyGeneratedBlock(
  document: string,
  generated: string,
  beginMarker: string = BEGIN_MARKER,
  endMarker: string = END_MARKER,
): string {
  const beginCount = document.split(beginMarker).length - 1;
  const endCount = document.split(endMarker).length - 1;
  if (beginCount !== 1 || endCount !== 1) {
    throw new Error(
      `document must contain exactly one BEGIN marker (${beginMarker}) and one END marker (${endMarker}) (found ${beginCount} begin, ${endCount} end)`,
    );
  }
  const beginIdx = document.indexOf(beginMarker);
  const endIdx = document.indexOf(endMarker);
  if (beginIdx > endIdx) {
    throw new Error(`BEGIN marker (${beginMarker}) must precede END marker (${endMarker})`);
  }
  const before = document.slice(0, beginIdx + beginMarker.length);
  const after = document.slice(endIdx);
  return `${before}\n${generated}\n${after}`;
}

export function readPathArg(args: string[], flag: string, fallback: string): string {
  const idx = args.indexOf(flag);
  if (idx < 0) return fallback;
  const value = args[idx + 1];
  return value && !value.startsWith("-") ? value : fallback;
}

function loadSpec(path: string): CompatSpec {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (err) {
    throw new Error(`cannot read spec file ${path}: ${(err as Error).message}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`invalid JSON in ${path}: ${(err as Error).message}`);
  }
  if (!isObject(parsed)) throw new Error("spec root must be an object");
  return parsed as unknown as CompatSpec;
}

function main(): void {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const specPath = readPathArg(args, "--spec", DEFAULT_SPEC);
  const readmeIdx = args.indexOf("--readme");
  const llmsIdx = args.indexOf("--llms");
  const readmePath = readPathArg(args, "--readme", DEFAULT_README);
  const llmsPath = readPathArg(args, "--llms", DEFAULT_LLMS);
  const explicitTargets = readmeIdx >= 0 || llmsIdx >= 0;
  const includeReadme = explicitTargets ? readmeIdx >= 0 : true;
  const includeLlms = explicitTargets ? llmsIdx >= 0 : true;

  const spec = loadSpec(specPath);
  const generatedIndex = renderRepositoryIndex(spec);
  const generatedInventory = renderRepositoryInventory(spec);

  const targets = [
    ...(includeReadme
      ? [
          {
            path: readmePath,
            kind: "index",
            generated: generatedIndex,
            begin: BEGIN_MARKER,
            end: END_MARKER,
          },
        ]
      : []),
    ...(includeLlms
      ? [
          {
            path: llmsPath,
            kind: "inventory",
            generated: generatedInventory,
            begin: LLMS_BEGIN_MARKER,
            end: LLMS_END_MARKER,
          },
        ]
      : []),
  ];

  const updates: { path: string; content: string }[] = [];
  let stale = false;
  for (const target of targets) {
    const document = readFileSync(target.path, "utf8");
    let expected: string;
    try {
      expected = applyGeneratedBlock(document, target.generated, target.begin, target.end);
    } catch (err) {
      throw new Error(`${target.path}: ${(err as Error).message}`);
    }
    if (document === expected) continue;
    if (check) {
      console.error(
        `docs:check failed — ${target.path}: generated repository ${target.kind} is stale or malformed; run bun run docs:generate`,
      );
      stale = true;
    } else {
      updates.push({ path: target.path, content: expected });
    }
  }

  if (check) {
    if (stale) process.exit(1);
    console.log("docs:check passed");
    return;
  }
  for (const update of updates) {
    writeFileSync(update.path, update.content);
  }
  for (const target of targets) {
    console.log("docs:generate wrote", target.path);
  }
}

if (import.meta.main) {
  try {
    main();
  } catch (err) {
    console.error(`generate-profile-docs: ${(err as Error).message}`);
    process.exit(1);
  }
}
