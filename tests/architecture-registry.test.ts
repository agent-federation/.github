import { describe, expect, test } from "bun:test";
import {
  type CompatSpec,
  type Project,
  type Registry,
  renderJson,
  resolveCompatPath,
  validate,
} from "../scripts/architecture-registry.js";

const compatJson = {
  repositories: { svc: { slug: "agent-federation/svc" } },
  enginePins: { "uia-core-001": { commit: "a".repeat(40) } },
  integrationGates: [{ id: "GATE-1", name: "test gate", repos: ["svc", "gateway"] }],
};
const compat: CompatSpec = compatJson;

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "svc",
    name: "svc",
    purpose: "test service",
    classification: "core",
    domain: "test",
    maturity: "implemented",
    location: { kind: "repository", url: "https://github.com/agent-federation/svc" },
    provenance: { status: "declared", source: "test", lastVerified: "2026-12-20" },
    ...overrides,
  };
}

function makeRegistry(...projects: Project[]): Registry {
  return { schema: "architecture-registry/0.1", projects };
}

function externalPeer(): Project {
  return makeProject({
    id: "peer",
    name: "peer",
    location: { kind: "external", url: "https://github.com/zaebee/p-e" },
    relationships: [
      {
        target: "svc",
        type: "conceptual",
        evidence: { kind: "issue", ref: "agent-federation/.github#36" },
      },
    ],
  });
}

function repoProject(id: string): Project {
  return makeProject({
    id,
    name: id,
    location: { kind: "repository", url: `https://github.com/agent-federation/${id}` },
  });
}

function errorsOf(registry: Registry): string[] {
  return validate(registry, compat);
}

function expectError(registry: Registry, fragment: string): void {
  expect(errorsOf(registry).some((e) => e.includes(fragment))).toBe(true);
}

describe("resolveCompatPath", () => {
  test("resolves object paths and array indexes", () => {
    expect(resolveCompatPath(compatJson, "repositories.svc.slug")).toEqual({
      found: true,
      value: "agent-federation/svc",
    });
  });

  test("resolves array elements by id selector", () => {
    const resolved = resolveCompatPath(compatJson, "integrationGates[GATE-1]");
    expect(resolved.found).toBe(true);
    expect((resolved.value as { id: string }).id).toBe("GATE-1");
  });

  test("reports missing paths and unknown ids", () => {
    expect(resolveCompatPath(compatJson, "repositories.nope.slug").found).toBe(false);
    expect(resolveCompatPath(compatJson, "integrationGates[GATE-9]").found).toBe(false);
  });
});

describe("validate", () => {
  test("accepts a well-formed registry", () => {
    expect(errorsOf(makeRegistry(makeProject(), externalPeer()))).toEqual([]);
  });

  test("rejects duplicate ids", () => {
    expectError(makeRegistry(makeProject(), makeProject()), "duplicate id");
  });

  test("rejects unknown maturity and classification", () => {
    expectError(makeRegistry(makeProject({ maturity: "production-ready" })), "unknown maturity");
    expectError(makeRegistry(makeProject({ classification: "misc" })), "unknown classification");
  });

  test("rejects a relationship without evidence, including conceptual ones", () => {
    const project = makeProject({
      relationships: [{ target: "svc", type: "conceptual" }],
    });
    expectError(makeRegistry(project), "missing evidence");
  });

  test("rejects an unknown evidence kind", () => {
    const project = makeProject({
      relationships: [
        { target: "svc", type: "conceptual", evidence: { kind: "vibes", ref: "trust me" } },
      ],
    });
    expectError(makeRegistry(project), "unknown evidence kind");
  });

  test("rejects compat-spec evidence that does not resolve", () => {
    const project = makeProject({
      relationships: [
        {
          target: "svc",
          type: "technical-dependency",
          evidence: { kind: "compat-spec", ref: "repositories.gone.consumes" },
        },
      ],
    });
    expectError(makeRegistry(project), "does not resolve");
  });

  test("rejects integration-gate evidence that is not a gate definition", () => {
    const project = makeProject({
      relationships: [
        {
          target: "svc",
          type: "integration-gate",
          evidence: { kind: "compat-spec", ref: "repositories.svc.slug" },
        },
      ],
    });
    expectError(makeRegistry(project), "must resolve to a GATE-* definition");
  });

  test("rejects integration-gate relationships with non compat-spec evidence", () => {
    const project = makeProject({
      relationships: [
        {
          target: "svc",
          type: "integration-gate",
          evidence: { kind: "issue", ref: "agent-federation/.github#36" },
        },
      ],
    });
    expectError(makeRegistry(project), "requires compat-spec evidence");
  });

  test("accepts a resolved integration gate whose endpoints are participants", () => {
    const project = makeProject({
      relationships: [
        {
          target: "gateway",
          type: "integration-gate",
          evidence: { kind: "compat-spec", ref: "integrationGates[GATE-1]" },
        },
      ],
    });
    expect(errorsOf(makeRegistry(project, repoProject("gateway")))).toEqual([]);
  });

  test("rejects an existing gate attached to non-participant endpoints", () => {
    const project = makeProject({
      relationships: [
        {
          target: "outsider",
          type: "integration-gate",
          evidence: { kind: "compat-spec", ref: "integrationGates[GATE-1]" },
        },
      ],
    });
    expectError(makeRegistry(project, repoProject("outsider")), "is not a declared participant");
  });

  test("rejects an integration gate whose endpoint is not a repository project", () => {
    const project = makeProject({
      relationships: [
        {
          target: "peer",
          type: "integration-gate",
          evidence: { kind: "compat-spec", ref: "integrationGates[GATE-1]" },
        },
      ],
    });
    expectError(
      makeRegistry(project, externalPeer()),
      "integration-gate endpoints must be repository projects",
    );
  });

  test("rejects blocked maturity without a blocked-by relationship", () => {
    expectError(makeRegistry(makeProject({ maturity: "blocked" })), "requires a 'blocked-by'");
  });

  test("rejects fields owned by compat-spec.json", () => {
    const project = {
      ...makeProject(),
      provides: ["something"],
    } as unknown as Project;
    expectError(makeRegistry(project), "duplicates compat-spec.json");
  });

  test("rejects a pinned compat-spec repository missing from the registry", () => {
    expectError(makeRegistry(externalPeer()), "missing from the registry");
  });

  test("rejects relationships to unknown projects", () => {
    const project = makeProject({
      relationships: [
        {
          target: "ghost",
          type: "conceptual",
          evidence: { kind: "repository", ref: "https://x.y" },
        },
      ],
    });
    expectError(makeRegistry(project), "is not a registry project");
  });
});

describe("renderJson", () => {
  test("keeps location kind, relationships and provenance", () => {
    const registry = makeRegistry(makeProject(), externalPeer());
    const view = JSON.parse(renderJson(registry)) as {
      projects: {
        id: string;
        location: { kind: string; url: string };
        relationships: { target: string; type: string; evidence: unknown }[];
        provenance: unknown;
      }[];
    };
    const peer = view.projects.find((p) => p.id === "peer")!;
    expect(peer.location.kind).toBe("external");
    expect(peer.relationships).toEqual([
      {
        target: "svc",
        type: "conceptual",
        evidence: { kind: "issue", ref: "agent-federation/.github#36" },
      },
    ]);
    expect(peer.provenance).not.toBeNull();
  });
});
