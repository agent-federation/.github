import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeRelationId as normalizeSpike0 } from "../scripts/ontology-inventory.js";
import { validateJsonSchema } from "../scripts/validate-specs.js";
import {
  analyzeGraph,
  type EvidenceDraft,
  fromSpike0,
  type Graph,
  type GraphDraft,
  loadRegistry,
  normalizeRelationId,
  type RecognitionStatus,
  type Scope,
  sealGraph,
  type Temporal,
  validateGraph,
} from "../scripts/ontology-relations.js";

const ROOT = resolve(import.meta.dir, "..");
const registry = loadRegistry(resolve(ROOT, "docs/ontology/spike-a/relation-types.json"));
const spikeASchema = JSON.parse(
  readFileSync(resolve(ROOT, "docs/ontology/spike-a/relations.schema.json"), "utf8"),
) as unknown;
const FIXTURES = [
  "d1-multiple-evidence",
  "d2-observation-only",
  "d3-declaration-only",
  "d4-conflicting-declarations",
  "d5-independent-recognition",
  "d6-scope-and-validity",
  "d7-symmetric-order",
];

function draftOf(name: string): GraphDraft {
  return JSON.parse(
    readFileSync(resolve(ROOT, `docs/ontology/spike-a/fixtures/${name}.json`), "utf8"),
  ) as GraphDraft;
}

function seal(name: string, draft: GraphDraft = draftOf(name)): Graph {
  const { graph, errors } = sealGraph(draft, registry);
  expect(errors).toEqual([]);
  return graph;
}

test("every fixture seals and validates", () => {
  for (const name of FIXTURES) {
    expect(validateGraph(seal(name), registry)).toEqual([]);
  }
});

test("D1: multiple evidence records stay one relation", () => {
  const graph = seal("d1-multiple-evidence");
  expect(graph.relations).toHaveLength(1);
  const relation = graph.relations[0]!;
  expect(relation.evidence.filter((item) => item.kind === "observation")).toHaveLength(2);
  expect(relation.evidence.filter((item) => item.kind === "declaration")).toHaveLength(2);

  // Evidence order is irrelevant to identity...
  const reversed = draftOf("d1-multiple-evidence");
  for (const relationDraft of reversed.relations) relationDraft.evidence.reverse();
  expect(JSON.stringify(seal("d1-multiple-evidence", reversed))).toBe(JSON.stringify(graph));

  // ...and so is the evidence set.
  const trimmed = draftOf("d1-multiple-evidence");
  trimmed.relations[0]!.evidence.pop();
  const fewer = seal("d1-multiple-evidence", trimmed);
  expect(fewer.relations[0]!.id).toBe(relation.id);
});

test("D2: an observation never synthesizes a declaration", () => {
  const graph = seal("d2-observation-only");
  const evidence = graph.relations[0]!.evidence;
  expect(evidence.length).toBeGreaterThan(0);
  expect(evidence.every((item) => item.kind === "observation")).toBe(true);
});

test("D3: a declaration without observation is preserved as such", () => {
  const graph = seal("d3-declaration-only");
  const evidence = graph.relations[0]!.evidence;
  expect(evidence.length).toBeGreaterThan(0);
  expect(evidence.every((item) => item.kind === "declaration")).toBe(true);
  expect(
    analyzeGraph(graph, registry).some(
      (finding) => finding.category === "declared-without-observation",
    ),
  ).toBe(true);
});

test("D4: conflicting declarations coexist and yield a finding, not a winner", () => {
  const graph = seal("d4-conflicting-declarations");
  const declarations = graph.relations[0]!.evidence.filter((item) => item.kind === "declaration");
  expect(declarations).toHaveLength(2);
  const asserted = [
    ...new Set(declarations.map((item) => (item.kind === "declaration" ? item.asserts : null))),
  ];
  expect(asserted).toHaveLength(2);

  const conflict = analyzeGraph(graph, registry).find(
    (finding) => finding.category === "conflicting-declarations",
  );
  expect(conflict).toBeDefined();
  expect(conflict!.evidenceRefs).toEqual(
    expect.arrayContaining(declarations.map((item) => item.id)),
  );
  expect(JSON.stringify(graph)).not.toContain("winner");
});

