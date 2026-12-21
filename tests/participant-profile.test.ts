import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "bun:test";
import {
  canonicalizeJcs,
  findDuplicateJsonKey,
  hashProfile,
  isProfileUrn,
  parseProfileUrn,
  parseStrictJson,
  profileRetrievalUrl,
  PROFILE_MAX_BYTES,
  PROFILE_URN_PREFIX,
  PROFILE_WELL_KNOWN_PATH,
  validateHomeDomain,
  validateProfileBytes,
  validateProfileDocument,
  validateProfileText,
} from "../scripts/validate-participant-profile.js";
import { validateSchemaDocument } from "../scripts/validate-specs.js";

const root = resolve(import.meta.dir, "..");

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(resolve(root, path), "utf8"));
}

test("published profile schema document is valid", () => {
  const schema = readJson("specs/profile.schema.json");
  expect(validateSchemaDocument(schema)).toEqual([]);
});

test("minimal, full it-start and example profiles validate and hash", () => {
  const minimal = validateProfileBytes(
    readFileSync(resolve(root, "specs/profile/fixtures/minimal.json")),
  );
  expect(minimal.valid).toBe(true);
  expect(minimal.canonical).toBe(
    '{"capabilities":[],"constraints":{},"interfaces":[],"profile_version":"0.1.0","role":"worker"}',
  );
  expect(minimal.sha256).toBe("0254711ef2e041a83b99cde262cd4d9f5d86251c268dee04877abda823ff5b78");
  expect(minimal.urn).toBe(`${PROFILE_URN_PREFIX}${minimal.sha256}`);

  for (const path of [
    "specs/profile/fixtures/it-start.json",
    "specs/examples/superagent-agent-federation.profile.json",
  ]) {
    const result = validateProfileBytes(readFileSync(resolve(root, path)));
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.urn).toBe(`${PROFILE_URN_PREFIX}${result.sha256}`);
  }
});

test("known-answer fixtures reproduce canonical form, digest and URN", () => {
  const known = readJson("specs/profile/fixtures/known-answers.json") as {
    profile_version: string;
    canonicalization: string;
    hash_algorithm: string;
    urn_prefix: string;
    fixtures: Array<{
      id: string;
      file: string;
      canonical: string;
      sha256: string;
      urn: string;
    }>;
  };
  expect(known.profile_version).toBe("0.1.0");
  expect(known.canonicalization).toBe("RFC8785-JCS");
  expect(known.hash_algorithm).toBe("sha256");
  expect(known.urn_prefix).toBe(PROFILE_URN_PREFIX);
  expect(known.fixtures.length).toBeGreaterThanOrEqual(2);

  for (const fixture of known.fixtures) {
    const document = readJson(fixture.file);
    const digest = hashProfile(document);
    expect(digest.canonical).toBe(fixture.canonical);
    expect(digest.sha256).toBe(fixture.sha256);
    expect(digest.urn).toBe(fixture.urn);
    expect(digest.urn).toBe(`${PROFILE_URN_PREFIX}${fixture.sha256}`);
    const independent = createHash("sha256")
      .update(Buffer.from(fixture.canonical, "utf8"))
      .digest("hex");
    expect(independent).toBe(fixture.sha256);
  }
});

test("JCS canonicalization is order-independent and uses RFC 8785 sorting", () => {
  const left = {
    b: 1,
    a: { z: true, y: [null, 2, "x"] },
  };
  const right = {
    a: { y: [null, 2, "x"], z: true },
    b: 1,
  };
  expect(canonicalizeJcs(left)).toBe('{"a":{"y":[null,2,"x"],"z":true},"b":1}');
  expect(canonicalizeJcs(left)).toBe(canonicalizeJcs(right));
  expect(hashProfile(left).urn).toBe(hashProfile(right).urn);

  // RFC 8785 sorts property names by UTF-16 code units: the emoji's high
  // surrogate (0xD83D) sorts before U+FFFD (0xFFFD), unlike code-point order.
  const unicodeKeys = { "\ufffd": 2, "😀": 1 };
  expect(canonicalizeJcs(unicodeKeys)).toBe('{"😀":1,"\ufffd":2}');
});

