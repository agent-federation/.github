import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test } from "bun:test";
import {
  COMPAT_SPEC_PATH,
  SKILL_MANIFEST_DIALECT,
  SKILL_MANIFEST_FILENAME,
  SKILL_MANIFEST_INVALID_FIXTURE_PATH,
  SKILL_MANIFEST_NETWORK_FIXTURE_PATH,
  SKILL_MANIFEST_PROFILE,
  SKILL_MANIFEST_SCHEMA_PATH,
  SKILL_MANIFEST_VALID_FIXTURE_PATH,
  egressAllowsHost,
  findUnsupportedCapabilities,
  loadSkillManifestSchema,
  matchesAllowedHost,
  normalizeHostPattern,
  parseSkillManifestBytes,
  parseSkillManifestText,
  validateSkillManifest,
  validateSkillManifestRegistration,
  validateSkillManifestSchemaDocument,
  verifyArtifactInventory,
} from "../scripts/validate-skill-manifest.js";

interface Artifact {
  path: string;
  role: string;
  sha256: string;
  bytes: number;
}

interface SkillManifest {
  profile: string;
  skill: {
    id: string;
    version: string;
    kind: string;
    entrypoint: string;
    uiaIdentityVersion: string;
  };
  artifacts: Artifact[];
  declaredCapabilities: {
    toolsRequired: string[];
    toolsForbidden: string[];
    networkEgress: {
      mode: string;
      allowedHosts: string[];
    };
    filesystemAccess: {
      read: string[];
      write: string[];
    };
    envVarsRequired: string[];
  };
  epistemicDisclaimer: {
    selfDeclared: boolean;
    staticIntegrityCheckable: boolean;
    runtimeSafetyProven: boolean;
    statement: string;
  };
  [key: string]: unknown;
}

const root = resolve(import.meta.dir, "..");
const schema = loadSkillManifestSchema();
const validFixture = JSON.parse(
  readFileSync(SKILL_MANIFEST_VALID_FIXTURE_PATH, "utf8"),
) as SkillManifest;

function cloneManifest(): SkillManifest {
  return structuredClone(validFixture);
}

function expectPathError(errors: string[], pathPrefix: string): void {
  expect(errors.some((error) => error.startsWith(`${pathPrefix}:`))).toBe(true);
}

function expectAllErrorsNamePaths(errors: string[]): void {
  expect(errors.length).toBeGreaterThan(0);
  for (const error of errors) expect(error.startsWith("$")).toBe(true);
}

function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

test("schema document declares the exact restricted dialect and validates", () => {
  expect(validateSkillManifestSchemaDocument(schema)).toEqual([]);
  expect(SKILL_MANIFEST_DIALECT).toBe("urn:agent-federation:json-schema-subset:0.1");
  expect((schema as Record<string, unknown>).$schema).toBe(SKILL_MANIFEST_DIALECT);
  expect(JSON.stringify(schema)).not.toContain("json-schema.org/draft/2020-12");
});

test("unsupported schema constructs and wrong dialect are rejected", () => {
  const schemaObject = structuredClone(schema) as Record<string, unknown>;
  schemaObject.anyOf = [];
  expect(
    validateSkillManifestSchemaDocument(schemaObject).some((error) =>
      error.includes("unsupported JSON Schema keyword anyOf"),
    ),
  ).toBe(true);

  const withDefs = structuredClone(schema) as Record<string, unknown>;
  withDefs.$defs = {};
  expect(
    validateSkillManifestSchemaDocument(withDefs).some((error) =>
      error.includes("unsupported JSON Schema keyword $defs"),
    ),
  ).toBe(true);

  const wrongDialect = structuredClone(schema) as Record<string, unknown>;
  wrongDialect.$schema = "https://json-schema.org/draft/2020-12/schema";
  const errors = validateSkillManifestSchemaDocument(wrongDialect);
  expect(
    errors.some((error) => error.startsWith("$schema:") && error.includes("urn:agent-federation")),
  ).toBe(true);
});

