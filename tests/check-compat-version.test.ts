import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  checkCompatVersion,
  compareVersions,
  findChangedSections,
  isVersionIncreased,
  parseCompatSpec,
  TRACKED_SECTIONS,
} from "../scripts/check-compat-version.js";

type MutableSpec = {
  version?: unknown;
  repositories: Record<string, { provides: string[]; consumes: string[]; [key: string]: unknown }>;
  provides: Record<string, string[]>;
  consumes: Record<string, string[]>;
  enginePins: Record<string, { version: string; [key: string]: unknown }>;
  profiles: Record<string, { schema: string; specification: string; version: string }>;
  integrationGates: Array<{ id: string; name: string; [key: string]: unknown }>;
  links: { demo: string; mcp: string };
  topology: {
    rootWitness: Record<string, unknown>;
    federationNodes: Array<{ id: string; status: string; [key: string]: unknown }>;
  };
  [key: string]: unknown;
};

const root = resolve(import.meta.dir, "..");
const baseSource = readFileSync(resolve(root, "compat-spec.json"), "utf8");
const baseSpec = JSON.parse(baseSource) as MutableSpec;
const currentVersion = String(baseSpec.version);

function bumpMinor(version: string): string {
  const [major, minor] = version.split(".").map(Number);
  return `${major}.${minor! + 1}.0`;
}

const nextVersion = bumpMinor(currentVersion);

function cloneSpec(): MutableSpec {
  return structuredClone(baseSpec);
}

function serialize(spec: unknown): string {
  return `${JSON.stringify(spec, null, 2)}\n`;
}

const mutations: Record<(typeof TRACKED_SECTIONS)[number], (spec: MutableSpec) => void> = {
  repositories: (spec) => {
    spec.repositories.uia!.provides.push("changed provides");
  },
  provides: (spec) => {
    spec.provides.uia!.push("changed provides");
  },
  consumes: (spec) => {
    spec.consumes.uia!.push("changed consumes");
  },
  enginePins: (spec) => {
    spec.enginePins["uia-core-001"]!.version = "9.9.9";
  },
  profiles: (spec) => {
    spec.profiles["skill-manifest.v0.1"]!.version = "9.9.9";
  },
  integrationGates: (spec) => {
    spec.integrationGates[0]!.name = "changed gate";
  },
  links: (spec) => {
    spec.links.demo = "https://changed.example.test";
  },
  topology: (spec) => {
    spec.topology.federationNodes[0]!.status = "planned";
  },
};

test("unchanged compat-spec passes", () => {
  const result = checkCompatVersion(baseSource, baseSource);
  expect(result.ok).toBe(true);
  expect(result.changedSections).toEqual([]);
  expect(result.errors).toEqual([]);
  expect(result.baseVersion).toBe(currentVersion);
  expect(result.currentVersion).toBe(currentVersion);
});

test("version bump alone passes without tracked section changes", () => {
  const spec = cloneSpec();
  spec.version = nextVersion;
  const result = checkCompatVersion(baseSource, serialize(spec));
  expect(result.ok).toBe(true);
  expect(result.changedSections).toEqual([]);
  expect(result.currentVersion).toBe(nextVersion);
});

for (const section of TRACKED_SECTIONS) {
  test(`changing ${section} without a version bump fails`, () => {
    const spec = cloneSpec();
    mutations[section](spec);
    const result = checkCompatVersion(baseSource, serialize(spec));
    expect(result.ok).toBe(false);
    expect(result.changedSections).toEqual([section]);
    expect(result.errors.join("\n")).toContain(section);
    expect(result.errors.join("\n")).toContain(currentVersion);
  });

  test(`changing ${section} with a version bump passes`, () => {
    const spec = cloneSpec();
    mutations[section](spec);
    spec.version = nextVersion;
    const result = checkCompatVersion(baseSource, serialize(spec));
    expect(result.ok).toBe(true);
    expect(result.changedSections).toEqual([section]);
    expect(result.currentVersion).toBe(nextVersion);
  });
}

test("nested repository consumes changes are attributed to repositories", () => {
  const spec = cloneSpec();
  spec.repositories.uia!.consumes.push("changed consumes");
  const result = checkCompatVersion(baseSource, serialize(spec));
  expect(result.ok).toBe(false);
  expect(result.changedSections).toEqual(["repositories"]);
  expect(result.errors.join("\n")).toContain("repositories");
});

