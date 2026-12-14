#!/usr/bin/env bun
/**
 * Spike 0: read-only ontology inventory of the federation.
 *
 * Gathers what already exists instead of inventing a new layer:
 *   - nodes: repositories declared in compat-spec.json (plus the control plane itself);
 *   - relations: provides/consumes/duplicates/... between them;
 *   - for each relation, separate lists of observations (measured | inferred),
 *     declarations (machine | prose) and recognitions (unreviewed | accepted | ...).
 *
 * Canonical output (docs/ontology/inventory.json) is deterministic and reads
 * tracked content at pinned SHAs via the git object database, never the working
 * tree. Working-tree state (HEAD, dirty, nested checkouts, undeclared siblings)
 * goes to a separate, non-committed environment report (--environment).
 *
 * Usage:
 *   bun scripts/ontology-inventory.ts                 # regenerate inventory
 *   bun scripts/ontology-inventory.ts --check         # validate committed artifact
 *   bun scripts/ontology-inventory.ts --check --full  # regenerate and byte-compare
 *   bun scripts/ontology-inventory.ts --environment   # working-tree diagnostics
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateJsonSchema } from "./validate-specs.js";

const ROOT = resolve(import.meta.dir, "..");
const OUT_DIR = resolve(ROOT, "docs/ontology");
const INVENTORY_PATH = resolve(OUT_DIR, "inventory.json");
const SCHEMA_PATH = resolve(OUT_DIR, "inventory.schema.json");

const INVENTORY_SCHEMA = "agent-federation/ontology-inventory/0.1";
const ENVIRONMENT_SCHEMA = "agent-federation/ontology-environment/0.1";
const GENERATOR = "scripts/ontology-inventory.ts";

/** Types whose meaning does not depend on endpoint order. */
const SYMMETRIC_TYPES = new Set(["duplicates"]);
/** Two repositories must share at least this many files to count as duplicates. */
const MIN_DUPLICATE_FILES = 5;
/** Files that are shared boilerplate, never evidence of a semantic relation. */
const BOILERPLATE = [
  /(^|\/)LICENSE(\.[a-z]+)?$/,
  /(^|\/)\.gitignore$/,
  /(^|\/)biome\.json$/,
  /(^|\/)tsconfig[^/]*\.json$/,
  /(^|\/)CODE_OF_CONDUCT\.md$/,
  /(^|\/)SECURITY\.md$/,
  /(^|\/)\.github\//,
  /(^|\/)\.entire\//,
  /(^|\/)\.agents\//,
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Membership = "member" | "evidence-provider" | "external" | "legacy";
export type NodeKind = "repository" | "contract" | "gate" | "component" | "external-tool";

export interface SourceRef {
  repo: string;
  sha: string;
  path?: string;
  locator?: string;
  contentDigest?: string | null;
}

export interface NodeRecord {
  id: string;
  kind: NodeKind;
  membership: Membership;
  remote: string | null;
  pin: { sha: string; source: string } | null;
}

export interface Observation {
  id: string;
  kind: "measured" | "inferred";
  method: string;
  ref: SourceRef;
}

export interface Declaration {
  id: string;
  form: "machine" | "prose";
  ref: SourceRef;
}

export interface Recognition {
  id: string;
  status: "unreviewed" | "accepted" | "rejected" | "disputed";
  domain: string | null;
  subject: string | null;
  decisionRef: string | null;
  validity: { from: string | null; to: string | null };
  basis: string | null;
}

export interface Relation {
  id: string;
  type: string;
  from: string;
  to: string;
  qualifiers: Record<string, string>;
  observations: Observation[];
  declarations: Declaration[];
  recognitions: Recognition[];
}

export interface Finding {
  category: string;
  severity: "info" | "warn" | "error";
  status: "open" | "classified";
  classification?: "unavailable" | "stale" | "unresolved" | "mismatch" | null;
  subject: string;
  evidenceRefs: string[];
  detail: string;
}

export interface Inventory {
  schema: string;
  generatedFrom: { controlPlaneSha: string; generator: string };
  nodes: NodeRecord[];
  relations: Relation[];
  findings: Finding[];
}

interface CompatSpec {
  repositories: Record<
    string,
    { slug?: string; role?: string; pinnedSha?: string; checkout?: string }
  >;
  enginePins?: Record<
    string,
    { repository?: string; commit?: string; version?: string; source?: string }
  >;
}

interface TreeEntry {
  path: string;
  blob: string;
}

interface Checkout {
  key: string;
  dir: string | null;
  pin: string | null;
}

// ---------------------------------------------------------------------------
// Pure helpers (exported for tests)
// ---------------------------------------------------------------------------

function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/** JSON with object keys sorted recursively; the basis of content-addressed ids. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  const body = keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`);
  return `{${body.join(",")}}`;
}

export function evidenceId(prefix: "obs" | "decl" | "rec", body: unknown): string {
  return `${prefix}:${sha256Hex(stableStringify(body)).slice(0, 12)}`;
}

export function normalizeRelationId(
  from: string,
  type: string,
  to: string,
  qualifiers: Record<string, string> = {},
): string {
  const [a, b] = SYMMETRIC_TYPES.has(type) && from > to ? [to, from] : [from, to];
  const qualifierText = Object.entries(qualifiers)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join(",");
  return `rel:${a}:${type}:${b}${qualifierText ? `@${qualifierText}` : ""}`;
}

export function makeObservation(
  kind: Observation["kind"],
  method: string,
  ref: SourceRef,
): Observation {
  const body = { kind, method, ref };
  return { id: evidenceId("obs", body), ...body };
}

export function makeDeclaration(form: Declaration["form"], ref: SourceRef): Declaration {
  const body = { form, ref };
  return { id: evidenceId("decl", body), ...body };
}

export function makeRecognition(
  relationId: string,
  status: Recognition["status"],
  fields: Partial<Omit<Recognition, "id" | "status">> = {},
): Recognition {
  const body = {
    relation: relationId,
    status,
    domain: fields.domain ?? null,
    subject: fields.subject ?? null,
    decisionRef: fields.decisionRef ?? null,
    validity: fields.validity ?? { from: null, to: null },
    basis: fields.basis ?? null,
  };
  return { id: evidenceId("rec", body), ...body };
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Map<string, T>();
  for (const item of items) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()].sort((left, right) => (left.id < right.id ? -1 : 1));
}

/**
 * Merge relations sharing an id: one semantic edge, many ways of knowing it.
 * Relation identity never depends on the extraction method.
 */
export function aggregateRelations(relations: Relation[]): Relation[] {
  const merged = new Map<string, Relation>();
  for (const relation of relations) {
    const existing = merged.get(relation.id);
    if (!existing) {
      merged.set(relation.id, {
        ...relation,
        qualifiers: { ...relation.qualifiers },
        observations: [...relation.observations],
        declarations: [...relation.declarations],
        recognitions: [...relation.recognitions],
      });
      continue;
    }
    if (
      existing.from !== relation.from ||
      existing.to !== relation.to ||
      existing.type !== relation.type ||
      stableStringify(existing.qualifiers) !== stableStringify(relation.qualifiers)
    ) {
      throw new Error(`relation id collision: ${relation.id}`);
    }
    existing.observations.push(...relation.observations);
    existing.declarations.push(...relation.declarations);
    existing.recognitions.push(...relation.recognitions);
  }
  return [...merged.values()]
    .map((relation) => ({
      ...relation,
      observations: dedupeById(relation.observations),
      declarations: dedupeById(relation.declarations),
      recognitions: dedupeById(relation.recognitions),
    }))
    .sort((left, right) => (left.id < right.id ? -1 : 1));
}

// ---------------------------------------------------------------------------
// Git access. Canonical data comes from the object database at a pinned SHA.
// ---------------------------------------------------------------------------

function gitText(dir: string, args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 512 * 1024 * 1024,
  });
}