test("reference fixtures validate or reject as specified", () => {
  const valid = JSON.parse(
    readFileSync(SKILL_MANIFEST_VALID_FIXTURE_PATH, "utf8"),
  ) as SkillManifest;
  expect(validateSkillManifest(valid, schema)).toEqual([]);
  expect(valid.profile).toBe(SKILL_MANIFEST_PROFILE);
  expect(valid.epistemicDisclaimer).toEqual({
    selfDeclared: true,
    staticIntegrityCheckable: true,
    runtimeSafetyProven: false,
    statement: valid.epistemicDisclaimer.statement,
  });

  const network = JSON.parse(
    readFileSync(SKILL_MANIFEST_NETWORK_FIXTURE_PATH, "utf8"),
  ) as SkillManifest;
  expect(validateSkillManifest(network, schema)).toEqual([]);
  expect(network.declaredCapabilities.networkEgress).toEqual({
    mode: "allowlist",
    allowedHosts: ["api.example.com", "*.cdn.example.com"],
  });

  const contradictory = JSON.parse(
    readFileSync(SKILL_MANIFEST_INVALID_FIXTURE_PATH, "utf8"),
  ) as SkillManifest;
  const errors = validateSkillManifest(contradictory, schema);
  expect(
    errors.some(
      (error) =>
        error.startsWith("$.declaredCapabilities.toolsForbidden[0]:") &&
        error.includes("both required and forbidden") &&
        error.includes("$.declaredCapabilities.toolsRequired[0]"),
    ),
  ).toBe(true);
  expect(errors.every((error) => error.includes("$.declaredCapabilities"))).toBe(true);
});

test("unknown fields are rejected at every object level and name the path", () => {
  const cases: Array<[string, (manifest: SkillManifest) => void, string]> = [
    [
      "trustVerdict",
      (manifest) => {
        manifest.trustVerdict = "accepted";
      },
      "$: additional property trustVerdict is not allowed",
    ],
    [
      "vendor",
      (manifest) => {
        (manifest.skill as unknown as Record<string, unknown>).vendor = "acme";
      },
      "$.skill: additional property vendor is not allowed",
    ],
    [
      "encoding",
      (manifest) => {
        (manifest.artifacts[0] as unknown as Record<string, unknown>).encoding = "utf8";
      },
      "$.artifacts[0]: additional property encoding is not allowed",
    ],
    [
      "shell",
      (manifest) => {
        (manifest.declaredCapabilities as unknown as Record<string, unknown>).shell = true;
      },
      "$.declaredCapabilities: additional property shell is not allowed",
    ],
    [
      "denyHosts",
      (manifest) => {
        (
          manifest.declaredCapabilities.networkEgress as unknown as Record<string, unknown>
        ).denyHosts = [];
      },
      "$.declaredCapabilities.networkEgress: additional property denyHosts is not allowed",
    ],
    [
      "execute",
      (manifest) => {
        (
          manifest.declaredCapabilities.filesystemAccess as unknown as Record<string, unknown>
        ).execute = [];
      },
      "$.declaredCapabilities.filesystemAccess: additional property execute is not allowed",
    ],
    [
      "accepted",
      (manifest) => {
        (manifest.epistemicDisclaimer as unknown as Record<string, unknown>).accepted = true;
      },
      "$.epistemicDisclaimer: additional property accepted is not allowed",
    ],
  ];
  for (const [, mutate, expected] of cases) {
    const manifest = cloneManifest();
    mutate(manifest);
    const errors = validateSkillManifest(manifest, schema);
    expect(errors.some((error) => error.includes(expected))).toBe(true);
    expectAllErrorsNamePaths(errors);
  }
});

test("epistemic disclaimer values are fixed and reject safety claims", () => {
  const wrongFlag = cloneManifest();
  wrongFlag.epistemicDisclaimer.runtimeSafetyProven = true;
  expectPathError(
    validateSkillManifest(wrongFlag, schema),
    "$.epistemicDisclaimer.runtimeSafetyProven",
  );

  const wrongStatement = cloneManifest();
  wrongStatement.epistemicDisclaimer.statement = "This component is certified safe.";
  expectPathError(validateSkillManifest(wrongStatement, schema), "$.epistemicDisclaimer.statement");
});