test("D5: independent recognition is added, never substituted or promoted", () => {
  const graph = seal("d5-independent-recognition");
  const evidence = graph.relations[0]!.evidence;
  expect(evidence.some((item) => item.kind === "recognition" && item.status === "accepted")).toBe(
    true,
  );
  expect(evidence.some((item) => item.kind === "observation")).toBe(true);
  expect(evidence.some((item) => item.kind === "declaration")).toBe(true);
  expect(JSON.stringify(graph)).not.toMatch(/"(trusted|authorized)"/);
});

test("D6: scope and validity differences do not flatten into one assertion", () => {
  const graph = seal("d6-scope-and-validity");
  expect(graph.relations).toHaveLength(1);
  const declarations = graph.relations[0]!.evidence.filter((item) => item.kind === "declaration");
  expect(declarations).toHaveLength(2);
  expect(new Set(declarations.map((item) => JSON.stringify(item.scope))).size).toBe(2);
  expect(new Set(declarations.map((item) => JSON.stringify(item.validity))).size).toBe(2);
});

test("sealing is deterministic", () => {
  expect(JSON.stringify(seal("d1-multiple-evidence"))).toBe(
    JSON.stringify(seal("d1-multiple-evidence")),
  );
});

test("Spike A normalization agrees with Spike 0 on shared types", () => {
  expect(normalizeRelationId("pap-verifier", "duplicates", "contract-builder", {}, registry)).toBe(
    normalizeSpike0("pap-verifier", "duplicates", "contract-builder"),
  );
  expect(normalizeRelationId("a", "consumes", "b", { z: "1", a: "2" }, registry)).toBe(
    normalizeSpike0("a", "consumes", "b", { z: "1", a: "2" }),
  );
});

test("the Spike 0 inventory imports without losing relations or evidence", () => {
  const inventory = JSON.parse(
    readFileSync(resolve(ROOT, "docs/ontology/inventory.json"), "utf8"),
  ) as Parameters<typeof fromSpike0>[0];
  const graph = fromSpike0(inventory, registry);
  expect(graph.relations).toHaveLength(inventory.relations.length);
  for (const source of inventory.relations) {
    const converted = graph.relations.find((relation) => relation.id === source.id);
    expect(converted).toBeDefined();
    expect(converted!.evidence.filter((item) => item.kind === "observation")).toHaveLength(
      source.observations.length,
    );
    expect(converted!.evidence.filter((item) => item.kind === "declaration")).toHaveLength(
      source.declarations.length,
    );
    expect(converted!.evidence.filter((item) => item.kind === "recognition")).toHaveLength(
      source.recognitions.length,
    );
  }
  expect(validateGraph(graph, registry)).toEqual([]);
});

function sealedDraft(draft: GraphDraft): Graph {
  const { graph, errors } = sealGraph(draft, registry);
  expect(errors).toEqual([]);
  return graph;
}

function declarationDraft(asserts: string, scope: Scope | null, validity: Temporal): EvidenceDraft {
  return {
    kind: "declaration",
    form: "prose",
    asserts,
    producer: { kind: "repository", id: "control-plane" },
    scope,
    validity,
  };
}

test("relation ids are injective under delimiter-bearing components", () => {
  expect(normalizeRelationId("a:b", "consumes", "c", {}, registry)).not.toBe(
    normalizeRelationId("a", "consumes", "b:c", {}, registry),
  );
  expect(normalizeRelationId("a", "consumes", "b", { a: "b,c=d" }, registry)).not.toBe(
    normalizeRelationId("a", "consumes", "b", { a: "b", c: "d" }, registry),
  );
});

test("symmetric relations are canonicalized in the stored graph", () => {
  const graph = seal("d7-symmetric-order");
  const relation = graph.relations[0]!;
  expect(relation.subject < relation.object).toBe(true);

  const reversed = draftOf("d7-symmetric-order");
  const relationDraft = reversed.relations[0]!;
  [relationDraft.subject, relationDraft.object] = [relationDraft.object, relationDraft.subject];
  relationDraft.evidence.reverse();
  expect(JSON.stringify(seal("d7-symmetric-order", reversed))).toBe(JSON.stringify(graph));
});