test("JCS string and number serialization follows ECMAScript JSON.stringify", () => {
  expect(canonicalizeJcs({ b: '\u0001\n"\\', a: "€" })).toBe('{"a":"€","b":"\\u0001\\n\\"\\\\"}');
  expect(canonicalizeJcs([1e21, 1e-7, -0, 4.5, 0.000001])).toBe("[1e+21,1e-7,0,4.5,0.000001]");
});

test("matches the externally sourced RFC 8785 canonicalization vector", () => {
  // RFC 8785 Sections 3.2.2-3.2.4: input object, canonical form and UTF-8 hex bytes.
  const input = JSON.parse(String.raw`{
    "numbers": [333333333.33333329, 1E30, 4.50,
                2e-3, 0.000000000000000000000000001],
    "string": "\u20ac$\u000F\u000aA'\u0042\u0022\u005c\\\"\/",
    "literals": [null, true, false]
  }`);
  const expectedHex =
    "7b 22 6c 69 74 65 72 61 6c 73 22 3a 5b 6e 75 6c 6c 2c 74 72 75 65 2c 66 61 6c 73 65 5d 2c 22 6e 75 6d 62 65 72 73 22 3a 5b 33 33 33 33 33 33 33 33 33 2e 33 33 33 33 33 33 33 2c 31 65 2b 33 30 2c 34 2e 35 2c 30 2e 30 30 32 2c 31 65 2d 32 37 5d 2c 22 73 74 72 69 6e 67 22 3a 22 e2 82 ac 24 5c 75 30 30 30 66 5c 6e 41 27 42 5c 22 5c 5c 5c 5c 5c 22 2f 22 7d";
  const expectedCanonical = Buffer.from(expectedHex.replaceAll(" ", ""), "hex").toString("utf8");
  const canonical = canonicalizeJcs(input);
  expect(canonical).toBe(expectedCanonical);
  expect(Buffer.from(canonical, "utf8").toString("hex").match(/../g)?.join(" ")).toBe(expectedHex);
  expect(hashProfile(input).sha256).toBe(
    "2d5e01a318d0f0879ab568c4be289c8b1f64ef8921a53c6277d5e069978baacb",
  );

  // RFC 8785 Section 3.2.3 property-sorting sample.
  const sortingInput = {
    "\u20ac": "Euro Sign",
    "\r": "Carriage Return",
    "\ufb33": "Hebrew Letter Dalet With Dagesh",
    "1": "One",
    "\ud83d\ude00": "Emoji: Grinning Face",
    "\u0080": "Control",
    "\u00f6": "Latin Small Letter O With Diaeresis",
  };
  const sortingCanonical = canonicalizeJcs(sortingInput);
  let previousIndex = -1;
  for (const value of [
    "Carriage Return",
    "One",
    "Control",
    "Latin Small Letter O With Diaeresis",
    "Euro Sign",
    "Emoji: Grinning Face",
    "Hebrew Letter Dalet With Dagesh",
  ]) {
    const index = sortingCanonical.indexOf(JSON.stringify(value));
    expect(index).toBeGreaterThan(previousIndex);
    previousIndex = index;
  }
});

test("JCS rejects non-JCS-safe values", () => {
  expect(() => canonicalizeJcs({ a: "\ud800" })).toThrow(/unpaired surrogate/);
  expect(() => canonicalizeJcs({ a: Number.POSITIVE_INFINITY })).toThrow(/finite/);
  expect(() => canonicalizeJcs({ a: Number.NaN })).toThrow(/finite/);
  expect(() => canonicalizeJcs({ a: undefined })).toThrow(/unsupported value type/);
  expect(() => canonicalizeJcs({ a: () => undefined })).toThrow(/unsupported value type/);
  expect(() => canonicalizeJcs(new Date())).toThrow(/plain JSON objects/);
  const sparse: unknown[] = [];
  sparse[1] = "x";
  expect(() => canonicalizeJcs(sparse)).toThrow(/sparse arrays/);
  expect(() => canonicalizeJcs({ a: {} }, { maxDepth: 1 })).toThrow(/maximum nesting depth/);
  const withSymbol = { a: 1 };
  (withSymbol as Record<symbol, unknown>)[Symbol("hidden")] = 2;
  expect(() => canonicalizeJcs(withSymbol)).toThrow(/symbol keys/);
});

