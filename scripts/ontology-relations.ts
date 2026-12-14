#!/usr/bin/env bun
/**
 * Spike A: typed relations and evidence semantics on top of the Spike 0 inventory.
 *
 * A relation is one semantic edge. Observations, declarations and recognitions
 * are separate records about it: discovering an edge never declares it, and
 * declaring it never recognizes it. Scope and temporal validity are properties
 * of records, not of relation identity, so two records may disagree about the
 * same relation without creating two relations.
 *
 * Fixtures are unsealed drafts: relation and evidence ids are derived, never
 * hand-written, so identity can be tested independently of evidence order.
 *
 * Usage:
 *   bun scripts/ontology-relations.ts                 # seal + validate all fixtures
 *   bun scripts/ontology-relations.ts --report        # print computed findings
 *   bun scripts/ontology-relations.ts --from-spike0   # import the canonical inventory
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { evidenceId } from "./ontology-inventory.js";

const ROOT = resolve(import.meta.dir, "..");
const REGISTRY_PATH = resolve(ROOT, "docs/ontology/spike-a/relation-types.json");
const FIXTURES_DIR = resolve(ROOT, "docs/ontology/spike-a/fixtures");
const INVENTORY_PATH = resolve(ROOT, "docs/ontology/inventory.json");

const GRAPH_SCHEMA = "agent-federation/relation-graph/0.1";
const TEMPORAL_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const RELATION_TYPE_PATTERN = /^[a-z][a-z0-9-]*$/;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type EvidenceKind = "observation" | "declaration" | "recognition";
export type RecognitionStatus = "unreviewed" | "accepted" | "rejected" | "disputed";

export interface Producer {
  kind: "repository" | "domain" | "tool" | "agent";
  id: string;
}

export interface Provenance {
  repo: string;
  sha: string;
  path?: string;
  locator?: string;
}

export interface Scope {
  kind: "repository" | "contract" | "domain" | "path";
  id: string;
}

export interface Temporal {
  from: string | null;
  to: string | null;
}

interface EvidenceBase {
  id: string;
  producer: Producer | null;
  provenance: Provenance | null;
  recordedAt: string | null;
  scope: Scope | null;
  validity: Temporal;
}

export interface Observation extends EvidenceBase {
  kind: "observation";
  method: string;
}

export interface Declaration extends EvidenceBase {
  kind: "declaration";
  form: "machine" | "prose";
  asserts: string | null;
}

export interface Recognition extends EvidenceBase {
  kind: "recognition";
  status: RecognitionStatus;
  recognizes: string;
  subject: string | null;
  decisionRef: string | null;
  basis: string | null;
}

export type Evidence = Observation | Declaration | Recognition;

export interface Relation {
  id: string;
  type: string;
  subject: string;
  object: string;
  qualifiers: Record<string, string>;
  evidence: Evidence[];
}

export interface Finding {
  category: string;
  severity: "info" | "warn" | "error";
  status: "open";
  classification?: string | null;
  subject: string;
  evidenceRefs: string[];
  detail: string;
}

export interface Graph {
  schema: string;
  relations: Relation[];
  findings: Finding[];
}

export interface RelationTypeRegistry {
  schema: string;
  types: Record<string, { directed: boolean; description?: string }>;
}

export interface EvidenceDraft {
  kind: EvidenceKind;
  method?: string;
  subject?: string | null;
  form?: "machine" | "prose";
  asserts?: string | null;
  status?: RecognitionStatus;
  recognizes?: string;
  producer?: Producer | null;
  provenance?: Provenance | null;
  recordedAt?: string | null;
  scope?: Scope | null;
  validity?: Temporal;
  decisionRef?: string | null;
  basis?: string | null;
}

export interface RelationDraft {
  type: string;
  subject: string;
  object: string;
  qualifiers?: Record<string, string>;
  evidence: EvidenceDraft[];
}

export interface GraphDraft {
  relations: RelationDraft[];
  findings?: Finding[];
}

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

/**
 * Relation identity is semantic: type, endpoints and semantic qualifiers.
 * Extraction method, evidence set, scope and validity are never part of it.
 * Symmetry comes from the registry, so the two repositories cannot disagree
 * about whether `duplicates` normalizes endpoints.
 */