test("malformed package paths are rejected with the offending path", () => {
  const badPaths = [
    "/abs.md",
    "../escape.md",
    "dir/../escape.md",
    "./relative.md",
    "dir//file.md",
    "dir/",
    "dir\\file.md",
    "dir/\u0000file.md",
    "dir/\u0007file.md",
    "C:/file.md",
    "file:file.md",
    "https://example.com/file.md",
    "dir/%2e%2e/file.md",
    "dir/%2F/file.md",
    "dir/%5c/file.md",
    "dir/%zz/file.md",
    "cafe\u0301.md",
    "bad\uD800.md",
  ];
  for (const badPath of badPaths) {
    const manifest = cloneManifest();
    manifest.artifacts[0]!.path = badPath;
    manifest.skill.entrypoint = badPath;
    const errors = validateSkillManifest(manifest, schema);
    expectPathError(errors, "$.artifacts[0].path");
    expectPathError(errors, "$.skill.entrypoint");
    expectAllErrorsNamePaths(errors);
  }

  const validUnicode = cloneManifest();
  validUnicode.artifacts[0]!.path = "café/SKILL.md";
  validUnicode.skill.entrypoint = "café/SKILL.md";
  expect(validateSkillManifest(validUnicode, schema)).toEqual([]);

  const validPercent = cloneManifest();
  validPercent.artifacts[0]!.path = "dir/read%20me.md";
  validPercent.skill.entrypoint = "dir/read%20me.md";
  expect(validateSkillManifest(validPercent, schema)).toEqual([]);
});

test("duplicate artifact paths are rejected after NFC normalization", () => {
  const duplicate = cloneManifest();
  duplicate.artifacts.push(structuredClone(duplicate.artifacts[0]!));
  const duplicateErrors = validateSkillManifest(duplicate, schema);
  expectPathError(duplicateErrors, "$.artifacts[1].path");
  expect(duplicateErrors.some((error) => error.includes("duplicate artifact path"))).toBe(true);
  expect(duplicateErrors.some((error) => error.includes("$.artifacts[0].path"))).toBe(true);

  const normalizedDuplicate = cloneManifest();
  normalizedDuplicate.artifacts[0]!.path = "caf\u00e9.md";
  const secondArtifact = structuredClone(normalizedDuplicate.artifacts[0]!);
  secondArtifact.path = "cafe\u0301.md";
  normalizedDuplicate.artifacts.push(secondArtifact);
  normalizedDuplicate.skill.entrypoint = "caf\u00e9.md";
  const normalizedErrors = validateSkillManifest(normalizedDuplicate, schema);
  expect(
    normalizedErrors.some(
      (error) =>
        error.startsWith("$.artifacts[1].path:") &&
        error.includes("duplicate artifact path") &&
        error.includes("normalizes to"),
    ),
  ).toBe(true);
});

test("the manifest must not list itself and entrypoint must be an artifact", () => {
  const selfListed = cloneManifest();
  selfListed.artifacts[0]!.path = SKILL_MANIFEST_FILENAME;
  selfListed.skill.entrypoint = SKILL_MANIFEST_FILENAME;
  const selfErrors = validateSkillManifest(selfListed, schema);
  expect(
    selfErrors.some(
      (error) =>
        error.startsWith("$.artifacts[0].path:") &&
        error.includes("must not be included in its own artifact inventory"),
    ),
  ).toBe(true);

  const missingEntrypoint = cloneManifest();
  missingEntrypoint.skill.entrypoint = "MISSING.md";
  const entryErrors = validateSkillManifest(missingEntrypoint, schema);
  expect(
    entryErrors.some(
      (error) =>
        error.startsWith("$.skill.entrypoint:") &&
        error.includes("must appear in artifacts[].path"),
    ),
  ).toBe(true);
});

test("invalid digest and byte declarations fail with field paths", () => {
  const cases: Array<[string, (manifest: SkillManifest) => void, string]> = [
    [
      "uppercase digest",
      (manifest) => {
        manifest.artifacts[0]!.sha256 = manifest.artifacts[0]!.sha256.toUpperCase();
      },
      "$.artifacts[0].sha256",
    ],
    [
      "short digest",
      (manifest) => {
        manifest.artifacts[0]!.sha256 = "abc123";
      },
      "$.artifacts[0].sha256",
    ],
    [
      "prefixed digest",
      (manifest) => {
        manifest.artifacts[0]!.sha256 = `sha256:${manifest.artifacts[0]!.sha256}`;
      },
      "$.artifacts[0].sha256",
    ],
    [
      "negative bytes",
      (manifest) => {
        manifest.artifacts[0]!.bytes = -1;
      },
      "$.artifacts[0].bytes",
    ],
    [
      "fractional bytes",
      (manifest) => {
        manifest.artifacts[0]!.bytes = 1.5;
      },
      "$.artifacts[0].bytes",
    ],
    [
      "string bytes",
      (manifest) => {
        (manifest.artifacts[0] as unknown as Record<string, unknown>).bytes = "71";
      },
      "$.artifacts[0].bytes",
    ],
    [
      "unsafe integer bytes",
      (manifest) => {
        manifest.artifacts[0]!.bytes = Number.MAX_SAFE_INTEGER + 1;
      },
      "$.artifacts[0].bytes",
    ],
  ];
  for (const [, mutate, path] of cases) {
    const manifest = cloneManifest();
    mutate(manifest);
    const errors = validateSkillManifest(manifest, schema);
    expectPathError(errors, path);
    expectAllErrorsNamePaths(errors);
  }
});