test("duplicate JSON keys and strict parsing are rejected", () => {
  expect(findDuplicateJsonKey('{"a":1,"a":2}')).toContain("duplicate object member name");
  expect(findDuplicateJsonKey('{"a":{"b":1,"b":2}}')).toContain("duplicate object member name");
  expect(findDuplicateJsonKey('{"a":[1,2],"b":{"c":3}}')).toBeUndefined();

  const duplicate = parseStrictJson(
    '{"profile_version":"0.1.0","role":"worker","role":"gateway","capabilities":[],"interfaces":[],"constraints":{}}',
  );
  expect(duplicate.ok).toBe(false);
  expect(duplicate.errors.some((error) => error.includes("duplicate object member name"))).toBe(
    true,
  );

  const invalid = parseStrictJson("{");
  expect(invalid.ok).toBe(false);
  expect(invalid.errors.some((error) => error.includes("invalid JSON"))).toBe(true);
});

test("malformed escaped object keys fail through the structured CLI path", () => {
  const fixture = resolve(root, "specs/profile/fixtures/invalid/malformed-escape-key.json");
  const parsed = validateProfileBytes(readFileSync(fixture));
  expect(parsed.valid).toBe(false);
  expect(parsed.errors.some((error) => error.includes("invalid JSON"))).toBe(true);

  const cli = Bun.spawnSync(
    [
      "bun",
      "scripts/validate-participant-profile.ts",
      "specs/profile/fixtures/invalid/malformed-escape-key.json",
    ],
    { cwd: root, stdout: "pipe", stderr: "pipe" },
  );
  expect(cli.exitCode).toBe(1);
  const stderr = new TextDecoder().decode(cli.stderr);
  expect(stderr).toContain("validate-participant-profile:");
  expect(stderr).toContain("invalid JSON");
  expect(stderr).not.toContain("SyntaxError");
});

test("profile validation rejects unknown fields and declaration-boundary content", () => {
  const base = {
    profile_version: "0.1.0",
    role: "worker",
    capabilities: [],
    interfaces: [],
    constraints: {},
  };
  expect(validateProfileDocument(base)).toEqual([]);

  const unknown = { ...base, unexpected: true };
  expect(validateProfileDocument(unknown)).toContain(
    "$: additional property unexpected is not allowed",
  );

  const wrongVersion = { ...base, profile_version: "0.2.0" };
  expect(
    validateProfileDocument(wrongVersion).some((error) =>
      error.includes('expected constant "0.1.0"'),
    ),
  ).toBe(true);

  for (const field of ["participant_id", "public_key", "credentials", "authority", "acceptance"]) {
    const errors = validateProfileDocument({ ...base, [field]: "value" });
    expect(errors.some((error) => error.includes(`$.${field}: forbidden field`))).toBe(true);
  }

  const embeddedKey = {
    ...base,
    description: "-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----",
  };
  expect(
    validateProfileDocument(embeddedKey).some((error) =>
      error.includes("embedded key or certificate material"),
    ),
  ).toBe(true);

  const duplicateCapabilities = {
    ...base,
    capabilities: [
      { id: "a", description: "one" },
      { id: "a", description: "two" },
    ],
  };
  expect(
    validateProfileDocument(duplicateCapabilities).some((error) =>
      error.includes("duplicate capability id"),
    ),
  ).toBe(true);

  const duplicateInterfaces = {
    ...base,
    interfaces: [
      { protocol: "MCP", endpoint: "https://example.com/mcp" },
      { protocol: "mcp", endpoint: "https://example.com/mcp" },
    ],
  };
  expect(
    validateProfileDocument(duplicateInterfaces).some((error) =>
      error.includes("duplicate interface"),
    ),
  ).toBe(true);
});