function gitBuffer(dir: string, args: string[]): Buffer {
  return execFileSync("git", ["-C", dir, ...args], {
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 512 * 1024 * 1024,
  }) as Buffer;
}

function gitMaybe(dir: string, args: string[]): string | null {
  try {
    return gitText(dir, args);
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status === 1) return null;
    throw error;
  }
}

function checkoutPath(name: string, root = ROOT): string | null {
  for (const candidate of [resolve(root, "..", name), resolve(root, name)]) {
    if (existsSync(resolve(candidate, ".git"))) return candidate;
  }
  return null;
}

function readAt(dir: string, sha: string, path: string): Buffer | null {
  try {
    return gitBuffer(dir, ["cat-file", "blob", `${sha}:${path}`]);
  } catch {
    return null;
  }
}

/**
 * Canonical read: only tracked content at the given SHA. A missing blob is a
 * missing input, never a reason to substitute the working tree.
 */
export function readControlPlaneFile(path: string, sha: string, root = ROOT): Buffer | null {
  return readAt(root, sha, path);
}

function listTree(dir: string, sha: string): TreeEntry[] {
  const output = gitText(dir, ["ls-tree", "-r", "--full-tree", sha]);
  const entries: TreeEntry[] = [];
  for (const line of output.split("\n")) {
    if (!line) continue;
    const tab = line.indexOf("\t");
    if (tab < 0) continue;
    const [mode, type, blob] = line.slice(0, tab).split(" ");
    if (type !== "blob" || (mode !== "100644" && mode !== "100755")) continue;
    entries.push({ path: line.slice(tab + 1), blob: blob! });
  }
  return entries;
}

interface GrepHit {
  path: string;
  line: number;
  text: string;
}

/**
 * Parse one `git grep <tree>` line: `<object-id>:<path>:<line>:<text>`.
 * Object ids may be SHA-1 (40 hex) or SHA-256 (64 hex).
 */
export function parseGrepLine(raw: string): GrepHit | null {
  const withoutOid = raw.replace(/^[0-9a-f]{40}(?:[0-9a-f]{24})?:/, "");
  const first = withoutOid.indexOf(":");
  const second = withoutOid.indexOf(":", first + 1);
  if (first < 0 || second < 0) return null;
  const line = Number(withoutOid.slice(first + 1, second));
  if (!Number.isFinite(line)) return null;
  return {
    path: withoutOid.slice(0, first),
    line,
    text: withoutOid.slice(second + 1),
  };
}

function gitGrep(dir: string, sha: string, pattern: string, pathspecs: string[]): GrepHit[] {
  const output = gitMaybe(dir, ["grep", "-n", "-I", "-E", pattern, sha, "--", ...pathspecs]);
  if (!output) return [];
  const hits: GrepHit[] = [];
  for (const raw of output.split("\n")) {
    if (!raw) continue;
    const hit = parseGrepLine(raw);
    if (hit) hits.push(hit);
  }
  return hits;
}

// ---------------------------------------------------------------------------
// Token resolution: repo ids are stable; aliases are explicit declarations.
// ---------------------------------------------------------------------------

export function resolveToken(
  token: string,
  repoIds: string[],
  aliases: Record<string, string> = {},
): string | undefined {
  const alias = aliases[token] ?? aliases[token.toUpperCase()];
  if (alias && repoIds.includes(alias)) return alias;
  const lower = token.toLowerCase();
  if (repoIds.includes(lower)) return lower;
  const bySegment = repoIds.filter((id) => id.split("-").includes(lower));
  return bySegment.length === 1 ? bySegment[0] : undefined;
}

/** Split GATEWAY_UIA_ROOT into the referencing repo and the referenced one. */
export function parseEnvRootName(
  name: string,
  repoIds: string[],
  aliases: Record<string, string> = {},
): { from?: string; to?: string } {
  if (!name.endsWith("_ROOT")) return {};
  const parts = name.slice(0, -"_ROOT".length).split("_").filter(Boolean);
  const resolved = parts
    .map((part) => resolveToken(part, repoIds, aliases))
    .filter((id): id is string => id !== undefined);
  const unique = [...new Set(resolved)];
  // A single resolved repo means the variable is just a path to it (UIA_ROOT,
  // CB_REPO_ROOT); a semantic edge exists only when two distinct repos appear.
  if (unique.length < 2) return {};
  return { from: unique[0], to: unique[unique.length - 1] };
}