test("capability identifiers are namespaced, versioned, unique, and disjoint", () => {
  const badIds = [
    "Bash",
    "agent-federation/tools.shell",
    "agent-federation/tools.shell@1.0",
    "agent-federation/tools.shell@1.0.0.0",
    "Agent-Federation/tools.shell@1.0.0",
    "agent-federation/Tools.shell@1.0.0",
  ];
  for (const badId of badIds) {
    const manifest = cloneManifest();
    manifest.declaredCapabilities.toolsRequired = [badId];
    const errors = validateSkillManifest(manifest, schema);
    expectPathError(errors, "$.declaredCapabilities.toolsRequired[0]");
  }

  const duplicate = cloneManifest();
  duplicate.declaredCapabilities.toolsRequired = [
    "agent-federation/network.http@1.0.0",
    "agent-federation/network.http@1.0.0",
  ];
  const duplicateErrors = validateSkillManifest(duplicate, schema);
  expect(
    duplicateErrors.some(
      (error) =>
        error.startsWith("$.declaredCapabilities.toolsRequired[1]:") &&
        error.includes("duplicate capability identifier"),
    ),
  ).toBe(true);

  const overlap = cloneManifest();
  overlap.declaredCapabilities.toolsRequired = ["agent-federation/filesystem.read@1.0.0"];
  overlap.declaredCapabilities.toolsForbidden = ["agent-federation/filesystem.read@1.0.0"];
  const overlapErrors = validateSkillManifest(overlap, schema);
  expect(
    overlapErrors.some(
      (error) =>
        error.startsWith("$.declaredCapabilities.toolsForbidden[0]:") &&
        error.includes("both required and forbidden") &&
        error.includes("$.declaredCapabilities.toolsRequired[0]"),
    ),
  ).toBe(true);
  expectAllErrorsNamePaths(overlapErrors);
});

test("unknown capability identifiers are reported for consumers", () => {
  const manifest = cloneManifest();
  manifest.declaredCapabilities.toolsRequired = [
    "agent-federation/tools.shell@1.0.0",
    "unknown.example/tools.custom@2.0.0",
  ];
  manifest.declaredCapabilities.toolsForbidden = ["unknown.example/tools.denied@1.0.0"];
  expect(findUnsupportedCapabilities(manifest, ["agent-federation/tools.shell@1.0.0"])).toEqual([
    '$.declaredCapabilities.toolsRequired[1]: unsupported capability identifier "unknown.example/tools.custom@2.0.0"; consumers must fail closed or report it unsupported',
    '$.declaredCapabilities.toolsForbidden[0]: unsupported capability identifier "unknown.example/tools.denied@1.0.0"; consumers must fail closed or report it unsupported',
  ]);
  expect(
    findUnsupportedCapabilities(manifest, [
      "agent-federation/tools.shell@1.0.0",
      "unknown.example/tools.custom@2.0.0",
      "unknown.example/tools.denied@1.0.0",
    ]),
  ).toEqual([]);
});