test("profile validation rejects schema violations", () => {
  const base = {
    profile_version: "0.1.0",
    role: "worker",
    capabilities: [],
    interfaces: [],
    constraints: {},
  };
  expect(validateProfileDocument({ ...base, role: "unknown" }).length).toBeGreaterThan(0);
  expect(
    validateProfileDocument({ ...base, constraints: { max_concurrency: -1 } }).length,
  ).toBeGreaterThan(0);
  expect(
    validateProfileDocument({ ...base, constraints: { data_classes: ["a", "a"] } }).length,
  ).toBeGreaterThan(0);
  expect(
    validateProfileDocument({
      ...base,
      interfaces: [{ protocol: "HTTP", endpoint: "ftp://example.com" }],
    }).length,
  ).toBeGreaterThan(0);
  expect(
    validateProfileDocument({
      ...base,
      capabilities: [{ id: "Bad Id", description: "x" }],
    }).length,
  ).toBeGreaterThan(0);
});

test("size, depth and UTF-8 limits are enforced", () => {
  const oversized = validateProfileBytes(
    readFileSync(resolve(root, "specs/profile/fixtures/invalid/oversized.json")),
  );
  expect(oversized.valid).toBe(false);
  expect(oversized.errors.some((error) => error.includes("exceeds maximum size"))).toBe(true);
  expect(PROFILE_MAX_BYTES).toBe(16384);

  const invalidUtf8 = validateProfileBytes(new Uint8Array([0xff, 0xfe, 0xfd]));
  expect(invalidUtf8.valid).toBe(false);
  expect(invalidUtf8.errors.some((error) => error.includes("not valid UTF-8"))).toBe(true);

  const deep = {
    profile_version: "0.1.0",
    role: "worker",
    capabilities: [],
    interfaces: [],
    constraints: {},
  };
  expect(validateProfileDocument(deep)).toEqual([]);
  expect(() => canonicalizeJcs(deep, { maxDepth: 2 })).not.toThrow();
  expect(() => canonicalizeJcs({ a: { b: {} } }, { maxDepth: 2 })).toThrow(/maximum nesting depth/);

  const text = JSON.stringify(deep);
  expect(validateProfileText(text).valid).toBe(true);
});

test("negative fixtures are rejected for their intended reasons", () => {
  const expectations = readJson("specs/profile/fixtures/negative-expectations.json") as {
    fixtures: Array<{ file: string; expect: string }>;
  };
  const listed = new Set(expectations.fixtures.map((entry) => entry.file));
  for (const name of readdirSync(resolve(root, "specs/profile/fixtures/invalid")).sort()) {
    if (name.endsWith(".json")) expect(listed.has(name)).toBe(true);
  }
  for (const expectation of expectations.fixtures) {
    const result = validateProfileBytes(
      readFileSync(resolve(root, "specs/profile/fixtures/invalid", expectation.file)),
    );
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.includes(expectation.expect))).toBe(true);
  }
});

test("profile URNs use lowercase sha256 hex and reject other forms", () => {
  const hex = "a".repeat(64);
  expect(parseProfileUrn(`${PROFILE_URN_PREFIX}${hex}`)).toBe(hex);
  expect(isProfileUrn(`${PROFILE_URN_PREFIX}${hex}`)).toBe(true);
  expect(isProfileUrn(`${PROFILE_URN_PREFIX}${hex.toUpperCase()}`)).toBe(false);
  expect(isProfileUrn(`urn:agent-federation:profile:sha256:${"a".repeat(63)}`)).toBe(false);
  expect(isProfileUrn(`urn:agent-federation:profile:sha512:${"a".repeat(64)}`)).toBe(false);
  expect(isProfileUrn("https://example.com/profile.json")).toBe(false);
});

test("retrieval URL uses the fixed well-known path and validates home_domain", () => {
  expect(PROFILE_WELL_KNOWN_PATH).toBe("/.well-known/agent-federation/profile.json");
  expect(profileRetrievalUrl("staging.example.com")).toBe(
    "https://staging.example.com/.well-known/agent-federation/profile.json",
  );
  expect(profileRetrievalUrl("STAGING.Example.COM")).toBe(
    "https://staging.example.com/.well-known/agent-federation/profile.json",
  );
  expect(validateHomeDomain("example.com")).toBeUndefined();
  for (const invalid of [
    "",
    "localhost",
    "127.0.0.1",
    "127.0.0x1",
    "0x7f.0.0.1",
    "0177.0.0.1",
    "foo.0x1",
    "https://example.com",
    "example.com/path",
    "example.com:443",
    "user@example.com",
    "example.com.",
    " example.com",
  ]) {
    expect(validateHomeDomain(invalid)).toBeString();
    expect(() => profileRetrievalUrl(invalid)).toThrow();
  }
});

