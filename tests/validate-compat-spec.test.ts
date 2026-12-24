import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateCompatSpec } from "../scripts/validate-compat-spec.js";
import { validateSchemaDocument } from "../scripts/validate-specs.js";

interface SpecShape {
  schema: unknown;
  version: unknown;
  description: unknown;
  repositories: Record<string, Record<string, unknown>>;
  enginePins: Record<string, Record<string, unknown>>;
  profiles: Record<string, Record<string, unknown>>;
  provides: Record<string, unknown>;
  consumes: Record<string, unknown>;
  integrationGates: Array<Record<string, unknown>>;
  links: Record<string, unknown>;
  topology: {
    rootWitness: Record<string, unknown>;
    federationNodes: Array<Record<string, unknown>>;
  };
  [key: string]: unknown;
}

const root = resolve(import.meta.dir, "..");
const schema = JSON.parse(
  readFileSync(resolve(root, "specs/compat-spec.schema.json"), "utf8"),
) as unknown;
const validSpec = JSON.parse(readFileSync(resolve(root, "compat-spec.json"), "utf8")) as SpecShape;

function cloneSpec(): SpecShape {
  return structuredClone(validSpec);
}

function expectFieldError(spec: unknown, field: string, message: string): void {
  const matching = validateCompatSpec(spec, schema).filter((error) => error.includes(field));
  expect(matching.length).toBeGreaterThan(0);
  expect(matching.join("\n")).toContain(message);
}

test("compat-spec schema uses the supported schema profile", () => {
  expect(validateSchemaDocument(schema)).toEqual([]);
});

test("current compat-spec.json validates", () => {
  expect(validateCompatSpec(validSpec, schema)).toEqual([]);
});

test("malformed repository and engine pins fail with field-level messages", () => {
  const badPinnedSha = cloneSpec();
  badPinnedSha.repositories["contract-builder"]!.pinnedSha = "not-a-sha";
  expectFieldError(
    badPinnedSha,
    "$.repositories.contract-builder.pinnedSha",
    "does not match pattern ^[0-9a-f]{40}$",
  );

  const missingPinnedSha = cloneSpec();
  delete missingPinnedSha.repositories.uia!.pinnedSha;
  expectFieldError(missingPinnedSha, "$.repositories.uia", "missing required property pinnedSha");

  const badEngineCommit = cloneSpec();
  badEngineCommit.enginePins["uia-core-001"]!.commit = "1234";
  expectFieldError(
    badEngineCommit,
    "$.enginePins.uia-core-001.commit",
    "does not match pattern ^[0-9a-f]{40}$",
  );

  const unknownEngineRepository = cloneSpec();
  unknownEngineRepository.enginePins["uia-core-001"]!.repository = "agent-federation/unknown-repo";
  expectFieldError(
    unknownEngineRepository,
    "$.enginePins.uia-core-001.repository",
    "unknown repository slug",
  );

  const duplicateSlug = cloneSpec();
  duplicateSlug.repositories.uia!.slug = duplicateSlug.repositories["contract-builder"]!.slug;
  expectFieldError(duplicateSlug, "$.repositories.uia.slug", "duplicate repository slug");
});

test("profile registrations fail with field-level messages", () => {
  const badId = cloneSpec();
  badId.profiles["Not A Profile"] = {
    schema: "specs/profiles/example.schema.json",
    specification: "docs/profiles/example.md",
    version: "0.1.0",
  };
  expectFieldError(badId, "$.profiles.Not A Profile", "malformed profile identifier");

  const badPath = cloneSpec();
  badPath.profiles["skill-manifest.v0.1"]!.schema = "/absolute/schema.json";
  expectFieldError(
    badPath,
    "$.profiles.skill-manifest.v0.1.schema",
    "must be a repository-relative path",
  );

  const missingVersion = cloneSpec();
  delete missingVersion.profiles["skill-manifest.v0.1"]!.version;
  expectFieldError(
    missingVersion,
    "$.profiles.skill-manifest.v0.1",
    "missing required property version",
  );

  const unknownField = cloneSpec();
  unknownField.profiles["skill-manifest.v0.1"]!.dialect = "custom";
  expectFieldError(
    unknownField,
    "$.profiles.skill-manifest.v0.1",
    "additional property dialect is not allowed",
  );
});

test("malformed integration gates fail with field-level messages", () => {
  const badId = cloneSpec();
  badId.integrationGates[0]!.id = "gate-1";
  expectFieldError(badId, "$.integrationGates[0].id", "does not match pattern ^GATE-[0-9]+$");

  const duplicateId = cloneSpec();
  duplicateId.integrationGates[1]!.id = duplicateId.integrationGates[0]!.id;
  expectFieldError(duplicateId, "$.integrationGates[1].id", "duplicate integration gate id");

  const unknownRepo = cloneSpec();
  unknownRepo.integrationGates[0]!.repos = ["uia", "missing-repo"];
  expectFieldError(
    unknownRepo,
    "$.integrationGates[0].repos[1]",
    'unknown repository "missing-repo"',
  );

  const emptyRepos = cloneSpec();
  emptyRepos.integrationGates[0]!.repos = [];
  expectFieldError(emptyRepos, "$.integrationGates[0].repos", "fewer than 1 items");

  const emptyCommand = cloneSpec();
  emptyCommand.integrationGates[0]!.command = "";
  expectFieldError(emptyCommand, "$.integrationGates[0].command", "shorter than minLength 1");

  const missingName = cloneSpec();
  delete missingName.integrationGates[2]!.name;
  expectFieldError(missingName, "$.integrationGates[2]", "missing required property name");
});