test("network egress mode and host-list combinations are consistent", () => {
  const invalidCombinations: Array<[string, string[], string]> = [
    ["none", ["example.com"], 'must be empty when mode is "none"'],
    ["allowlist", [], 'must contain at least one host when mode is "allowlist"'],
    ["unrestricted", ["example.com"], 'must be empty when mode is "unrestricted"'],
  ];
  for (const [mode, hosts, expected] of invalidCombinations) {
    const manifest = cloneManifest();
    manifest.declaredCapabilities.networkEgress = { mode, allowedHosts: hosts };
    const errors = validateSkillManifest(manifest, schema);
    expect(
      errors.some(
        (error) =>
          error.startsWith("$.declaredCapabilities.networkEgress.allowedHosts:") &&
          error.includes(expected),
      ),
    ).toBe(true);
  }

  const valid = cloneManifest();
  valid.declaredCapabilities.networkEgress = {
    mode: "allowlist",
    allowedHosts: ["api.example.com", "*.cdn.example.com"],
  };
  expect(validateSkillManifest(valid, schema)).toEqual([]);
});

test("network host entries reject malformed patterns and normalize duplicates", () => {
  const invalidEntries = [
    "",
    "https://example.com",
    "example.com:443",
    "example.com/path",
    "user@example.com",
    "example.com.",
    "example.com ",
    "*",
    "*.*.example.com",
    "api.*.example.com",
    "*.com",
    "*.localhost",
    "127.0.0.01",
    "127.1",
    "0x7f.0.0.1",
    "0177.0.0.1",
    "::1",
    "[::1]:443",
    "[not-ipv6]",
    "bad_host.example",
    "example..com",
    "-bad.example.com",
  ];
  for (const entry of invalidEntries) {
    const manifest = cloneManifest();
    manifest.declaredCapabilities.networkEgress = {
      mode: "allowlist",
      allowedHosts: [entry],
    };
    const errors = validateSkillManifest(manifest, schema);
    expectPathError(errors, "$.declaredCapabilities.networkEgress.allowedHosts[0]");
  }

  const normalizedCases: Array<[string, "hostname" | "wildcard" | "ipv4" | "ipv6", string]> = [
    ["API.Example.COM", "hostname", "api.example.com"],
    ["Bücher.example", "hostname", "xn--bcher-kva.example"],
    ["*.CDN.Example.com", "wildcard", "*.cdn.example.com"],
    ["127.0.0.1", "ipv4", "127.0.0.1"],
    ["[2001:0db8:0:0:0:0:0:1]", "ipv6", "[2001:db8::1]"],
    ["[::ffff:127.0.0.1]", "ipv6", "[::ffff:7f00:1]"],
    ["localhost", "hostname", "localhost"],
  ];
  for (const [entry, kind, value] of normalizedCases) {
    const result = normalizeHostPattern(entry);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.host.kind).toBe(kind);
      expect(result.host.value).toBe(value);
    }
  }

  const duplicateCases: Array<[string, string]> = [
    ["Example.COM", "example.com"],
    ["bücher.example", "xn--bcher-kva.example"],
    ["[2001:0db8::1]", "[2001:db8::1]"],
  ];
  for (const [first, second] of duplicateCases) {
    const manifest = cloneManifest();
    manifest.declaredCapabilities.networkEgress = {
      mode: "allowlist",
      allowedHosts: [first, second],
    };
    const errors = validateSkillManifest(manifest, schema);
    expect(
      errors.some(
        (error) =>
          error.startsWith("$.declaredCapabilities.networkEgress.allowedHosts[1]:") &&
          error.includes("duplicate host pattern after normalization"),
      ),
    ).toBe(true);
  }
});

test("network host matching follows exact, wildcard, and fail-closed semantics", () => {
  expect(matchesAllowedHost("api.example.com", ["*.example.com"])).toBe(true);
  expect(matchesAllowedHost("a.b.example.com", ["*.example.com"])).toBe(true);
  expect(matchesAllowedHost("API.Example.COM.", ["*.example.com"])).toBe(true);
  expect(matchesAllowedHost("example.com", ["*.example.com"])).toBe(false);
  expect(matchesAllowedHost("127.0.0.1", ["*.example.com"])).toBe(false);
  expect(matchesAllowedHost("192.0.2.10", ["192.0.2.10"])).toBe(true);
  expect(matchesAllowedHost("[2001:db8::1]", ["[2001:0db8::1]"])).toBe(true);
  expect(matchesAllowedHost("localhost", ["localhost"])).toBe(true);
  expect(matchesAllowedHost("api.localhost", ["*.localhost"])).toBe(false);
  expect(matchesAllowedHost("api.example.com", ["https://api.example.com"])).toBe(false);
  expect(matchesAllowedHost("api.example.com", ["api.example.com", "*.invalid..example"])).toBe(
    false,
  );

  expect(egressAllowsHost({ mode: "none", allowedHosts: [] }, "example.com")).toBe(false);
  expect(egressAllowsHost({ mode: "unrestricted", allowedHosts: [] }, "example.com")).toBe(true);
  expect(
    egressAllowsHost({ mode: "unrestricted", allowedHosts: ["example.com"] }, "example.com"),
  ).toBe(false);
  expect(
    egressAllowsHost({ mode: "allowlist", allowedHosts: ["api.example.com"] }, "api.example.com"),
  ).toBe(true);
  expect(
    egressAllowsHost({ mode: "allowlist", allowedHosts: ["api.example.com"] }, "other.example.com"),
  ).toBe(false);
  expect(egressAllowsHost({ mode: "allowlist", allowedHosts: [] }, "example.com")).toBe(false);
  expect(egressAllowsHost({ mode: "unknown", allowedHosts: [] }, "example.com")).toBe(false);
});