test("boundary cases and hardening nits", () => {
  const base = {
    profile_version: "0.1.0",
    role: "worker",
    capabilities: [],
    interfaces: [],
    constraints: {},
  };

  // Exact raw-byte size boundary: 16,384 accepted, 16,385 rejected.
  const overhead = Buffer.byteLength(JSON.stringify({ ...base, description: "" }), "utf8");
  const exact = JSON.stringify({
    ...base,
    description: "x".repeat(PROFILE_MAX_BYTES - overhead),
  });
  expect(Buffer.byteLength(exact, "utf8")).toBe(PROFILE_MAX_BYTES);
  expect(validateProfileText(exact).valid).toBe(true);
  const over = `${exact.slice(0, -1)} }`;
  expect(Buffer.byteLength(over, "utf8")).toBe(PROFILE_MAX_BYTES + 1);
  expect(
    validateProfileText(over).errors.some((error) => error.includes("exceeds maximum size")),
  ).toBe(true);

  // Nesting depth boundary: depth 8 accepted, depth 9 rejected.
  let depth8: unknown = 1;
  for (let index = 0; index < 8; index += 1) depth8 = { a: depth8 };
  expect(() => canonicalizeJcs(depth8)).not.toThrow();
  let depth9: unknown = 1;
  for (let index = 0; index < 9; index += 1) depth9 = { a: depth9 };
  expect(() => canonicalizeJcs(depth9)).toThrow(/maximum nesting depth/);

  // Escape-equivalent duplicate object member names are duplicates.
  const escapedDuplicate = '{"a":1,"\\u0061":2}';
  expect(findDuplicateJsonKey(escapedDuplicate)).toContain("duplicate object member name");
  expect(parseStrictJson(escapedDuplicate).ok).toBe(false);

  // Prototype-related keys are rejected by the closed schema without pollution.
  const proto = validateProfileText(
    '{"profile_version":"0.1.0","role":"worker","capabilities":[],"interfaces":[],"constraints":{},"__proto__":{"polluted":true}}',
  );
  expect(proto.valid).toBe(false);
  expect(proto.errors.some((error) => error.includes("additional property __proto__"))).toBe(true);
  expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  const constructorKey = validateProfileText(
    '{"profile_version":"0.1.0","role":"worker","capabilities":[],"interfaces":[],"constraints":{},"constructor":{"x":1}}',
  );
  expect(constructorKey.valid).toBe(false);

  // Leading UTF-8 BOM is rejected consistently by the bytes and text entry points.
  const bomDocument = new TextEncoder().encode(JSON.stringify(base));
  const bomBytes = new Uint8Array([0xef, 0xbb, 0xbf, ...bomDocument]);
  expect(validateProfileBytes(bomBytes).errors.some((error) => error.includes("UTF-8 BOM"))).toBe(
    true,
  );
  expect(
    validateProfileText(`\ufeff${JSON.stringify(base)}`).errors.some((error) =>
      error.includes("UTF-8 BOM"),
    ),
  ).toBe(true);

  // PEM detection targets key/certificate labels, not arbitrary BEGIN markers.
  expect(
    validateProfileDocument({
      ...base,
      description: "-----BEGIN MESSAGE-----\nhello\n-----END MESSAGE-----",
    }),
  ).toEqual([]);
  expect(
    validateProfileDocument({
      ...base,
      description: "-----BEGIN ENCRYPTED PRIVATE KEY-----\nx\n-----END ENCRYPTED PRIVATE KEY-----",
    }).some((error) => error.includes("embedded key or certificate material")),
  ).toBe(true);

  // Credential-bearing field names are rejected as forbidden fields.
  for (const field of ["token", "password", "api_key", "passphrase", "bearer"]) {
    const errors = validateProfileDocument({ ...base, [field]: "value" });
    expect(errors.some((error) => error.includes(`$.${field}: forbidden field`))).toBe(true);
  }
});
