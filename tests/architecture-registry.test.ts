import { describe, expect, test } from "bun:test";
import {
  type CompatSpec,
  type Project,
  type Registry,
  applyGeneratedBlock,
  renderJson,
  renderProfileGroups,
  resolveCompatPath,
  validate,
} from "../scripts/architecture-registry.js";

const baseCompatJson = {
  repositories: { svc: { slug: "agent-federation/svc" } },
  enginePins: { "uia-core-001": { commit: "a".repeat(40) } },
  integrationGates: [{ id: "GATE-1", name: "test gate", repos: ["svc", "gateway"] }],
};
const compat: CompatSpec = baseCompatJson;

const gateCompatJson = {
  ...baseCompatJson,
  repositories: {
    svc: { slug: "agent-federation/svc" },
    gateway: { slug: "agent-federation/gateway" },
  },
};
const gateCompat: CompatSpec = gateCompatJson;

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

function repoProject(id: string): Project {
  return makeProject({
    id,
    name: id,
    location: { kind: "repository", url: `https://github.com/agent-federation/${id}` },
  });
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

function gateEdge(target: string): Project["relationships"] {
  return [
    {
      target,
      type: "integration-gate",
      evidence: { kind: "compat-spec", ref: "integrationGates[GATE-1]" },
    },
  ];
}

function errorsOf(registry: Registry, spec: CompatSpec = compat): string[] {
  return validate(registry, spec);
}

function expectError(registry: Registry, fragment: string, spec: CompatSpec = compat): void {
  expect(errorsOf(registry, spec).some((e) => e.includes(fragment))).toBe(true);
}

describe("resolveCompatPath", () => {
  test("resolves object paths and array indexes", () => {
    expect(resolveCompatPath(baseCompatJson, "repositories.svc.slug")).toEqual({
      found: true,
      value: "agent-federation/svc",
    });
  });

  test("resolves array elements by id selector", () => {
    const resolved = resolveCompatPath(baseCompatJson, "integrationGates[GATE-1]");
    expect(resolved.found).toBe(true);
    expect((resolved.value as { id: string }).id).toBe("GATE-1");
  });

  test("reports missing paths and unknown ids", () => {
    expect(resolveCompatPath(baseCompatJson, "repositories.nope.slug").found).toBe(false);
    expect(resolveCompatPath(baseCompatJson, "integrationGates[GATE-9]").found).toBe(false);
  });
});

describe("validate", () => {
  test("accepts a well-formed registry", () => {
    expect(errorsOf(makeRegistry(makeProject(), externalPeer()))).toEqual([]);
  });

  test("rejects duplicate ids", () => {
    expectError(makeRegistry(makeProject(), makeProject()), "duplicate id");
  });

  test("rejects duplicate location URLs", () => {
    expectError(makeRegistry(makeProject(), makeProject({ id: "svc-copy" })), "duplicate location");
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

  test("accepts an integration gate whose endpoints are participants", () => {
    const project = makeProject({ relationships: gateEdge("gateway") });
    expect(errorsOf(makeRegistry(project, repoProject("gateway")), gateCompat)).toEqual([]);
  });

  test("rejects an existing gate attached to non-participant endpoints", () => {
    const outsiderCompat: CompatSpec = {
      ...gateCompatJson,
      repositories: {
        ...gateCompatJson.repositories,
        outsider: { slug: "agent-federation/outsider" },
      },
    };
    const project = makeProject({ relationships: gateEdge("outsider") });
    expectError(
      makeRegistry(project, repoProject("outsider")),
      "is not a declared participant",
      outsiderCompat,
    );
  });

  test("rejects an integration gate whose endpoint is not a repository project", () => {
    const project = makeProject({ relationships: gateEdge("peer") });
    expectError(
      makeRegistry(project, externalPeer()),
      "integration-gate endpoints must be repository projects",
      gateCompat,
    );
  });

  test("rejects a gate endpoint whose URL only shares the repository name", () => {
    const project = makeProject({
      location: { kind: "repository", url: "https://evil.example/some-org/svc" },
      relationships: gateEdge("gateway"),
    });
    expectError(
      makeRegistry(project, repoProject("gateway")),
      "not a canonical GitHub repository URL",
      gateCompat,
    );
  });

  test("rejects a gate endpoint with a matching name but a different owner", () => {
    const project = makeProject({
      location: { kind: "repository", url: "https://github.com/evil/svc" },
      relationships: gateEdge("gateway"),
    });
    expectError(
      makeRegistry(project, repoProject("gateway")),
      "does not match compat-spec slug",
      gateCompat,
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

describe("status dimensions", () => {
  test("accepts an orthogonal status entry", () => {
    const project = makeProject({
      status: { deployment: { state: "hosted-demo", ref: "https://gateway.example" } },
    });
    expect(errorsOf(makeRegistry(project))).toEqual([]);
  });

  test("rejects an unknown status dimension", () => {
    const project = makeProject({
      status: { popularity: { state: "high" } },
    } as unknown as Partial<Project>);
    expectError(makeRegistry(project), "unknown status dimension");
  });

  test("rejects a maturity value repeated as a status state", () => {
    const project = makeProject({ status: { release: { state: "experimental" } } });
    expectError(makeRegistry(project), "repeats the maturity");
  });

  test("rejects a non-URL status reference", () => {
    const project = makeProject({ status: { deployment: { state: "hosted", ref: "not a url" } } });
    expectError(makeRegistry(project), "ref must be an https URL");
  });

  test("rejects a status reference that is not a real https URL", () => {
    const project = makeProject({ status: { deployment: { state: "hosted", ref: "https://" } } });
    expectError(makeRegistry(project), "ref must be an https URL");
  });

  test("rejects unknown fields inside a status entry", () => {
    const project = makeProject({
      status: { deployment: { state: "hosted", authority: "unregistered" } },
    } as unknown as Partial<Project>);
    expectError(makeRegistry(project), "unknown fields");
  });

  test("rejects an empty status block", () => {
    expectError(makeRegistry(makeProject({ status: {} })), "at least one dimension");
  });

  test("keeps every status dimension in the generated JSON", () => {
    const status = {
      specification: { state: "draft" },
      conformance: { state: "not-covered" },
      release: { state: "unreleased" },
      deployment: { state: "hosted-demo", ref: "https://gateway.example/mcp" },
    };
    const view = JSON.parse(renderJson(makeRegistry(makeProject({ status })))) as {
      projects: { id: string; status: unknown }[];
    };
    expect(view.projects[0]!.status).toEqual(status);
  });
});

describe("organization profile groups", () => {
  test("renders every classification and marks external projects", () => {
    const peer = { ...externalPeer(), classification: "research" };
    const rendered = renderProfileGroups(makeRegistry(makeProject(), peer));
    expect(rendered).toContain("### Core ecosystem");
    expect(rendered).toContain("### Research");
    expect(rendered).not.toContain("### Experimental");
    expect(rendered).toContain("External to this organization:");
    expect(rendered).toContain("[peer](https://github.com/zaebee/p-e)");
  });
});

describe("applyGeneratedBlock", () => {
  const document = "before\n<!-- BEGIN -->\nold\n<!-- END -->\nafter";

  test("replaces only the marked block", () => {
    expect(applyGeneratedBlock(document, "<!-- BEGIN -->", "<!-- END -->", "new")).toBe(
      "before\n<!-- BEGIN -->\nnew\n<!-- END -->\nafter",
    );
  });

  test("refuses a document without exactly one marker pair", () => {
    expect(() => applyGeneratedBlock("no markers", "<!-- BEGIN -->", "<!-- END -->", "x")).toThrow(
      "expected exactly one",
    );
  });
});
