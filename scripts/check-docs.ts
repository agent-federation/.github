#!/usr/bin/env bun
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const COMPAT_SPEC_PATH = resolve(ROOT, "compat-spec.json");
const REGISTRY_PATH = resolve(ROOT, "architecture-registry.json");
const LLMS_PATH = resolve(ROOT, "llms.txt");
const STATUS_PATH = resolve(ROOT, "docs/federation/status.md");

export interface CompatRepository {
  pinnedSha: string;
  provides: string[];
  consumes: string[];
}

export interface CompatGate {
  id: string;
  name: string;
  description: string;
  repos: string[];
}

export interface CompatSpec {
  repositories: Record<string, CompatRepository>;
  integrationGates: CompatGate[];
}

export interface RegistryProject {
  classification: string;
  location?: { kind?: string; url?: string };
}

export interface Registry {
  projects: RegistryProject[];
}

function markdownFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.isFile() && entry.name.endsWith(".md") ? [path] : [];
  });
}

/** Local markdown link targets, relative to the file, without fragments or schemes. */
export function localLinks(file: string): string[] {
  return [...readFileSync(file, "utf8").matchAll(/\]\(([^)\s]+)/g)]
    .map((match) => match[1]!.split("#")[0]!)
    .filter((target) => target && !/^[a-z][a-z0-9+.-]*:/i.test(target));
}

/** Every relative link in the control-plane entrance pages and docs must resolve. */
export function localLinkErrors(root: string): string[] {
  const files = [
    join(root, "README.md"),
    join(root, "profile/README.md"),
    ...markdownFiles(join(root, "docs")),
  ].filter((file) => existsSync(file));
  const errors: string[] = [];
  for (const file of files) {
    for (const target of localLinks(file)) {
      if (!existsSync(resolve(dirname(file), target))) {
        errors.push(`${relative(root, file)}: missing local link ${target}`);
      }
    }
  }
  return errors;
}

/** A federation page that is not linked from the control-plane README is invisible. */
export function federationIndexErrors(root: string): string[] {
  const readme = join(root, "README.md");
  if (!existsSync(readme)) return [];
  const linked = new Set(localLinks(readme).map((target) => resolve(dirname(readme), target)));
  return markdownFiles(join(root, "docs/federation"))
    .filter((file) => !linked.has(file))
    .map((file) => `docs/federation: ${relative(root, file)} is not linked from README.md`);
}

/** llms.txt must list exactly the core repository projects in the registry. */
export function llmsInventoryErrors(registry: Registry, llms: string): string[] {
  const core = registry.projects
    .filter(
      (project) =>
        project.classification === "core" &&
        project.location?.kind === "repository" &&
        typeof project.location.url === "string",
    )
    .map((project) => project.location!.url!.replace(/\/$/, ""))
    .sort();
  const section = llms.split(/^## Repositories\s*$/m)[1]?.split(/^## /m)[0] ?? "";
  const listed = new Set<string>();
  for (const line of section.split(/\r?\n/)) {
    const match = line.match(/^\s*-\s+[^:]+:\s+(https:\/\/github\.com\/[^/\s]+\/[^/\s]+)\/?\s*$/);
    if (match) listed.add(match[1]!.replace(/\/$/, ""));
  }
  const errors: string[] = [];
  for (const url of core)
    if (!listed.has(url)) errors.push(`llms.txt: missing core repository ${url}`);
  for (const url of listed)
    if (!core.includes(url)) errors.push(`llms.txt: unexpected repository ${url}`);
  return errors;
}

/** The federation status tables must copy compat-spec.json, not paraphrase it. */
export function statusTableErrors(spec: CompatSpec, markdown: string): string[] {
  const rows = markdown
    .split(/\r?\n/)
    .filter((line) => line.trim().startsWith("|"))
    .map((line) =>
      line
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((cell) => cell.trim()),
    );
  const errors: string[] = [];

  for (const [name, repository] of Object.entries(spec.repositories)) {
    const row = rows.find((cells) =>
      cells[0]?.includes(`](https://github.com/agent-federation/${name})`),
    );
    if (!row) {
      errors.push(`status.md: missing pinned row for ${name}`);
      continue;
    }
    const pin = row[2] ?? "";
    const provides = row[4] ?? "";
    const consumes = row[5] ?? "";
    const gates = row[6] ?? "";
    if (!pin || !repository.pinnedSha.startsWith(pin)) {
      errors.push(
        `status.md: ${name} pin ${pin || "(empty)"} is not a prefix of ${repository.pinnedSha}`,
      );
    }
    if (provides !== repository.provides.join(", ")) {
      errors.push(`status.md: ${name} provides mismatch: ${provides}`);
    }
    const expectedConsumes = repository.consumes.length > 0 ? repository.consumes.join(", ") : "—";
    if (consumes !== expectedConsumes) {
      errors.push(`status.md: ${name} consumes mismatch: ${consumes}`);
    }
    const expectedGates = spec.integrationGates
      .filter((gate) => gate.repos.includes(name))
      .map((gate) => gate.id)
      .sort();
    const docGates = [...gates.matchAll(/GATE-\d+/g)].map((match) => match[0]).sort();
    if (JSON.stringify(docGates) !== JSON.stringify(expectedGates)) {
      errors.push(
        `status.md: ${name} gates ${docGates.join(", ") || "(none)"} != ${expectedGates.join(", ") || "(none)"}`,
      );
    }
  }

  for (const gate of spec.integrationGates) {
    const row = rows.find((cells) => cells[0] === gate.id);
    if (!row) {
      errors.push(`status.md: missing gate row for ${gate.id}`);
      continue;
    }
    const name = row[1] ?? "";
    const repos = (row[2] ?? "")
      .split(",")
      .map((repo) => repo.trim())
      .filter(Boolean);
    const description = row[3] ?? "";
    if (name !== gate.name) errors.push(`status.md: ${gate.id} name mismatch: ${name}`);
    if (description !== gate.description) {
      errors.push(`status.md: ${gate.id} description mismatch: ${description}`);
    }
    const sortedRepos = [...repos].sort();
    const sortedGateRepos = [...gate.repos].sort();
    if (JSON.stringify(sortedRepos) !== JSON.stringify(sortedGateRepos)) {
      errors.push(
        `status.md: ${gate.id} repositories ${repos.join(", ")} != ${gate.repos.join(", ")}`,
      );
    }
  }

  return errors;
}

function main(): void {
  const registry = JSON.parse(readFileSync(REGISTRY_PATH, "utf8")) as Registry;
  const spec = JSON.parse(readFileSync(COMPAT_SPEC_PATH, "utf8")) as CompatSpec;
  const errors = [
    ...localLinkErrors(ROOT),
    ...federationIndexErrors(ROOT),
    ...llmsInventoryErrors(registry, readFileSync(LLMS_PATH, "utf8")),
    ...statusTableErrors(spec, readFileSync(STATUS_PATH, "utf8")),
  ];
  if (errors.length > 0) {
    for (const error of errors) console.error(`docs:guard: ${error}`);
    process.exit(1);
  }
  console.log("docs:guard passed");
}

if (import.meta.main) main();