// ---------------------------------------------------------------------------
// Inventory construction
// ---------------------------------------------------------------------------

interface Semantics {
  tokens?: Record<string, string>;
  externalNodes?: NodeRecord[];
}

function loadSemantics(sha: string, root: string): Semantics {
  const bytes = readControlPlaneFile("docs/ontology/semantics.json", sha, root);
  if (!bytes) return {};
  return JSON.parse(bytes.toString("utf8")) as Semantics;
}

function loadSpec(sha: string, root: string): CompatSpec {
  const bytes = readControlPlaneFile("compat-spec.json", sha, root);
  if (!bytes) throw new Error("compat-spec.json not found");
  return JSON.parse(bytes.toString("utf8")) as CompatSpec;
}

function controlPlaneRemote(sha: string, root: string): string | null {
  const mapBytes = readControlPlaneFile(".agent/map.json", sha, root);
  if (!mapBytes) return null;
  const map = JSON.parse(mapBytes.toString("utf8")) as { repository?: string };
  return map.repository ? `https://github.com/${map.repository}.git` : null;
}

function membershipFor(repoKey: string, role: string | undefined): Membership {
  if (role === "Offline Assurance" || repoKey.startsWith("contract-builder-independent")) {
    return "evidence-provider";
  }
  return "member";
}