test("filesystem paths and environment variable names are validated", () => {
  const badRead = cloneManifest();
  badRead.declaredCapabilities.filesystemAccess.read = ["/absolute/path"];
  expectPathError(
    validateSkillManifest(badRead, schema),
    "$.declaredCapabilities.filesystemAccess.read[0]",
  );

  const duplicateRead = cloneManifest();
  duplicateRead.declaredCapabilities.filesystemAccess.read = ["config.json", "config.json"];
  const duplicateErrors = validateSkillManifest(duplicateRead, schema);
  expect(
    duplicateErrors.some(
      (error) =>
        error.startsWith("$.declaredCapabilities.filesystemAccess.read[1]:") &&
        error.includes("duplicate filesystem path"),
    ),
  ).toBe(true);

  const duplicateWrite = cloneManifest();
  duplicateWrite.declaredCapabilities.filesystemAccess.write = ["out/result.txt", "out/result.txt"];
  expectPathError(
    validateSkillManifest(duplicateWrite, schema),
    "$.declaredCapabilities.filesystemAccess.write[1]",
  );

  const badEnv = cloneManifest();
  badEnv.declaredCapabilities.envVarsRequired = ["1BAD"];
  expectPathError(
    validateSkillManifest(badEnv, schema),
    "$.declaredCapabilities.envVarsRequired[0]",
  );

  const duplicateEnv = cloneManifest();
  duplicateEnv.declaredCapabilities.envVarsRequired = ["EXAMPLE_API_BASE", "EXAMPLE_API_BASE"];
  const envErrors = validateSkillManifest(duplicateEnv, schema);
  expect(
    envErrors.some(
      (error) =>
        error.startsWith("$.declaredCapabilities.envVarsRequired[1]:") &&
        error.includes("duplicate environment variable"),
    ),
  ).toBe(true);
});

test("uiaIdentityVersion is a UIA model version reference, not a digest", () => {
  const invalidValues = [
    "sha256:0123456789abcdef",
    "UIA-CORE-001",
    "UIA-CORE-001@0.3",
    "UIA-CORE-002@0.3.3",
    "0.3.3",
    "uia-core-001@0.3.3",
  ];
  for (const value of invalidValues) {
    const manifest = cloneManifest();
    manifest.skill.uiaIdentityVersion = value;
    const errors = validateSkillManifest(manifest, schema);
    expectPathError(errors, "$.skill.uiaIdentityVersion");
  }

  const valid = cloneManifest();
  valid.skill.uiaIdentityVersion = "UIA-CORE-001@0.4.0";
  expect(validateSkillManifest(valid, schema)).toEqual([]);

  const badVersion = cloneManifest();
  badVersion.skill.version = ".invalid";
  expectPathError(validateSkillManifest(badVersion, schema), "$.skill.version");
});