test("malformed topology entries fail with field-level messages", () => {
  const badStatus = cloneSpec();
  badStatus.topology.federationNodes[0]!.status = "offline";
  expectFieldError(
    badStatus,
    "$.topology.federationNodes[0].status",
    'expected one of "live", "planned"',
  );

  const badOrigin = cloneSpec();
  badOrigin.topology.federationNodes[0]!.origin = "not-a-url";
  expectFieldError(badOrigin, "$.topology.federationNodes[0].origin", "valid HTTP(S) URL");

  const badEndpoint = cloneSpec();
  badEndpoint.topology.federationNodes[0]!.endpoints = ["mcp"];
  expectFieldError(
    badEndpoint,
    "$.topology.federationNodes[0].endpoints[0]",
    "does not match pattern ^/",
  );

  const duplicateId = cloneSpec();
  duplicateId.topology.federationNodes[1]!.id = duplicateId.topology.federationNodes[0]!.id;
  expectFieldError(duplicateId, "$.topology.federationNodes[1].id", "duplicate federation node id");

  const missingNode = cloneSpec();
  missingNode.topology.federationNodes = missingNode.topology.federationNodes.filter(
    (node) => node.id !== "node:verify",
  );
  expectFieldError(
    missingNode,
    "$.topology.federationNodes",
    'missing required federation node "node:verify"',
  );

  const badRootWitness = cloneSpec();
  badRootWitness.topology.rootWitness.trustLevel = "authoritative";
  expectFieldError(
    badRootWitness,
    "$.topology.rootWitness.trustLevel",
    'expected constant "telemetry-only"',
  );
});

test("topology node repositories must match declared slugs or the control-plane slug", () => {
  const unknownRepository = cloneSpec();
  unknownRepository.topology.federationNodes[0]!.repo = "agent-federation/unknown-repo";
  expectFieldError(
    unknownRepository,
    "$.topology.federationNodes[0].repo",
    'unknown repository slug "agent-federation/unknown-repo"',
  );

  const repositoryKeyInsteadOfSlug = cloneSpec();
  repositoryKeyInsteadOfSlug.topology.federationNodes[0]!.repo = "uia";
  expectFieldError(
    repositoryKeyInsteadOfSlug,
    "$.topology.federationNodes[0].repo",
    "does not match pattern",
  );
});

test("malformed links fail with field-level messages", () => {
  const badDemo = cloneSpec();
  badDemo.links.demo = "not a url";
  expectFieldError(badDemo, "$.links.demo", "valid HTTP(S) URL");

  const badMcp = cloneSpec();
  badMcp.links.mcp = "FETCH https://gateway.zae.life/mcp";
  expectFieldError(
    badMcp,
    "$.links.mcp",
    "does not match pattern ^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) https?://",
  );

  const invalidMcpUrl = cloneSpec();
  invalidMcpUrl.links.mcp = "POST https://[invalid";
  expectFieldError(
    invalidMcpUrl,
    "$.links.mcp",
    'must be "<HTTP method> <HTTP(S) URL>" with a valid URL',
  );

  const missingLink = cloneSpec();
  delete missingLink.links.mcp;
  expectFieldError(missingLink, "$.links", "missing required property mcp");
});

test("unknown references and properties fail with field-level messages", () => {
  const unknownProvides = cloneSpec();
  unknownProvides.provides.ghost = ["something"];
  expectFieldError(unknownProvides, "$.provides.ghost", 'unknown repository "ghost"');

  const unknownConsumes = cloneSpec();
  unknownConsumes.consumes.ghost = ["something"];
  expectFieldError(unknownConsumes, "$.consumes.ghost", 'unknown repository "ghost"');

  const extraTopLevel = cloneSpec();
  extraTopLevel.unexpected = true;
  expectFieldError(extraTopLevel, "$", "additional property unexpected is not allowed");

  const wrongGateType = cloneSpec();
  wrongGateType.integrationGates = {} as never;
  expectFieldError(wrongGateType, "$.integrationGates", "expected array, got object");
});

test("semantic checks reject a non-method MCP link even with a permissive schema", () => {
  const spec = cloneSpec();
  spec.links.mcp = "FETCH https://gateway.zae.life/mcp";
  const errors = validateCompatSpec(spec, { type: "object" }).join("\n");
  expect(errors).toContain('$.links.mcp: must be "<HTTP method> <HTTP(S) URL>"');
});

test("semantic checks are skipped when schema validation fails", () => {
  const spec = cloneSpec();
  spec.unexpected = true;
  spec.provides.ghost = ["something"];
  const errors = validateCompatSpec(spec, schema).join("\n");
  expect(errors).toContain("additional property unexpected is not allowed");
  expect(errors).not.toContain('unknown repository "ghost"');
});