function parseTarget(text: string, repoIds: string[]): string | undefined {
  const trimmed = text.trim();
  const exact = repoIds.filter(
    (id) =>
      trimmed === id ||
      trimmed.startsWith(`${id} `) ||
      trimmed.startsWith(`${id}(`) ||
      trimmed.startsWith(`${id} (`),
  );
  if (exact.length > 0) return exact.sort((left, right) => right.length - left.length)[0];
  const first = trimmed.split(/[\s(]/)[0];
  return first && repoIds.includes(first) ? first : undefined;
}

/**
 * Which semantic edge does an engine lock belong to? The declaration names one
 * target, the lock may name another; they are kept as distinct edges and the
 * mismatch is reported, never silently attached to the declared edge.
 */
export function resolveEngineTargets(
  declaredRepository: string,
  observedRepository: string | undefined,
): { declaredTarget: string; measuredTarget: string | null; mismatch: boolean } {
  const declaredTarget = declaredRepository.split("/").pop() ?? declaredRepository;
  const measuredTarget = observedRepository
    ? (observedRepository.split("/").pop() ?? observedRepository)
    : null;
  return {
    declaredTarget,
    measuredTarget,
    mismatch: measuredTarget !== null && measuredTarget !== declaredTarget,
  };
}

function addRelation(
  map: Map<string, Relation>,
  type: string,
  from: string,
  to: string,
  qualifiers: Record<string, string> = {},
): Relation {
  const id = normalizeRelationId(from, type, to, qualifiers);
  const existing = map.get(id);
  if (existing) return existing;
  const relation: Relation = {
    id,
    type,
    from,
    to,
    qualifiers: Object.fromEntries(Object.entries(qualifiers).sort(([a], [b]) => (a < b ? -1 : 1))),
    observations: [],
    declarations: [],
    recognitions: [makeRecognition(id, "unreviewed")],
  };
  map.set(id, relation);
  return relation;
}

function pushObservation(relation: Relation, observation: Observation): void {
  if (!relation.observations.some((existing) => existing.id === observation.id)) {
    relation.observations.push(observation);
  }
}

function pushDeclaration(relation: Relation, declaration: Declaration): void {
  if (!relation.declarations.some((existing) => existing.id === declaration.id)) {
    relation.declarations.push(declaration);
  }
}

export function buildInventory(
  options: { root?: string; controlPlaneSha?: string } = {},
): Inventory {
  const root = options.root ?? ROOT;
  const cpSha = options.controlPlaneSha ?? gitText(root, ["rev-parse", "HEAD"]).trim();
  const spec = loadSpec(cpSha, root);
  const repoIds = Object.keys(spec.repositories).sort();
  const semantics = loadSemantics(cpSha, root);
  const aliases = semantics.tokens ?? {};

  const nodes: NodeRecord[] = [
    {
      id: "control-plane",
      kind: "repository",
      membership: "member",
      remote: controlPlaneRemote(cpSha, root),
      pin: null,
    },
  ];
  for (const repoId of repoIds) {
    const entry = spec.repositories[repoId]!;
    nodes.push({
      id: repoId,
      kind: "repository",
      membership: membershipFor(repoId, entry.role),
      remote: entry.slug ? `https://github.com/${entry.slug}.git` : null,
      pin: entry.pinnedSha
        ? { sha: entry.pinnedSha, source: `compat-spec.json#/repositories/${repoId}/pinnedSha` }
        : null,
    });
  }
  for (const external of semantics.externalNodes ?? []) nodes.push(external);
  nodes.sort((left, right) => (left.id < right.id ? -1 : 1));
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  const relations = new Map<string, Relation>();
  const findings: Finding[] = [];
  const checkouts = new Map<string, Checkout>();
  for (const repoId of repoIds) {
    const dir = checkoutPath(repoId, root);
    checkouts.set(repoId, { key: repoId, dir, pin: spec.repositories[repoId]?.pinnedSha ?? null });
  }

  // Declared consumes edges. These are prose today: free-text strings inside JSON.
  for (const repoId of repoIds) {
    const entry = spec.repositories[repoId]!;
    const consumes = (entry as { consumes?: string[] }).consumes ?? [];
    consumes.forEach((text, index) => {
      const target = parseTarget(text, repoIds);
      if (!target) {
        findings.push({
          category: "unresolved-target",
          severity: "warn",
          status: "open",
          subject: `consumes:${repoId}:${index}`,
          evidenceRefs: [],
          detail: `cannot resolve consumes entry to a repository node: ${text}`,
        });
        return;
      }
      const relation = addRelation(relations, "consumes", repoId, target);
      const declaration = makeDeclaration("prose", {
        repo: "control-plane",
        sha: cpSha,
        path: "compat-spec.json",
        locator: `/repositories/${repoId}/consumes/${index}`,
      });
      pushDeclaration(relation, declaration);
    });
  }

  // Engine pins: the declaration and the measurement stay on their own edges.
  for (const [engineKey, enginePin] of Object.entries(spec.enginePins ?? {})) {
    if (!enginePin.source || !enginePin.repository || !enginePin.commit) continue;
    const [sourceRepo, ...rest] = enginePin.source.split("/");
    const sourcePath = rest.join("/");
    if (!sourceRepo || !sourcePath || !repoIds.includes(sourceRepo)) continue;
    const declaredTarget = enginePin.repository.split("/").pop();
    if (!declaredTarget || !repoIds.includes(declaredTarget)) {
      findings.push({
        category: "unresolved-target",
        severity: "warn",
        status: "open",
        subject: `enginePins:${engineKey}`,
        evidenceRefs: [],
        detail: `engine pin targets unknown repository: ${enginePin.repository}`,
      });
      continue;
    }
    const checkout = checkouts.get(sourceRepo);
    const node = nodeById.get(sourceRepo);
    if (!checkout?.dir || !node?.pin) {
      findings.push({
        category: "unavailable-checkout",
        severity: "warn",
        status: "classified",
        classification: "unavailable",
        subject: sourceRepo,
        evidenceRefs: [],
        detail: `checkout unavailable, cannot read ${sourcePath} at pinned SHA`,
      });
      continue;
    }
    const bytes = readAt(checkout.dir, node.pin.sha, sourcePath);
    if (!bytes) {
      findings.push({
        category: "unavailable-checkout",
        severity: "warn",
        status: "classified",
        classification: "unavailable",
        subject: sourceRepo,
        evidenceRefs: [],
        detail: `cannot read ${sourcePath} at ${node.pin.sha}`,
      });
      continue;
    }

    let lock: { repository?: string; commit?: string } | null = null;
    try {
      lock = JSON.parse(bytes.toString("utf8")) as { repository?: string; commit?: string };
    } catch {
      findings.push({
        category: "unresolved-target",
        severity: "warn",
        status: "open",
        subject: `enginePins:${engineKey}`,
        evidenceRefs: [],
        detail: `cannot parse ${sourcePath} at ${node.pin.sha}; target unverified`,
      });
      continue;
    }

    const resolution = resolveEngineTargets(enginePin.repository, lock.repository);
    const declaredRelation = addRelation(relations, "consumes", sourceRepo, declaredTarget);
    const observation = makeObservation("measured", "lock-file", {
      repo: sourceRepo,
      sha: node.pin.sha,
      path: sourcePath,
      locator: "/commit",
      contentDigest: `sha256:${sha256Hex(bytes)}`,
    });
    const specDeclaration = makeDeclaration("machine", {
      repo: "control-plane",
      sha: cpSha,
      path: "compat-spec.json",
      locator: `/enginePins/${engineKey}`,
    });
    const ownerDeclaration = makeDeclaration("machine", {
      repo: sourceRepo,
      sha: node.pin.sha,
      path: sourcePath,
      locator: "/",
    });

    if (resolution.mismatch) {
      if (resolution.measuredTarget && repoIds.includes(resolution.measuredTarget)) {
        const measuredRelation = addRelation(
          relations,
          "consumes",
          sourceRepo,
          resolution.measuredTarget,
        );
        pushObservation(measuredRelation, observation);
        pushDeclaration(measuredRelation, ownerDeclaration);
        pushDeclaration(declaredRelation, specDeclaration);
        findings.push({
          category: "pin-mismatch",
          severity: "error",
          status: "open",
          subject: declaredRelation.id,
          evidenceRefs: [
            observation.id,
            ...measuredRelation.declarations.map((declaration) => declaration.id),
            ...declaredRelation.declarations.map((declaration) => declaration.id),
          ],
          detail: `compat-spec declares ${enginePin.repository}@${enginePin.commit}, but ${sourcePath} names ${lock.repository}@${lock.commit}; measurement kept on ${measuredRelation.id}`,
        });
      } else {
        pushDeclaration(declaredRelation, specDeclaration);
        findings.push({
          category: "unresolved-target",
          severity: "warn",
          status: "open",
          subject: declaredRelation.id,
          evidenceRefs: [specDeclaration.id],
          detail: `${sourcePath} names unknown repository ${lock.repository}; measurement not attached`,
        });
      }
      continue;
    }

    pushObservation(declaredRelation, observation);
    pushDeclaration(declaredRelation, specDeclaration);
    pushDeclaration(declaredRelation, ownerDeclaration);
    if (lock.commit !== enginePin.commit) {
      findings.push({
        category: "pin-mismatch",
        severity: "error",
        status: "open",
        subject: declaredRelation.id,
        evidenceRefs: [observation.id, specDeclaration.id, ownerDeclaration.id],
        detail: `compat-spec pins ${enginePin.repository}@${enginePin.commit}, but ${sourcePath} pins @${lock.commit}`,
      });
    }
  }

  // Inferred observations from code: env roots read by an agent. Test files
  // are not users of the dependency they exercise, so they are skipped.
  for (const repoId of repoIds) {
    const checkout = checkouts.get(repoId);
    const node = nodeById.get(repoId);
    if (!checkout?.dir || !node?.pin) continue;
    for (const hit of gitGrep(checkout.dir, node.pin.sha, "[A-Z][A-Z0-9]*(_[A-Z0-9]+)*_ROOT", [
      "*.ts",
      "*.js",
      "*.mjs",
      "*.cjs",
    ])) {
      if (/(^|\/)tests?\//.test(hit.path) || /\.test\./.test(hit.path)) continue;
      const names = hit.text.match(/[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*_ROOT/g) ?? [];
      for (const name of names) {
        const parsed = parseEnvRootName(name, repoIds, aliases);
        if (parsed.from && parsed.to) {
          const relation = addRelation(relations, "consumes", parsed.from, parsed.to);
          pushObservation(
            relation,
            makeObservation("inferred", "env-var-read", {
              repo: repoId,
              sha: node.pin.sha,
              path: hit.path,
              locator: `L${hit.line}:${name}`,
            }),
          );
        }
      }
    }
  }

  // ...and the matching assignments that wire those roots in CI.
  for (const hit of gitGrep(root, cpSha, "env\\.[A-Z0-9_]+_ROOT", ["scripts/*.ts"])) {
    const match = /env\.([A-Z0-9_]+_ROOT)\s*=\s*sibling\(\s*"([a-z0-9-]+)"\s*\)/.exec(hit.text);
    if (!match) continue;
    const name = match[1]!;
    const sibling = match[2]!;
    const parsed = parseEnvRootName(name, repoIds, aliases);
    if (parsed.from && parsed.to) {
      const relation = addRelation(relations, "consumes", parsed.from, parsed.to);
      pushObservation(
        relation,
        makeObservation("measured", "env-assignment", {
          repo: "control-plane",
          sha: cpSha,
          path: hit.path,
          locator: `L${hit.line}:${name}`,
        }),
      );
      if (parsed.to !== sibling) {
        findings.push({
          category: "pin-mismatch",
          severity: "warn",
          status: "open",
          subject: relation.id,
          evidenceRefs: [],
          detail: `${name} is assigned sibling("${sibling}") but resolves to ${parsed.to}`,
        });
      }
    }
  }

  // Duplicates: content equality at pinned SHAs. Never promoted to derived-from.
  const contentByRepo = new Map<string, { sha: string; entries: TreeEntry[] }>();
  for (const repoId of repoIds) {
    const checkout = checkouts.get(repoId);
    const node = nodeById.get(repoId);
    if (!checkout?.dir || !node?.pin) continue;
    const entries = listTree(checkout.dir, node.pin.sha).filter(
      (entry) => !BOILERPLATE.some((pattern) => pattern.test(entry.path)),
    );
    contentByRepo.set(repoId, { sha: node.pin.sha, entries });
  }
  const reposWithContent = [...contentByRepo.keys()].sort();
  const oidIndex = new Map<string, Map<string, string[]>>();
  for (const repoId of reposWithContent) {
    for (const entry of contentByRepo.get(repoId)!.entries) {
      const byRepo = oidIndex.get(entry.blob) ?? new Map<string, string[]>();
      const paths = byRepo.get(repoId) ?? [];
      paths.push(entry.path);
      byRepo.set(repoId, paths);
      oidIndex.set(entry.blob, byRepo);
    }
  }
  interface PairAccumulator {
    oids: string[];
    pathsA: string[];
    pathsB: string[];
  }
  const pairs = new Map<string, PairAccumulator>();
  for (const [oid, byRepo] of oidIndex) {
    if (byRepo.size < 2) continue;
    const repos = [...byRepo.keys()].sort();
    for (let i = 0; i < repos.length; i += 1) {
      for (let j = i + 1; j < repos.length; j += 1) {
        const left = repos[i]!;
        const right = repos[j]!;
        const key = `${left}|${right}`;
        const accumulator = pairs.get(key) ?? { oids: [], pathsA: [], pathsB: [] };
        accumulator.oids.push(oid);
        accumulator.pathsA.push(...(byRepo.get(left) ?? []));
        accumulator.pathsB.push(...(byRepo.get(right) ?? []));
        pairs.set(key, accumulator);
      }
    }
  }
  for (const [key, accumulator] of [...pairs.entries()].sort()) {
    if (accumulator.oids.length < MIN_DUPLICATE_FILES) continue;
    const [left, right] = key.split("|") as [string, string];
    const leftContent = contentByRepo.get(left)!;
    const rightContent = contentByRepo.get(right)!;
    const { prefixA, prefixB } = alignPrefix(accumulator.pathsA, accumulator.pathsB);
    const filesA = countUnder(leftContent.entries, prefixA);
    const filesB = countUnder(rightContent.entries, prefixB);
    const matched = accumulator.oids.length;
    const extrasA = Math.max(0, filesA - matched);
    const extrasB = Math.max(0, filesB - matched);
    const relation = addRelation(relations, "duplicates", left, right);
    pushObservation(
      relation,
      makeObservation("measured", "hash-equality", {
        repo: left,
        sha: leftContent.sha,
        path: prefixA || ".",
        locator: `matchedFiles=${matched}`,
        contentDigest: `sha256:${sha256Hex([...accumulator.oids].sort().join("\n"))}`,
      }),
    );
    const mention =
      findMention(left, leftContent, right, root) ?? findMention(right, rightContent, left, root);
    if (mention) pushDeclaration(relation, makeDeclaration("prose", mention));
    if (mention === null) {
      findings.push({
        category: "duplicate-without-lineage",
        severity: "warn",
        status: "open",
        subject: relation.id,
        evidenceRefs: relation.observations.map((observation) => observation.id),
        detail: `${matched} identical files shared, but neither repository declares a lineage`,
      });
    }
    if (extrasA + extrasB > 0) {
      findings.push({
        category: "duplicate-partial",
        severity: "warn",
        status: "open",
        subject: relation.id,
        evidenceRefs: relation.observations.map((observation) => observation.id),
        detail: `${matched} identical files; ${extrasA} extra under ${left}:${prefixA || "."} and ${extrasB} extra under ${right}:${prefixB || "."} (copies have diverged)`,
      });
    }
  }

  // Claim-level findings over the assembled edges.
  for (const relation of relations.values()) {
    if (relation.type !== "consumes") continue;
    const hasObserved = relation.observations.length > 0;
    const hasMachine = relation.declarations.some((declaration) => declaration.form === "machine");
    const hasAnyDeclaration = relation.declarations.length > 0;
    if (hasObserved && !hasMachine) {
      findings.push({
        category: hasAnyDeclaration
          ? "inferred-without-machine-declaration"
          : "inferred-without-declared",
        severity: "warn",
        status: "open",
        subject: relation.id,
        evidenceRefs: [
          ...relation.observations.map((observation) => observation.id),
          ...relation.declarations.map((declaration) => declaration.id),
        ],
        detail: hasAnyDeclaration
          ? "dependency is observed and declared only in prose, not as a machine-readable edge"
          : "dependency is observed in code but has no declaration",
      });
    }
    if (!hasObserved && hasAnyDeclaration) {
      findings.push({
        category: "declared-without-measured",
        severity: "info",
        status: "classified",
        classification: "unresolved",
        subject: relation.id,
        evidenceRefs: relation.declarations.map((declaration) => declaration.id),
        detail: "no observation extractor covers this declaration in Spike 0",
      });
    }
  }

  findings.sort((left, right) => {
    const a = `${left.category}\u0000${left.subject}\u0000${left.detail}`;
    const b = `${right.category}\u0000${right.subject}\u0000${right.detail}`;
    return a < b ? -1 : a > b ? 1 : 0;
  });

  return {
    schema: INVENTORY_SCHEMA,
    generatedFrom: { controlPlaneSha: cpSha, generator: GENERATOR },
    nodes,
    relations: aggregateRelations([...relations.values()]),
    findings,
  };
}

function alignPrefix(pathsA: string[], pathsB: string[]): { prefixA: string; prefixB: string } {
  for (let i = 0; i < Math.min(pathsA.length, pathsB.length); i += 1) {
    const left = pathsA[i]!;
    const right = pathsB[i]!;
    if (left === right) return { prefixA: "", prefixB: "" };
    if (left.endsWith(right))
      return { prefixA: left.slice(0, left.length - right.length), prefixB: "" };
    if (right.endsWith(left))
      return { prefixA: "", prefixB: right.slice(0, right.length - left.length) };
  }
  return { prefixA: "", prefixB: "" };
}

function countUnder(entries: TreeEntry[], prefix: string): number {
  return prefix ? entries.filter((entry) => entry.path.startsWith(prefix)).length : entries.length;
}

function findMention(
  repoId: string,
  content: { sha: string; entries: TreeEntry[] },
  target: string,
  root: string,
): SourceRef | null {
  const dir = checkoutPath(repoId, root);
  if (!dir) return null;
  for (const entry of content.entries) {
    if (!/\.(md|txt)$/.test(entry.path)) continue;
    try {
      const text = gitBuffer(dir, ["cat-file", "blob", entry.blob]).toString("utf8");
      if (text.includes(target)) {
        return { repo: repoId, sha: content.sha, path: entry.path, locator: `mentions ${target}` };
      }
    } catch {
      // unreadable blob: not evidence
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Environment diagnostics: working tree only, never committed.
// ---------------------------------------------------------------------------

export interface EnvironmentReport {
  schema: string;
  generatedAt: string;
  checkouts: Array<{
    node: string;
    path: string;
    head: string | null;
    declaredPin: string | null;
    pinStatus: "match" | "stale" | "mismatch" | "unavailable";
    dirty: boolean | null;
  }>;
  nestedCheckouts: Array<{ path: string; head: string | null; canonical: false }>;
  findings: Finding[];
}

function relativeToRoot(absolute: string): string {
  const rel = absolute.startsWith(`${ROOT}/`) ? absolute.slice(ROOT.length + 1) : absolute;
  return rel;
}

function revParse(dir: string, ref: string): string | null {
  try {
    return gitText(dir, ["rev-parse", ref]).trim();
  } catch {
    return null;
  }
}

function isAncestor(dir: string, ancestor: string, descendant: string): boolean {
  try {
    execFileSync("git", ["-C", dir, "merge-base", "--is-ancestor", ancestor, descendant], {
      stdio: ["ignore", "ignore", "ignore"],
    });
    return true;
  } catch {
    return false;
  }
}

function findNestedCheckouts(dir: string): Array<{ path: string; head: string | null }> {
  const nested: Array<{ path: string; head: string | null }> = [];
  const queue: Array<{ path: string; depth: number }> = [
    { path: resolve(dir, ".agents"), depth: 0 },
  ];
  while (queue.length > 0 && nested.length < 100) {
    const current = queue.shift()!;
    if (!existsSync(current.path) || current.depth > 6) continue;
    let entries: string[];
    try {
      entries = readdirSync(current.path);
    } catch {
      continue;
    }
    if (entries.includes(".git") && current.depth > 0) {
      nested.push({ path: relativeToRoot(current.path), head: revParse(current.path, "HEAD") });
      continue;
    }
    for (const entry of entries) {
      if (entry === "node_modules" || entry === ".git") continue;
      queue.push({ path: resolve(current.path, entry), depth: current.depth + 1 });
    }
  }
  return nested;
}

export function buildEnvironmentReport(): EnvironmentReport {
  const spec = loadSpec(gitText(ROOT, ["rev-parse", "HEAD"]).trim(), ROOT);
  const repoIds = Object.keys(spec.repositories).sort();
  const checkouts: EnvironmentReport["checkouts"] = [];
  const findings: Finding[] = [];
  const declaredDirs = new Set<string>();

  for (const repoId of ["control-plane", ...repoIds]) {
    const declaredPin =
      repoId === "control-plane" ? null : (spec.repositories[repoId]?.pinnedSha ?? null);
    const dir = repoId === "control-plane" ? ROOT : checkoutPath(repoId);
    if (dir) declaredDirs.add(resolve(dir));
    const head = dir ? revParse(dir, "HEAD") : null;
    let pinStatus: "match" | "stale" | "mismatch" | "unavailable" = "unavailable";
    if (repoId === "control-plane" && head) pinStatus = "match";
    else if (head && declaredPin) {
      if (head === declaredPin) pinStatus = "match";
      else if (isAncestor(dir!, declaredPin, head)) pinStatus = "stale";
      else if (isAncestor(dir!, head, declaredPin)) pinStatus = "stale";
      else pinStatus = "mismatch";
    }
    let dirty: boolean | null = null;
    if (dir) {
      try {
        dirty = gitText(dir, ["status", "--porcelain", "--untracked-files=no"]).trim().length > 0;
      } catch {
        dirty = null;
      }
    }
    checkouts.push({
      node: repoId,
      path: dir ? relativeToRoot(dir) : "(missing)",
      head,
      declaredPin,
      pinStatus,
      dirty,
    });
    if (pinStatus === "stale" || pinStatus === "mismatch") {
      findings.push({
        category: pinStatus === "stale" ? "stale-pin" : "pin-mismatch",
        severity: "warn",
        status: "classified",
        classification: pinStatus === "stale" ? "stale" : "mismatch",
        subject: repoId,
        evidenceRefs: [],
        detail: `declared pin ${declaredPin ?? "(none)"} vs checkout HEAD ${head ?? "(none)"}`,
      });
    }
    if (pinStatus === "unavailable" && declaredPin) {
      findings.push({
        category: "unavailable-checkout",
        severity: "info",
        status: "classified",
        classification: "unavailable",
        subject: repoId,
        evidenceRefs: [],
        detail: "no checkout found for a declared pin",
      });
    }
  }

  const nestedCheckouts: EnvironmentReport["nestedCheckouts"] = [];
  for (const dir of declaredDirs) {
    for (const nested of findNestedCheckouts(dir)) {
      nestedCheckouts.push({ ...nested, canonical: false });
      findings.push({
        category: "nested-checkout",
        severity: "info",
        status: "classified",
        classification: "unresolved",
        subject: `path:${nested.path}`,
        evidenceRefs: [],
        detail: "git checkout nested under .agents; excluded from the canonical graph",
      });
    }
  }

  const siblingCandidates = new Set<string>();
  for (const parent of [ROOT, resolve(ROOT, "..")]) {
    if (!existsSync(parent)) continue;
    for (const entry of readdirSync(parent)) {
      const dir = resolve(parent, entry);
      if (existsSync(resolve(dir, ".git"))) siblingCandidates.add(resolve(dir));
    }
  }
  for (const dir of [...siblingCandidates].sort()) {
    if (declaredDirs.has(dir)) continue;
    let remote: string | null = null;
    try {
      remote = gitText(dir, ["remote", "get-url", "origin"]).trim();
    } catch {
      remote = null;
    }
    const insideWorkspace = dir.startsWith(`${ROOT}/`);
    if (!insideWorkspace && !(remote ?? "").includes("agent-federation")) continue;
    findings.push({
      category: "checkout-not-in-topology",
      severity: "info",
      status: "open",
      subject: `path:${relativeToRoot(dir)}`,
      evidenceRefs: [],
      detail: `checkout not declared in compat-spec (remote=${remote ?? "unknown"}, membership=${remote?.includes("agent-federation") ? "member-candidate" : "external"})`,
    });
  }

  return {
    schema: ENVIRONMENT_SCHEMA,
    generatedAt: new Date().toISOString(),
    checkouts,
    nestedCheckouts,
    findings: findings.sort((left, right) =>
      `${left.category}\u0000${left.subject}` < `${right.category}\u0000${right.subject}` ? -1 : 1,
    ),
  };
}

// ---------------------------------------------------------------------------
// Validation and CLI
// ---------------------------------------------------------------------------

function loadSchema(): unknown {
  return JSON.parse(readFileSync(SCHEMA_PATH, "utf8")) as unknown;
}

export function validateInventory(inventory: Inventory, schema?: unknown): string[] {
  const errors: string[] = [];
  if (schema) errors.push(...validateJsonSchema(schema, inventory));

  const nodeIds = new Set(inventory.nodes.map((node) => node.id));
  const relationIds = new Set<string>();
  const evidenceIds = new Set<string>();

  for (const relation of inventory.relations) {
    if (relationIds.has(relation.id)) errors.push(`duplicate relation id: ${relation.id}`);
    relationIds.add(relation.id);
    const expected = normalizeRelationId(
      relation.from,
      relation.type,
      relation.to,
      relation.qualifiers,
    );
    if (relation.id !== expected) {
      errors.push(
        `relation id does not match its semantics: ${relation.id} (expected ${expected})`,
      );
    }
    if (!nodeIds.has(relation.from))
      errors.push(`relation ${relation.id} has unknown source ${relation.from}`);
    if (!nodeIds.has(relation.to))
      errors.push(`relation ${relation.id} has unknown target ${relation.to}`);
    if (SYMMETRIC_TYPES.has(relation.type) && relation.from > relation.to) {
      errors.push(`symmetric relation is not normalized: ${relation.id}`);
    }
    if (relation.recognitions.length === 0)
      errors.push(`relation ${relation.id} has no recognition`);

    const localIds = new Set<string>();
    const register = (id: string): void => {
      if (localIds.has(id)) errors.push(`duplicate evidence id in ${relation.id}: ${id}`);
      localIds.add(id);
      evidenceIds.add(id);
    };
    for (const observation of relation.observations) {
      const expectedId = evidenceId("obs", {
        kind: observation.kind,
        method: observation.method,
        ref: observation.ref,
      });
      if (observation.id !== expectedId) errors.push(`observation id mismatch: ${observation.id}`);
      register(observation.id);
    }
    for (const declaration of relation.declarations) {
      const expectedId = evidenceId("decl", { form: declaration.form, ref: declaration.ref });
      if (declaration.id !== expectedId) errors.push(`declaration id mismatch: ${declaration.id}`);
      register(declaration.id);
    }
    for (const recognition of relation.recognitions) {
      const body = {
        relation: relation.id,
        status: recognition.status,
        domain: recognition.domain,
        subject: recognition.subject,
        decisionRef: recognition.decisionRef,
        validity: recognition.validity,
        basis: recognition.basis,
      };
      const expectedId = evidenceId("rec", body);
      if (recognition.id !== expectedId) errors.push(`recognition id mismatch: ${recognition.id}`);
      register(recognition.id);
    }

    if (
      relation.type === "derived-from" &&
      relation.observations.length > 0 &&
      relation.declarations.length === 0 &&
      relation.observations.every((observation) => observation.method === "hash-equality")
    ) {
      errors.push(`derived-from backed only by hash equality is forbidden: ${relation.id}`);
    }
  }

  const duplicatePairs = new Set(
    inventory.relations
      .filter((relation) => relation.type === "duplicates")
      .map((relation) => `${relation.from}|${relation.to}`),
  );
  for (const relation of inventory.relations) {
    if (relation.type === "derived-from" && duplicatePairs.has(`${relation.from}|${relation.to}`)) {
      errors.push(`derived-from and duplicates coexist without review: ${relation.id}`);
    }
  }

  for (const finding of inventory.findings) {
    if (finding.subject.startsWith("rel:")) {
      if (!relationIds.has(finding.subject)) {
        errors.push(`finding references unknown relation: ${finding.subject}`);
      }
    } else if (
      !finding.subject.startsWith("env:") &&
      !finding.subject.startsWith("consumes:") &&
      !finding.subject.startsWith("enginePins:") &&
      !finding.subject.startsWith("path:") &&
      !nodeIds.has(finding.subject)
    ) {
      errors.push(`finding references unknown subject: ${finding.subject}`);
    }
    for (const reference of finding.evidenceRefs) {
      if (!evidenceIds.has(reference)) {
        errors.push(`finding references unknown evidence: ${reference}`);
      }
    }
  }

  return errors;
}

function serialize(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/**
 * Normalize self-references before a byte comparison: the control-plane SHA
 * changes on every commit, and evidence ids hash the refs that contain it.
 * Refs are replaced first, then ids are recomputed and findings' references
 * rewritten, so the comparison stays stable across control-plane commits.
 */
export function normalizeForComparison(inventory: Inventory): Inventory {
  const clone = structuredClone(inventory);
  const placeholder = "0".repeat(64);
  clone.generatedFrom.controlPlaneSha = placeholder;
  const idMap = new Map<string, string>();
  for (const relation of clone.relations) {
    for (const observation of relation.observations) {
      if (observation.ref.repo === "control-plane") observation.ref.sha = placeholder;
      const previous = observation.id;
      observation.id = evidenceId("obs", {
        kind: observation.kind,
        method: observation.method,
        ref: observation.ref,
      });
      idMap.set(previous, observation.id);
    }
    for (const declaration of relation.declarations) {
      if (declaration.ref.repo === "control-plane") declaration.ref.sha = placeholder;
      const previous = declaration.id;
      declaration.id = evidenceId("decl", { form: declaration.form, ref: declaration.ref });
      idMap.set(previous, declaration.id);
    }
    for (const recognition of relation.recognitions) {
      const previous = recognition.id;
      recognition.id = evidenceId("rec", {
        relation: relation.id,
        status: recognition.status,
        domain: recognition.domain,
        subject: recognition.subject,
        decisionRef: recognition.decisionRef,
        validity: recognition.validity,
        basis: recognition.basis,
      });
      idMap.set(previous, recognition.id);
    }
    relation.observations.sort((left, right) => (left.id < right.id ? -1 : 1));
    relation.declarations.sort((left, right) => (left.id < right.id ? -1 : 1));
    relation.recognitions.sort((left, right) => (left.id < right.id ? -1 : 1));
  }
  for (const finding of clone.findings) {
    finding.evidenceRefs = [
      ...new Set(finding.evidenceRefs.map((id) => idMap.get(id) ?? id)),
    ].sort();
  }
  return clone;
}

function runCheck(full: boolean): number {
  if (!existsSync(INVENTORY_PATH)) {
    console.error(`ontology-inventory: missing ${INVENTORY_PATH}`);
    return 1;
  }
  const committed = JSON.parse(readFileSync(INVENTORY_PATH, "utf8")) as Inventory;
  const errors = validateInventory(committed, loadSchema());
  if (errors.length > 0) {
    for (const error of errors) console.error(`ontology-inventory: ${error}`);
    return 1;
  }
  if (full) {
    const generated = buildInventory();
    const left = normalizeForComparison(committed);
    const right = normalizeForComparison(generated);
    if (serialize(left) !== serialize(right)) {
      const leftLines = serialize(left).split("\n");
      const rightLines = serialize(right).split("\n");
      for (let index = 0; index < Math.max(leftLines.length, rightLines.length); index += 1) {
        if (leftLines[index] !== rightLines[index]) {
          console.error(
            `ontology-inventory: drift at line ${index + 1}\n  committed: ${leftLines[index] ?? "(missing)"}\n  generated: ${rightLines[index] ?? "(missing)"}`,
          );
          break;
        }
      }
      return 1;
    }
    console.log("ontology-inventory: full check OK (committed artifact matches regeneration)");
    return 0;
  }
  console.log(
    `ontology-inventory: OK (${committed.nodes.length} nodes, ${committed.relations.length} relations, ${committed.findings.length} findings)`,
  );
  return 0;
}

function main(): number {
  const args = process.argv.slice(2);
  if (args.includes("--environment")) {
    process.stdout.write(serialize(buildEnvironmentReport()));
    return 0;
  }
  if (args.includes("--check")) {
    return runCheck(args.includes("--full"));
  }
  const inventory = buildInventory();
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(INVENTORY_PATH, serialize(inventory));
  console.log(
    `ontology-inventory: wrote ${relativeToRoot(INVENTORY_PATH)} (${inventory.nodes.length} nodes, ${inventory.relations.length} relations, ${inventory.findings.length} findings)`,
  );
  return 0;
}

if (import.meta.main) process.exit(main());
