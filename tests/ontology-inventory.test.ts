import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  aggregateRelations,
  buildInventory,
  evidenceId,
  type Inventory,
  normalizeRelationId,
  type Observation,
  parseEnvRootName,
  type Relation,
  resolveToken,
  validateInventory,
} from "../scripts/ontology-inventory.js";

const ROOT = resolve(import.meta.dir, "..");
const committed = JSON.parse(
  readFileSync(resolve(ROOT, "docs/ontology/inventory.json"), "utf8"),
) as Inventory;
const schema = JSON.parse(
  readFileSync(resolve(ROOT, "docs/ontology/inventory.schema.json"), "utf8"),
) as unknown;

const REPO_IDS = [
  "contract-builder",
  "contract-builder-independent",
  "control-plane",
  "pap-verifier",
  "trust-aware-agent-gateway",
  "uia",
];
const ALIASES = { CB: "contract-builder" };

const SHA = "0".repeat(40);

function relationOf(type: string, from: string, to: string): Relation {
  return {
    id: normalizeRelationId(from, type, to),
    type,
    from,
    to,
    qualifiers: {},
    observations: [],
    declarations: [],
    recognitions: [],
  };
}

test("env root names resolve two distinct repositories only", () => {
  expect(parseEnvRootName("GATEWAY_UIA_ROOT", REPO_IDS, ALIASES)).toEqual({
    from: "trust-aware-agent-gateway",
    to: "uia",
  });
  expect(parseEnvRootName("GATEWAY_CB_ROOT", REPO_IDS, ALIASES)).toEqual({
    from: "trust-aware-agent-gateway",
    to: "contract-builder",
  });
  // A path into one repo is not a relation between two.
  expect(parseEnvRootName("CB_REPO_ROOT", REPO_IDS, ALIASES)).toEqual({});
  expect(parseEnvRootName("UIA_ROOT", REPO_IDS, ALIASES)).toEqual({});
  expect(parseEnvRootName("NOT_A_ROOT_VAR", REPO_IDS, ALIASES)).toEqual({});
});

test("tokens resolve by alias, exact id or unique hyphen segment", () => {
  expect(resolveToken("CB", REPO_IDS, ALIASES)).toBe("contract-builder");
  expect(resolveToken("UIA", REPO_IDS, ALIASES)).toBe("uia");
  expect(resolveToken("GATEWAY", REPO_IDS, ALIASES)).toBe("trust-aware-agent-gateway");
  expect(resolveToken("UNKNOWN", REPO_IDS, ALIASES)).toBeUndefined();
});

test("relation ids are semantic: symmetric types normalize, qualifiers sort", () => {
  expect(normalizeRelationId("pap-verifier", "duplicates", "contract-builder")).toBe(
    normalizeRelationId("contract-builder", "duplicates", "pap-verifier"),
  );
  expect(normalizeRelationId("a", "consumes", "b", { z: "1", a: "2" })).toBe(
    "rel:a:consumes:b@a=2,z=1",
  );
  // The extraction method is not part of identity.
  expect(normalizeRelationId("a", "consumes", "b")).not.toContain("hash-equality");
});

test("evidence ids are content-addressed and independent of key order", () => {
  const left = evidenceId("obs", {
    kind: "measured",
    method: "lock-file",
    ref: { repo: "uia", sha: SHA, path: "engine.lock.json" },
  });
  const right = evidenceId("obs", {
    ref: { path: "engine.lock.json", sha: SHA, repo: "uia" },
    method: "lock-file",
    kind: "measured",
  });
  expect(left).toBe(right);
  expect(left).toMatch(/^obs:[0-9a-f]{12}$/);
});

test("one relation aggregates two observations and two declarations", () => {
  const base = relationOf("consumes", "uia", "contract-builder");
  const first: Relation = {
    ...base,
    observations: [
      {
        id: evidenceId("obs", {
          kind: "measured",
          method: "lock-file",
          ref: { repo: "uia", sha: SHA },
        }),
        kind: "measured",
        method: "lock-file",
        ref: { repo: "uia", sha: SHA },
      },
    ],
    declarations: [
      {
        id: evidenceId("decl", { form: "machine", ref: { repo: "uia", sha: SHA } }),
        form: "machine",
        ref: { repo: "uia", sha: SHA },
      },
    ],
  };
  const second: Relation = {
    ...base,
    observations: [
      {
        id: evidenceId("obs", {
          kind: "inferred",
          method: "env-var-read",
          ref: { repo: "uia", sha: SHA },
        }),
        kind: "inferred",
        method: "env-var-read",
        ref: { repo: "uia", sha: SHA },
      },
    ],
    declarations: [
      {
        id: evidenceId("decl", { form: "prose", ref: { repo: "control-plane", sha: SHA } }),
        form: "prose",
        ref: { repo: "control-plane", sha: SHA },
      },
    ],
  };
  const merged = aggregateRelations([second, first]);
  expect(merged).toHaveLength(1);
  expect(merged[0]!.observations).toHaveLength(2);
  expect(merged[0]!.declarations).toHaveLength(2);
  // Ordering of discovery must not matter.
  expect(aggregateRelations([first, second])).toEqual(merged);
});

test("committed inventory satisfies its schema and invariants", () => {
  expect(validateInventory(committed, schema)).toEqual([]);
});

test("hash equality alone can never justify derived-from", () => {
  const observation: Observation = {
    id: evidenceId("obs", {
      kind: "measured",
      method: "hash-equality",
      ref: { repo: "contract-builder", sha: SHA },
    }),
    kind: "measured",
    method: "hash-equality",
    ref: { repo: "contract-builder", sha: SHA },
  };
  const relation: Relation = {
    ...relationOf("derived-from", "contract-builder", "pap-verifier"),
    observations: [observation],
  };
  const bad = structuredClone(committed);
  bad.relations.push(relation);
  expect(validateInventory(bad).some((error) => error.includes("hash equality"))).toBe(true);
});

test("generation is deterministic", () => {
  const first = buildInventory();
  const second = buildInventory();
  expect(JSON.stringify(first)).toBe(JSON.stringify(second));
});