test("declaration conflicts respect scope and validity overlap", () => {
  const early = { from: "2026-01-01T00:00:00Z", to: "2026-02-01T00:00:00Z" };
  const late = { from: "2026-03-01T00:00:00Z", to: "2026-04-01T00:00:00Z" };
  const overlapping = { from: "2026-01-15T00:00:00Z", to: null };
  const conflicts = (evidence: EvidenceDraft[]): boolean =>
    analyzeGraph(
      sealedDraft({ relations: [{ type: "consumes", subject: "a", object: "b", evidence }] }),
      registry,
    ).some((finding) => finding.category === "conflicting-declarations");

  expect(
    conflicts([declarationDraft("v1", null, early), declarationDraft("v2", null, overlapping)]),
  ).toBe(true);
  expect(conflicts([declarationDraft("v1", null, early), declarationDraft("v2", null, late)])).toBe(
    false,
  );
  expect(
    conflicts([
      declarationDraft("v1", { kind: "contract", id: "A" }, early),
      declarationDraft("v2", { kind: "contract", id: "B" }, early),
    ]),
  ).toBe(false);
});

test("recognition conflicts require different producers", () => {
  const recognition = (domain: string, status: RecognitionStatus): EvidenceDraft => ({
    kind: "recognition",
    status,
    producer: { kind: "domain", id: domain },
    decisionRef: `decision-${domain}-${status}`,
    validity: { from: null, to: null },
  });
  const conflicts = (evidence: EvidenceDraft[]): boolean =>
    analyzeGraph(
      sealedDraft({ relations: [{ type: "verifies", subject: "a", object: "b", evidence }] }),
      registry,
    ).some((finding) => finding.category === "conflicting-recognitions");

  expect(conflicts([recognition("d1", "accepted"), recognition("d1", "rejected")])).toBe(false);
  expect(conflicts([recognition("d1", "accepted"), recognition("d2", "rejected")])).toBe(true);
  // An unreviewed record is neither a rejection nor a dispute.
  expect(conflicts([recognition("d1", "accepted"), recognition("d2", "unreviewed")])).toBe(false);
});

test("a decided recognition needs a producer and a decisionRef", () => {
  const sealOne = (evidence: EvidenceDraft) =>
    sealGraph(
      { relations: [{ type: "verifies", subject: "a", object: "b", evidence: [evidence] }] },
      registry,
    );

  const missingProducer = sealOne({ kind: "recognition", status: "accepted", decisionRef: "x" });
  expect(missingProducer.errors.some((error) => error.includes("producer"))).toBe(true);

  const missingDecision = sealOne({
    kind: "recognition",
    status: "accepted",
    producer: { kind: "domain", id: "d" },
  });
  expect(missingDecision.errors.some((error) => error.includes("decisionRef"))).toBe(true);

  const unreviewed = sealOne({
    kind: "recognition",
    status: "unreviewed",
    producer: { kind: "domain", id: "d" },
  });
  expect(unreviewed.errors).toEqual([]);
  // No producer is invented for an undecided legacy record.
  expect(sealOne({ kind: "recognition", status: "unreviewed" }).errors).toEqual([]);
});

test("the schema enforces recognition attribution too", () => {
  const graph = sealedDraft({
    relations: [
      {
        type: "verifies",
        subject: "a",
        object: "b",
        evidence: [
          {
            kind: "recognition",
            status: "accepted",
            producer: { kind: "domain", id: "d" },
            decisionRef: "dec-1",
          },
        ],
      },
    ],
  });
  expect(validateJsonSchema(spikeASchema, graph)).toEqual([]);

  const broken = structuredClone(graph);
  const recognition = broken.relations[0]!.evidence[0]!;
  recognition.producer = null as never;
  if (recognition.kind === "recognition") recognition.decisionRef = null;
  const errors = validateJsonSchema(spikeASchema, broken);
  expect(errors.some((error) => error.includes("producer"))).toBe(true);
  expect(errors.some((error) => error.includes("decisionRef"))).toBe(true);
});

