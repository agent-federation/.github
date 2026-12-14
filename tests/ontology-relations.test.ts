import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeRelationId as normalizeSpike0 } from "../scripts/ontology-inventory.js";
import {
  analyzeGraph,
  fromSpike0,
  type Graph,
  type GraphDraft,
  loadRegistry,
  normalizeRelationId,
  sealGraph,
  validateGraph,
} from "../scripts/ontology-relations.js";

const ROOT = resolve(import.meta.dir, "..");
const registry = loadRegistry(resolve(ROOT, "docs/ontology/spike-a/relation-types.json"));
const FIXTURES = [
  "d1-multiple-evidence",
  "d2-observation-only",
  "d3-declaration-only",
  "d4-conflicting-declarations",
  "d5-independent-recognition",
  "d6-scope-and-validity",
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
