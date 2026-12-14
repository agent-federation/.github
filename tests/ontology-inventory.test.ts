import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  aggregateRelations,
  buildInventory,
  evidenceId,
  type Inventory,
  normalizeForComparison,
  normalizeRelationId,
  type Observation,
  parseEnvRootName,
  parseGrepLine,
  type Relation,
  readControlPlaneFile,
  resolveEngineTargets,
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

test("git grep lines parse with SHA-1 and SHA-256 object ids", () => {
  const short = parseGrepLine(
    "feafdfd3b41b7b0c67bf1410fadf3ad38f18ef33:src/demoServer.ts:265:  const resolve = ...",
  );
  expect(short).toEqual({ path: "src/demoServer.ts", line: 265, text: "  const resolve = ..." });
  const long = parseGrepLine(
    `${"a".repeat(64)}:scripts/verify-federation.ts:142:  env.GATEWAY_UIA_ROOT = sibling("uia");`,
  );
  expect(long).toEqual({
    path: "scripts/verify-federation.ts",
    line: 142,
    text: '  env.GATEWAY_UIA_ROOT = sibling("uia");',
  });
  expect(parseGrepLine("not a grep line")).toBeNull();
});

test("canonical reads never fall back to the working tree", () => {
  // compat-spec.json exists in the working tree, but not at this object id.
  expect(readControlPlaneFile("compat-spec.json", "0".repeat(40))).toBeNull();
});

test("engine lock targets are resolved separately from declarations", () => {
  expect(
    resolveEngineTargets("agent-federation/contract-builder", "agent-federation/contract-builder"),
  ).toEqual({
    declaredTarget: "contract-builder",
    measuredTarget: "contract-builder",
    mismatch: false,
  });
  expect(resolveEngineTargets("contract-builder", "agent-federation/uia")).toEqual({
    declaredTarget: "contract-builder",
    measuredTarget: "uia",
    mismatch: true,
  });
});

test("full-check normalization is stable across a changed control-plane SHA", () => {
  const shifted = structuredClone(committed);
  shifted.generatedFrom.controlPlaneSha = "f".repeat(64);
  let touched = 0;
  for (const relation of shifted.relations) {
    for (const item of [...relation.observations, ...relation.declarations]) {
      if (item.ref.repo === "control-plane") {
        item.ref.sha = "f".repeat(64);
        touched += 1;
      }
    }
  }
  expect(touched).toBeGreaterThan(0);
  expect(JSON.stringify(normalizeForComparison(shifted))).toBe(
    JSON.stringify(normalizeForComparison(committed)),
  );
});

test("externally declared tools stay explicit nodes", () => {
  const external = committed.nodes.find((node) => node.id === "p-e");
  expect(external?.membership).toBe("external");
  expect(external?.kind).toBe("external-tool");
});

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

function initRepo(dir: string): void {
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "config", "user.name", "test");
}

function commitAll(dir: string, message: string): string {
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", message);
  return git(dir, "rev-parse", "HEAD");
}

test("schema admits every canonical finding category the generator emits", () => {
  const sample = structuredClone(committed);
  const relation = sample.relations.find((item) => item.observations.length > 0)!;
  sample.findings.push(
    {
      category: "pin-mismatch",
      severity: "error",
      status: "open",
      subject: relation.id,
      evidenceRefs: [relation.observations[0]!.id],
      detail: "regression fixture",
    },
    {
      category: "unavailable-checkout",
      severity: "warn",
      status: "classified",
      classification: "unavailable",
      subject: sample.nodes[0]!.id,
      evidenceRefs: [],
      detail: "regression fixture",
    },
  );
  expect(validateInventory(sample, schema)).toEqual([]);
});

test("engine lock disagreement keeps declaration and measurement apart", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "ontology-fixture-"));
  const workspace = join(sandbox, "control");
  const engineSource = join(sandbox, "engine-src");
  try {
    initRepo(engineSource);
    writeFileSync(
      join(engineSource, "engine.lock.json"),
      `${JSON.stringify({ repository: "agent-federation/engine-actual", commit: "b".repeat(40), version: "0.1" }, null, 2)}\n`,
    );
    const engineSha = commitAll(engineSource, "engine");

    initRepo(workspace);
    mkdirSync(join(workspace, ".agent"), { recursive: true });
    mkdirSync(join(workspace, "scripts"), { recursive: true });
    writeFileSync(
      join(workspace, ".agent/map.json"),
      `${JSON.stringify({ repository: "agent-federation/.github" }, null, 2)}\n`,
    );
    writeFileSync(join(workspace, "scripts/verify-federation.ts"), "export const fixture = 1;\n");
    writeFileSync(
      join(workspace, "compat-spec.json"),
      `${JSON.stringify(
        {
          repositories: {
            "engine-src": { slug: "agent-federation/engine-src", pinnedSha: engineSha },
            "engine-declared": { slug: "agent-federation/engine-declared" },
            "engine-actual": { slug: "agent-federation/engine-actual" },
          },
          enginePins: {
            test: {
              repository: "engine-declared",
              commit: "a".repeat(40),
              version: "0.1",
              source: "engine-src/engine.lock.json",
            },
          },
        },
        null,
        2,
      )}\n`,
    );
    const controlPlaneSha = commitAll(workspace, "spec");

    const inventory = buildInventory({ root: workspace, controlPlaneSha });
    const declared = inventory.relations.find(
      (relation) => relation.id === "rel:engine-src:consumes:engine-declared",
    );
    const measured = inventory.relations.find(
      (relation) => relation.id === "rel:engine-src:consumes:engine-actual",
    );
    expect(declared).toBeDefined();
    expect(measured).toBeDefined();
    expect(declared!.observations).toHaveLength(0);
    expect(measured!.observations).toHaveLength(1);

    // The declaration from compat-spec stays on the declared edge...
    const specDeclaration = declared!.declarations.find(
      (declaration) =>
        declaration.ref.repo === "control-plane" &&
        declaration.ref.path === "compat-spec.json" &&
        declaration.ref.locator === "/enginePins/test",
    );
    expect(specDeclaration).toBeDefined();
    // ...and the lock's own declaration stays on the measured edge.
    const ownerDeclaration = measured!.declarations.find(
      (declaration) =>
        declaration.ref.repo === "engine-src" &&
        declaration.ref.path === "engine.lock.json" &&
        declaration.ref.locator === "/",
    );
    expect(ownerDeclaration).toBeDefined();
    // Neither side borrows the other's evidence.
    expect(measured!.declarations.some((item) => item.ref.path === "compat-spec.json")).toBe(false);
    expect(declared!.declarations.some((item) => item.ref.path === "engine.lock.json")).toBe(false);

    const mismatch = inventory.findings.find(
      (finding) => finding.category === "pin-mismatch" && finding.subject === declared!.id,
    );
    expect(mismatch).toBeDefined();
    expect(mismatch!.evidenceRefs).toContain(measured!.observations[0]!.id);
    for (const declaration of [...declared!.declarations, ...measured!.declarations]) {
      expect(mismatch!.evidenceRefs).toContain(declaration.id);
    }
    expect(validateInventory(inventory, schema)).toEqual([]);
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});