test("Spike 0 import keeps recognition.subject apart from recognizes", () => {
  const inventory = JSON.parse(
    readFileSync(resolve(ROOT, "docs/ontology/inventory.json"), "utf8"),
  ) as Parameters<typeof fromSpike0>[0];
  const graph = fromSpike0(inventory, registry);
  for (const source of inventory.relations) {
    const converted = graph.relations.find((relation) => relation.id === source.id)!;
    const sourceRecognitions = source.recognitions.map((item) => item.subject ?? null).sort();
    const convertedRecognitions = converted.evidence
      .filter((item) => item.kind === "recognition")
      .map((item) => item.subject)
      .sort();
    expect(convertedRecognitions).toEqual(sourceRecognitions);
    const convertedProducers = converted.evidence
      .filter((item) => item.kind === "recognition")
      .map((item) => (item.producer ? item.producer.id : null))
      .sort();
    const sourceDomains = source.recognitions.map((item) => item.domain ?? null).sort();
    // Missing attribution stays explicit instead of being replaced by the importer.
    expect(convertedProducers).toEqual(sourceDomains);
    for (const item of converted.evidence) {
      if (item.kind === "recognition" && item.status !== "unreviewed") {
        expect(item.producer).not.toBeNull();
      }
    }
  }
});

test("evidence ids are relation-scoped", () => {
  const shared: EvidenceDraft = {
    kind: "observation",
    method: "env-var-read",
    producer: { kind: "repository", id: "a" },
    provenance: { repo: "a", sha: "0".repeat(40), path: "x.ts", locator: "L1" },
  };
  const graph = sealedDraft({
    relations: [
      { type: "consumes", subject: "a", object: "b", evidence: [shared] },
      { type: "consumes", subject: "a", object: "c", evidence: [shared] },
    ],
  });
  const ids = graph.relations.flatMap((relation) => relation.evidence.map((item) => item.id));
  expect(new Set(ids).size).toBe(2);
  expect(validateGraph(graph, registry)).toEqual([]);
});

test("validity is half-open at boundaries", () => {
  const conflict = (left: EvidenceDraft, right: EvidenceDraft): boolean =>
    analyzeGraph(
      sealedDraft({
        relations: [{ type: "consumes", subject: "a", object: "b", evidence: [left, right] }],
      }),
      registry,
    ).some((finding) => finding.category === "conflicting-declarations");
  const interval = (asserts: string, from: string, to: string | null): EvidenceDraft =>
    declarationDraft(asserts, null, { from, to });

  // [from, to): touching at 2026-02-01 is not an overlap...
  expect(
    conflict(
      interval("v1", "2026-01-01T00:00:00Z", "2026-02-01T00:00:00Z"),
      interval("v2", "2026-02-01T00:00:00Z", null),
    ),
  ).toBe(false);
  // ...but one second earlier is.
  expect(
    conflict(
      interval("v1", "2026-01-01T00:00:00Z", "2026-02-01T00:00:00Z"),
      interval("v2", "2026-01-31T23:59:59Z", null),
    ),
  ).toBe(true);
});

test("schema and runtime agree on recognition attribution", () => {
  const graphFor = (evidence: EvidenceDraft): Graph =>
    sealGraph(
      { relations: [{ type: "verifies", subject: "a", object: "b", evidence: [evidence] }] },
      registry,
    ).graph;

  // An undecided legacy record is not forced into the shape of a decision.
  const unreviewed = graphFor({ kind: "recognition", status: "unreviewed" });
  expect(validateJsonSchema(spikeASchema, unreviewed)).toEqual([]);
  expect(validateGraph(unreviewed, registry)).toEqual([]);

  // A decided record without attribution is rejected by both validators.
  const decided = structuredClone(unreviewed);
  const record = decided.relations[0]!.evidence[0]!;
  if (record.kind === "recognition") {
    record.status = "accepted";
    record.producer = null;
    record.decisionRef = null;
  }
  expect(validateJsonSchema(spikeASchema, decided).length).toBeGreaterThan(0);
  expect(validateGraph(decided, registry).length).toBeGreaterThan(0);
});