test("multiple changed sections are all named", () => {
  const spec = cloneSpec();
  mutations.repositories(spec);
  mutations.topology(spec);
  const result = checkCompatVersion(baseSource, serialize(spec));
  expect(result.ok).toBe(false);
  expect(result.changedSections).toEqual(["repositories", "topology"]);
  expect(result.errors.join("\n")).toContain("repositories, topology");
  expect(result.errors.join("\n")).toContain(`current version ${currentVersion}`);
});

test("a changed section with an equal or lower version fails", () => {
  const unchangedVersion = cloneSpec();
  mutations.links(unchangedVersion);
  expect(checkCompatVersion(baseSource, serialize(unchangedVersion)).ok).toBe(false);

  const lowerVersion = cloneSpec();
  mutations.links(lowerVersion);
  lowerVersion.version = "0.0.0";
  const result = checkCompatVersion(baseSource, serialize(lowerVersion));
  expect(result.ok).toBe(false);
  expect(result.errors.join("\n")).toContain("current version 0.0.0");
});

test("numeric semver comparison does not compare lexically", () => {
  expect(isVersionIncreased("0.9.0", "0.10.0")).toBe(true);
  expect(isVersionIncreased("0.1.0", "0.1.1")).toBe(true);
  expect(isVersionIncreased("0.1.0", "0.1.0")).toBe(false);
  expect(isVersionIncreased("0.2.0", "0.1.9")).toBe(false);
  expect(isVersionIncreased("1.0.0-rc.1", "1.0.0-rc.2")).toBe(true);
  expect(isVersionIncreased("1.0.0-rc.2", "1.0.0")).toBe(true);
});

test("invalid JSON fails for both base and current files", () => {
  const badCurrent = checkCompatVersion(baseSource, "{");
  expect(badCurrent.ok).toBe(false);
  expect(badCurrent.errors.join("\n")).toContain("compat-spec.json is invalid JSON");

  const badBase = checkCompatVersion("{", baseSource);
  expect(badBase.ok).toBe(false);
  expect(badBase.errors.join("\n")).toContain("base compat-spec.json is invalid JSON");

  const parsed = parseCompatSpec("not json");
  expect(parsed.ok).toBe(false);
  if (!parsed.ok) expect(parsed.error).toContain("invalid JSON");
});

test("missing or malformed versions fail", () => {
  const spec = cloneSpec();
  spec.version = "not-a-version";
  const result = checkCompatVersion(baseSource, serialize(spec));
  expect(result.ok).toBe(false);
  expect(result.errors.join("\n")).toContain("not a valid semver");

  const missing = cloneSpec();
  delete missing.version;
  const missingResult = checkCompatVersion(baseSource, serialize(missing));
  expect(missingResult.ok).toBe(false);
  expect(missingResult.errors.join("\n")).toContain("current version: undefined");
});

test("findChangedSections ignores untracked top-level fields", () => {
  const spec = cloneSpec();
  spec.description = "updated description";
  expect(findChangedSections(baseSpec, spec)).toEqual([]);
});

test("malformed SemVer values are rejected and cannot count as an increase", () => {
  const invalidVersions = [
    "01.0.0",
    "1.00.0",
    "1.0.00",
    "1.0.0-alpha..1",
    "1.0.0-01",
    "1.0.0-alpha.01",
    "1.0.0-",
    "1.0.0+",
    "1.0.0-+build",
    "1.0",
    "v1.0.0",
    "1.0.0.0",
  ];
  for (const version of invalidVersions) {
    expect(compareVersions(version, "0.1.0")).toBeNull();
    expect(isVersionIncreased("0.1.0", version)).toBe(false);
    const spec = cloneSpec();
    mutations.links(spec);
    spec.version = version;
    const result = checkCompatVersion(baseSource, serialize(spec));
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toContain("not a valid semver");
  }
});

test("valid SemVer prerelease and build metadata are accepted", () => {
  expect(compareVersions("1.0.0-alpha.1", "1.0.0-alpha.1")).toBe(0);
  expect(compareVersions("1.0.0+build.01", "1.0.0")).toBe(0);
  expect(isVersionIncreased("1.0.0", "1.0.1+build.01")).toBe(true);
});