export function normalizeRelationId(
  subject: string,
  type: string,
  object: string,
  qualifiers: Record<string, string> = {},
  registry?: RelationTypeRegistry,
): string {
  const symmetric = registry?.types[type]?.directed === false;
  const [left, right] = symmetric && subject > object ? [object, subject] : [subject, object];
  // Components are percent-encoded, so ":", ",", "=" and "@" inside a value
  // can never be confused with a delimiter.
  const encode = (value: string): string => encodeURIComponent(value);
  const qualifierText = Object.entries(qualifiers)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${encode(key)}=${encode(value)}`)
    .join(",");
  return `rel:${encode(left)}:${encode(type)}:${encode(right)}${qualifierText ? `@${qualifierText}` : ""}`;
}

const EVIDENCE_PREFIX: Record<EvidenceKind, "obs" | "decl" | "rec"> = {
  observation: "obs",
  declaration: "decl",
  recognition: "rec",
};

function evidenceBody(record: Evidence): unknown {
  switch (record.kind) {
    case "observation":
      return {
        kind: record.kind,
        method: record.method,
        producer: record.producer,
        provenance: record.provenance,
        recordedAt: record.recordedAt,
        scope: record.scope,
        validity: record.validity,
      };
    case "declaration":
      return {
        kind: record.kind,
        form: record.form,
        asserts: record.asserts,
        producer: record.producer,
        provenance: record.provenance,
        recordedAt: record.recordedAt,
        scope: record.scope,
        validity: record.validity,
      };
    case "recognition":
      return {
        kind: record.kind,
        status: record.status,
        recognizes: record.recognizes,
        subject: record.subject,
        producer: record.producer,
        provenance: record.provenance,
        recordedAt: record.recordedAt,
        scope: record.scope,
        validity: record.validity,
        decisionRef: record.decisionRef,
        basis: record.basis,
      };
  }
}

/**
 * Evidence records are scoped to the relation that carries them: the owning
 * relation is part of the identity tuple, so identical evidence under two
 * relations cannot collide.
 */
function evidenceIdOf(record: Evidence, relationId: string): string {
  return evidenceId(EVIDENCE_PREFIX[record.kind], {
    relation: relationId,
    ...(evidenceBody(record) as Record<string, unknown>),
  });
}

// ---------------------------------------------------------------------------
// Sealing drafts into a graph
// ---------------------------------------------------------------------------

export function sealGraph(
  draft: GraphDraft,
  registry: RelationTypeRegistry,
): { graph: Graph; errors: string[] } {
  const errors: string[] = [];
  const byId = new Map<string, Relation>();
  for (const [index, relationDraft] of draft.relations.entries()) {
    const qualifiers = Object.fromEntries(
      Object.entries(relationDraft.qualifiers ?? {}).sort(([a], [b]) =>
        a < b ? -1 : a > b ? 1 : 0,
      ),
    );
    const symmetric = registry.types[relationDraft.type]?.directed === false;
    const [subject, object] =
      symmetric && relationDraft.subject > relationDraft.object
        ? [relationDraft.object, relationDraft.subject]
        : [relationDraft.subject, relationDraft.object];
    const id = normalizeRelationId(subject, relationDraft.type, object, qualifiers, registry);
    const relation = byId.get(id) ?? {
      id,
      type: relationDraft.type,
      subject,
      object,
      qualifiers,
      evidence: [],
    };
    for (const [evidenceIndex, item] of relationDraft.evidence.entries()) {
      const sealed = sealEvidence(
        item,
        id,
        errors,
        `relations[${index}].evidence[${evidenceIndex}]`,
      );
      if (sealed) relation.evidence.push(sealed);
    }
    byId.set(id, relation);
  }
  const relations = [...byId.values()]
    .map((relation) => ({
      ...relation,
      evidence: [...relation.evidence].sort((left, right) => (left.id < right.id ? -1 : 1)),
    }))
    .sort((left, right) => (left.id < right.id ? -1 : 1));
  return {
    graph: { schema: GRAPH_SCHEMA, relations, findings: draft.findings ?? [] },
    errors,
  };
}

function sealEvidence(
  draft: EvidenceDraft,
  relationId: string,
  errors: string[],
  path: string,
): Evidence | null {
  const base = {
    producer: draft.producer ?? null,
    provenance: draft.provenance ?? null,
    recordedAt: draft.recordedAt ?? null,
    scope: draft.scope ?? null,
    validity: draft.validity ?? { from: null, to: null },
  };
  switch (draft.kind) {
    case "observation": {
      if (!draft.method) {
        errors.push(`${path}: observation requires a method`);
        return null;
      }
      const record = { ...base, kind: "observation" as const, method: draft.method };
      return { id: evidenceIdOf({ ...record, id: "" }, relationId), ...record };
    }
    case "declaration": {
      if (!draft.form) {
        errors.push(`${path}: declaration requires a form`);
        return null;
      }
      const record = {
        ...base,
        kind: "declaration" as const,
        form: draft.form,
        asserts: draft.asserts ?? null,
      };
      return { id: evidenceIdOf({ ...record, id: "" }, relationId), ...record };
    }
    case "recognition": {
      if (!draft.status) {
        errors.push(`${path}: recognition requires a status`);
        return null;
      }
      if (draft.status !== "unreviewed" && !draft.producer) {
        errors.push(`${path}: a decided recognition requires an attributable producer`);
        return null;
      }
      if (draft.status !== "unreviewed" && !draft.decisionRef) {
        errors.push(`${path}: a decided recognition requires a decisionRef`);
        return null;
      }
      const record = {
        ...base,
        kind: "recognition" as const,
        status: draft.status,
        recognizes: draft.recognizes ?? relationId,
        subject: draft.subject ?? null,
        decisionRef: draft.decisionRef ?? null,
        basis: draft.basis ?? null,
      };
      return { id: evidenceIdOf({ ...record, id: "" }, relationId), ...record };
    }
    default:
      errors.push(`${path}: unknown evidence kind`);
      return null;
  }
}

// ---------------------------------------------------------------------------
// Validation and analysis
// ---------------------------------------------------------------------------

function isTemporal(value: Temporal): boolean {
  if (value === null || typeof value !== "object") return false;
  for (const bound of [value.from, value.to]) {
    if (bound !== null && (typeof bound !== "string" || !TEMPORAL_PATTERN.test(bound)))
      return false;
  }
  return true;
}

export function validateGraph(graph: Graph, registry: RelationTypeRegistry): string[] {
  const errors: string[] = [];
  if (graph.schema !== GRAPH_SCHEMA) errors.push(`schema must be ${GRAPH_SCHEMA}`);
  const relationIds = new Set<string>();
  for (const relation of graph.relations) {
    if (relationIds.has(relation.id)) errors.push(`duplicate relation id: ${relation.id}`);
    relationIds.add(relation.id);
    const expected = normalizeRelationId(
      relation.subject,
      relation.type,
      relation.object,
      relation.qualifiers,
      registry,
    );
    if (relation.id !== expected) {
      errors.push(
        `relation id does not match its semantics: ${relation.id} (expected ${expected})`,
      );
    }
    if (!RELATION_TYPE_PATTERN.test(relation.type)) {
      errors.push(`invalid relation type: ${relation.type}`);
    }
    if (!relation.subject || !relation.object)
      errors.push(`relation ${relation.id} has empty endpoints`);
    if (relation.subject === relation.object) {
      errors.push(`relation ${relation.id} connects a node to itself`);
    }
  }

  const evidenceIds = new Set<string>();
  for (const relation of graph.relations) {
    for (const evidence of relation.evidence) {
      if (evidenceIds.has(evidence.id)) errors.push(`duplicate evidence id: ${evidence.id}`);
      evidenceIds.add(evidence.id);
      if (evidence.id !== evidenceIdOf(evidence, relation.id)) {
        errors.push(`evidence id does not match its content: ${evidence.id}`);
      }
      if (!isTemporal(evidence.validity)) {
        errors.push(`evidence ${evidence.id} has an invalid validity interval`);
      } else if (
        evidence.validity.from &&
        evidence.validity.to &&
        evidence.validity.from > evidence.validity.to
      ) {
        errors.push(`evidence ${evidence.id} is valid after it ends`);
      }
      if (evidence.recordedAt !== null && !TEMPORAL_PATTERN.test(evidence.recordedAt)) {
        errors.push(`evidence ${evidence.id} has a non-UTC recordedAt`);
      }
      if (evidence.provenance && !/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(evidence.provenance.sha)) {
        errors.push(`evidence ${evidence.id} has an invalid provenance SHA`);
      }
      if (evidence.kind === "observation" && !evidence.method) {
        errors.push(`observation ${evidence.id} has no method`);
      }
      if (evidence.kind === "declaration" && !["machine", "prose"].includes(evidence.form)) {
        errors.push(`declaration ${evidence.id} has an invalid form`);
      }
      if (evidence.kind === "recognition" && evidence.status !== "unreviewed") {
        if (!evidence.producer)
          errors.push(`recognition ${evidence.id} is decided but unattributed`);
        if (!evidence.decisionRef) {
          errors.push(`recognition ${evidence.id} is decided but has no decisionRef`);
        }
      }
    }
  }

  // Recognitions may point at a relation or at another evidence record.
  for (const relation of graph.relations) {
    for (const evidence of relation.evidence) {
      if (evidence.kind !== "recognition") continue;
      if (!relationIds.has(evidence.recognizes) && !evidenceIds.has(evidence.recognizes)) {
        errors.push(`recognition ${evidence.id} references unknown subject ${evidence.recognizes}`);
      }
    }
  }

  for (const finding of graph.findings) {
    if (!["info", "warn", "error"].includes(finding.severity)) {
      errors.push(`finding ${finding.category} has an invalid severity`);
    }
    if (!relationIds.has(finding.subject) && !evidenceIds.has(finding.subject)) {
      errors.push(`finding ${finding.category} references unknown subject ${finding.subject}`);
    }
    for (const reference of finding.evidenceRefs) {
      if (!evidenceIds.has(reference)) {
        errors.push(`finding ${finding.category} references unknown evidence ${reference}`);
      }
    }
  }
  return errors;
}

/** Unspecified scope is not a different scope. */
function comparableScope(left: Scope | null, right: Scope | null): boolean {
  if (!left || !right) return true;
  return left.kind === right.kind && left.id === right.id;
}

function later(left: string, right: string): string {
  if (left > right) return left;
  return right;
}

function earlier(left: string, right: string): string {
  if (left < right) return left;
  return right;
}

/**
 * Validity intervals are half-open, [from, to): `from` is included, `to` is
 * excluded, so intervals that only touch at a boundary do not overlap.
 * Unknown bounds are not proof of non-overlap, so they do not exclude a conflict.
 */
function overlappingValidity(left: Temporal, right: Temporal): boolean {
  // ISO-8601 UTC strings compare lexicographically; Math.max would coerce to NaN.
  const start = later(left.from ?? "", right.from ?? "");
  const end = earlier(left.to ?? "~", right.to ?? "~");
  return start < end;
}

/** Findings are a computed view. They are never promoted into the graph. */
export function analyzeGraph(graph: Graph, registry: RelationTypeRegistry): Finding[] {
  const findings: Finding[] = [];
  for (const relation of graph.relations) {
    const observations = relation.evidence.filter((item) => item.kind === "observation");
    const declarations = relation.evidence.filter((item) => item.kind === "declaration");
    const recognitions = relation.evidence.filter((item) => item.kind === "recognition");
    if (!registry.types[relation.type]) {
      findings.push({
        category: "unregistered-relation-type",
        severity: "info",
        status: "open",
        subject: relation.id,
        evidenceRefs: [],
        detail: `relation type ${relation.type} is not in the registry`,
      });
    }
    if (observations.length > 0 && declarations.length === 0) {
      findings.push({
        category: "observed-without-declaration",
        severity: "info",
        status: "open",
        subject: relation.id,
        evidenceRefs: observations.map((item) => item.id),
        detail: "observed in sources, but nobody declared the relation",
      });
    }
    if (declarations.length > 0 && observations.length === 0) {
      findings.push({
        category: "declared-without-observation",
        severity: "info",
        status: "open",
        subject: relation.id,
        evidenceRefs: declarations.map((item) => item.id),
        detail: "declared, but no observation covers it",
      });
    }
    const declarationConflicts: string[] = [];
    for (let left = 0; left < declarations.length; left += 1) {
      for (let right = left + 1; right < declarations.length; right += 1) {
        const a = declarations[left]!;
        const b = declarations[right]!;
        if (a.asserts === null || b.asserts === null || a.asserts === b.asserts) continue;
        if (!comparableScope(a.scope, b.scope) || !overlappingValidity(a.validity, b.validity))
          continue;
        declarationConflicts.push(`${a.asserts} (${a.id}) vs ${b.asserts} (${b.id})`);
      }
    }
    if (declarationConflicts.length > 0) {
      findings.push({
        category: "conflicting-declarations",
        severity: "warn",
        status: "open",
        subject: relation.id,
        evidenceRefs: declarations.map((item) => item.id).sort(),
        detail: `${declarationConflicts.join("; ")}; no winner is selected`,
      });
    }

    const recognitionConflicts: string[] = [];
    for (let left = 0; left < recognitions.length; left += 1) {
      for (let right = left + 1; right < recognitions.length; right += 1) {
        const a = recognitions[left]!;
        const b = recognitions[right]!;
        if (!a.producer || !b.producer) continue;
        if (a.producer.kind === b.producer.kind && a.producer.id === b.producer.id) continue;
        const opposed =
          (a.status === "accepted" && (b.status === "rejected" || b.status === "disputed")) ||
          (b.status === "accepted" && (a.status === "rejected" || a.status === "disputed"));
        if (!opposed) continue;
        if (!comparableScope(a.scope, b.scope) || !overlappingValidity(a.validity, b.validity))
          continue;
        recognitionConflicts.push(
          `${a.producer.id} (${a.status}) vs ${b.producer.id} (${b.status})`,
        );
      }
    }
    if (recognitionConflicts.length > 0) {
      findings.push({
        category: "conflicting-recognitions",
        severity: "warn",
        status: "open",
        subject: relation.id,
        evidenceRefs: recognitions.map((item) => item.id).sort(),
        detail: `${recognitionConflicts.join("; ")}; each domain keeps its own decision`,
      });
    }
  }
  return findings.sort((left, right) =>
    `${left.category}\u0000${left.subject}` < `${right.category}\u0000${right.subject}` ? -1 : 1,
  );
}

// ---------------------------------------------------------------------------
// Spike 0 import: consume the inventory, never extend its responsibilities
// ---------------------------------------------------------------------------

interface Spike0Evidence {
  id: string;
  ref?: { repo: string; sha: string; path?: string; locator?: string };
  method?: string;
  form?: "machine" | "prose";
  status?: RecognitionStatus;
  domain?: string | null;
  subject?: string | null;
  decisionRef?: string | null;
  validity?: Temporal;
  basis?: string | null;
}

interface Spike0Inventory {
  relations: Array<{
    id: string;
    type: string;
    from: string;
    to: string;
    qualifiers: Record<string, string>;
    observations: Spike0Evidence[];
    declarations: Spike0Evidence[];
    recognitions: Spike0Evidence[];
  }>;
  findings: Finding[];
}

function provenanceOf(record: Spike0Evidence): Provenance | null {
  if (!record.ref) return null;
  return {
    repo: record.ref.repo,
    sha: record.ref.sha,
    ...(record.ref.path ? { path: record.ref.path } : {}),
    ...(record.ref.locator ? { locator: record.ref.locator } : {}),
  };
}

export function fromSpike0(inventory: Spike0Inventory, registry: RelationTypeRegistry): Graph {
  const evidenceIdMap = new Map<string, string>();
  const relationIdMap = new Map<string, string>();
  const relations: Relation[] = inventory.relations.map((relation) => {
    const id = normalizeRelationId(
      relation.from,
      relation.type,
      relation.to,
      relation.qualifiers,
      registry,
    );
    relationIdMap.set(relation.id, id);
    const evidence: Evidence[] = [];
    for (const observation of relation.observations) {
      const record: Observation = {
        id: "",
        kind: "observation",
        method: observation.method ?? "unknown",
        producer: observation.ref ? { kind: "repository", id: observation.ref.repo } : null,
        provenance: provenanceOf(observation),
        recordedAt: null,
        scope: null,
        validity: { from: null, to: null },
      };
      const sealed = { ...record, id: evidenceIdOf(record, id) };
      evidenceIdMap.set(observation.id, sealed.id);
      evidence.push(sealed);
    }
    for (const declaration of relation.declarations) {
      const record: Declaration = {
        id: "",
        kind: "declaration",
        form: declaration.form ?? "prose",
        asserts: null,
        producer: declaration.ref ? { kind: "repository", id: declaration.ref.repo } : null,
        provenance: provenanceOf(declaration),
        recordedAt: null,
        scope: null,
        validity: { from: null, to: null },
      };
      const sealed = { ...record, id: evidenceIdOf(record, id) };
      evidenceIdMap.set(declaration.id, sealed.id);
      evidence.push(sealed);
    }
    for (const recognition of relation.recognitions) {
      const record: Recognition = {
        id: "",
        kind: "recognition",
        status: recognition.status ?? "unreviewed",
        recognizes: id,
        subject: recognition.subject ?? null,
        producer: recognition.domain ? { kind: "domain", id: recognition.domain } : null,
        provenance: provenanceOf(recognition),
        recordedAt: null,
        scope: null,
        validity: recognition.validity ?? { from: null, to: null },
        decisionRef: recognition.decisionRef ?? null,
        basis: recognition.basis ?? null,
      };
      const sealed = { ...record, id: evidenceIdOf(record, id) };
      evidenceIdMap.set(recognition.id, sealed.id);
      evidence.push(sealed);
    }
    return {
      id,
      type: relation.type,
      subject: relation.from,
      object: relation.to,
      qualifiers: relation.qualifiers,
      evidence: evidence.sort((left, right) => (left.id < right.id ? -1 : 1)),
    };
  });
  relations.sort((left, right) => (left.id < right.id ? -1 : 1));
  const findings = inventory.findings.map((finding) => {
    const subject = relationIdMap.get(finding.subject) ?? finding.subject;
    return {
      ...finding,
      subject,
      evidenceRefs: [
        ...new Set(finding.evidenceRefs.map((id) => evidenceIdMap.get(id) ?? id)),
      ].sort(),
    };
  });
  return { schema: GRAPH_SCHEMA, relations, findings };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

export function loadRegistry(path = REGISTRY_PATH): RelationTypeRegistry {
  return JSON.parse(readFileSync(path, "utf8")) as RelationTypeRegistry;
}

function main(): number {
  const args = process.argv.slice(2);
  const registry = loadRegistry();
  let failures = 0;
  const lines: string[] = [];

  if (args.includes("--from-spike0")) {
    const inventory = JSON.parse(readFileSync(INVENTORY_PATH, "utf8")) as Spike0Inventory;
    const graph = fromSpike0(inventory, registry);
    const errors = validateGraph(graph, registry);
    const findings = analyzeGraph(graph, registry);
    lines.push(
      `spike0 import: ${graph.relations.length} relations, ${graph.relations.reduce((total, relation) => total + relation.evidence.length, 0)} evidence, ${findings.length} computed findings`,
    );
    for (const error of errors) lines.push(`  error: ${error}`);
    failures += errors.length;
    if (args.includes("--report")) lines.push(JSON.stringify(findings, null, 2));
    console.log(lines.join("\n"));
    return failures > 0 ? 1 : 0;
  }

  for (const file of readdirSync(FIXTURES_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort()) {
    const draft = JSON.parse(readFileSync(resolve(FIXTURES_DIR, file), "utf8")) as GraphDraft;
    const { graph, errors } = sealGraph(draft, registry);
    const allErrors = [...errors, ...validateGraph(graph, registry)];
    const findings = analyzeGraph(graph, registry);
    const evidence = graph.relations.reduce(
      (total, relation) => total + relation.evidence.length,
      0,
    );
    lines.push(
      `${file}: ${graph.relations.length} relation(s), ${evidence} evidence, ${findings.length} computed finding(s)`,
    );
    for (const error of allErrors) lines.push(`  error: ${error}`);
    failures += allErrors.length;
    if (args.includes("--report")) {
      lines.push(JSON.stringify({ graph, computedFindings: findings }, null, 2));
    }
  }
  console.log(lines.join("\n"));
  return failures > 0 ? 1 : 0;
}

if (import.meta.main) process.exit(main());