test("strict manifest parsing rejects BOM, invalid UTF-8, and duplicate keys", () => {
  const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("{}")]);
  const bomResult = parseSkillManifestBytes(bom, "manifest.json");
  expect(bomResult.ok).toBe(false);
  expect(bomResult.errors.join("\n")).toContain("BOM");

  const invalidUtf8 = parseSkillManifestBytes(new Uint8Array([0xff, 0xfe, 0x7b, 0x7d]), "m.json");
  expect(invalidUtf8.ok).toBe(false);
  expect(invalidUtf8.errors.join("\n")).toContain("invalid UTF-8");

  const duplicateKeys = parseSkillManifestText('{"profile":"a","profile":"b"}', "m.json");
  expect(duplicateKeys.ok).toBe(false);
  expect(duplicateKeys.errors.join("\n")).toContain("duplicate object member name");

  const invalidJson = parseSkillManifestText("{", "m.json");
  expect(invalidJson.ok).toBe(false);
  expect(invalidJson.errors.join("\n")).toContain("invalid JSON");

  const validBytes = parseSkillManifestBytes(
    readFileSync(SKILL_MANIFEST_VALID_FIXTURE_PATH),
    "valid-readonly-skill.json",
  );
  expect(validBytes.ok).toBe(true);
});

test("skill-manifest.v0.1 is registered in compat-spec.json", () => {
  const compat = JSON.parse(readFileSync(COMPAT_SPEC_PATH, "utf8")) as Record<string, unknown>;
  expect(validateSkillManifestRegistration(compat)).toEqual([]);

  const missingRegistry = structuredClone(compat);
  delete missingRegistry.profiles;
  expect(
    validateSkillManifestRegistration(missingRegistry).some((error) =>
      error.includes("missing profiles registry"),
    ),
  ).toBe(true);

  const missingEntry = structuredClone(compat) as Record<string, Record<string, unknown>>;
  delete missingEntry.profiles![SKILL_MANIFEST_PROFILE];
  expect(
    validateSkillManifestRegistration(missingEntry).some((error) =>
      error.includes("missing profiles["),
    ),
  ).toBe(true);

  const wrongVersion = structuredClone(compat) as Record<string, Record<string, unknown>>;
  (wrongVersion.profiles![SKILL_MANIFEST_PROFILE] as Record<string, unknown>).version = "9.9.9";
  expect(
    validateSkillManifestRegistration(wrongVersion).some((error) =>
      error.includes("version must be"),
    ),
  ).toBe(true);

  expect(
    (compat.profiles as Record<string, Record<string, unknown>>)[SKILL_MANIFEST_PROFILE]!.schema,
  ).toBe(
    resolve(SKILL_MANIFEST_SCHEMA_PATH)
      .slice(root.length + 1)
      .replaceAll("\\", "/"),
  );
});

interface PackageFixture {
  dir: string;
  manifest: SkillManifest;
  content: Buffer;
}

function createPackage(): PackageFixture {
  const dir = mkdtempSync(join(tmpdir(), "skill-manifest-package-"));
  const content = Buffer.from("# Test skill\n", "utf8");
  writeFileSync(join(dir, "SKILL.md"), content);
  const manifest = cloneManifest();
  manifest.artifacts = [
    {
      path: "SKILL.md",
      role: "prompt-instruction",
      sha256: sha256(content),
      bytes: content.length,
    },
  ];
  manifest.skill.entrypoint = "SKILL.md";
  writeFileSync(join(dir, SKILL_MANIFEST_FILENAME), JSON.stringify(manifest, null, 2));
  return { dir, manifest, content };
}

test("package inventory verification accepts matching bytes and excludes the manifest", () => {
  const pkg = createPackage();
  try {
    expect(verifyArtifactInventory(pkg.manifest, pkg.dir)).toEqual([]);
    expect(validateSkillManifest(pkg.manifest, schema)).toEqual([]);
  } finally {
    rmSync(pkg.dir, { recursive: true, force: true });
  }
});

test("package inventory verification rejects missing, extra, duplicate, and mismatched files", () => {
  const missingPkg = createPackage();
  try {
    unlinkSync(join(missingPkg.dir, "SKILL.md"));
    const errors = verifyArtifactInventory(missingPkg.manifest, missingPkg.dir);
    expect(
      errors.some(
        (error) => error.startsWith("$.artifacts[0].path:") && error.includes("is missing"),
      ),
    ).toBe(true);
  } finally {
    rmSync(missingPkg.dir, { recursive: true, force: true });
  }

  const extraPkg = createPackage();
  try {
    writeFileSync(join(extraPkg.dir, "README.md"), "unlisted\n");
    const errors = verifyArtifactInventory(extraPkg.manifest, extraPkg.dir);
    expect(
      errors.some(
        (error) =>
          error.startsWith("$.artifacts:") && error.includes('unlisted package file "README.md"'),
      ),
    ).toBe(true);
  } finally {
    rmSync(extraPkg.dir, { recursive: true, force: true });
  }

  const mismatchPkg = createPackage();
  try {
    mismatchPkg.manifest.artifacts[0]!.bytes += 1;
    mismatchPkg.manifest.artifacts[0]!.sha256 = "0".repeat(64);
    const errors = verifyArtifactInventory(mismatchPkg.manifest, mismatchPkg.dir);
    expect(errors.some((error) => error.startsWith("$.artifacts[0].bytes:"))).toBe(true);
    expect(errors.some((error) => error.startsWith("$.artifacts[0].sha256:"))).toBe(true);
    expect(errors.some((error) => error.includes("SKILL.md"))).toBe(true);
  } finally {
    rmSync(mismatchPkg.dir, { recursive: true, force: true });
  }

  const duplicatePkg = createPackage();
  try {
    duplicatePkg.manifest.artifacts.push(structuredClone(duplicatePkg.manifest.artifacts[0]!));
    const errors = verifyArtifactInventory(duplicatePkg.manifest, duplicatePkg.dir);
    expect(
      errors.some(
        (error) =>
          error.startsWith("$.artifacts[1].path:") && error.includes("duplicate artifact path"),
      ),
    ).toBe(true);
  } finally {
    rmSync(duplicatePkg.dir, { recursive: true, force: true });
  }

  const selfPkg = createPackage();
  try {
    selfPkg.manifest.artifacts.push({
      path: SKILL_MANIFEST_FILENAME,
      role: "schema",
      sha256: "0".repeat(64),
      bytes: 0,
    });
    const errors = verifyArtifactInventory(selfPkg.manifest, selfPkg.dir);
    expect(
      errors.some(
        (error) =>
          error.startsWith("$.artifacts[1].path:") &&
          error.includes("must not be listed in its own inventory"),
      ),
    ).toBe(true);
  } finally {
    rmSync(selfPkg.dir, { recursive: true, force: true });
  }

  const noManifestPkg = createPackage();
  try {
    unlinkSync(join(noManifestPkg.dir, SKILL_MANIFEST_FILENAME));
    const errors = verifyArtifactInventory(noManifestPkg.manifest, noManifestPkg.dir);
    expect(
      errors.some((error) => error.includes("manifest file") && error.includes("missing")),
    ).toBe(true);
  } finally {
    rmSync(noManifestPkg.dir, { recursive: true, force: true });
  }
});

test("package inventory verification rejects symlinks and non-regular entries", () => {
  const symlinkArtifactPkg = createPackage();
  try {
    unlinkSync(join(symlinkArtifactPkg.dir, "SKILL.md"));
    symlinkSync("missing-target", join(symlinkArtifactPkg.dir, "SKILL.md"));
    const errors = verifyArtifactInventory(symlinkArtifactPkg.manifest, symlinkArtifactPkg.dir);
    expect(
      errors.some(
        (error) => error.startsWith("$.artifacts[0].path:") && error.includes("symbolic link"),
      ),
    ).toBe(true);
  } finally {
    rmSync(symlinkArtifactPkg.dir, { recursive: true, force: true });
  }

  const symlinkExtraPkg = createPackage();
  try {
    symlinkSync("SKILL.md", join(symlinkExtraPkg.dir, "extra-link"));
    const errors = verifyArtifactInventory(symlinkExtraPkg.manifest, symlinkExtraPkg.dir);
    expect(
      errors.some(
        (error) =>
          error.startsWith("$:") && error.includes('package entry "extra-link" is a symbolic link'),
      ),
    ).toBe(true);
  } finally {
    rmSync(symlinkExtraPkg.dir, { recursive: true, force: true });
  }

  const directoryArtifactPkg = createPackage();
  try {
    unlinkSync(join(directoryArtifactPkg.dir, "SKILL.md"));
    mkdirSync(join(directoryArtifactPkg.dir, "SKILL.md"));
    const errors = verifyArtifactInventory(directoryArtifactPkg.manifest, directoryArtifactPkg.dir);
    expect(
      errors.some(
        (error) =>
          error.startsWith("$.artifacts[0].path:") && error.includes("must be a regular file"),
      ),
    ).toBe(true);
  } finally {
    rmSync(directoryArtifactPkg.dir, { recursive: true, force: true });
  }
});
