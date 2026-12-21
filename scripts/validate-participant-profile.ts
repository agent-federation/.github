#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateJsonSchema, validateSchemaDocument } from "./validate-specs.js";

const ROOT = resolve(import.meta.dir, "..");

export const PROFILE_SCHEMA_PATH = resolve(ROOT, "specs/profile.schema.json");
export const PROFILE_FIXTURES_DIR = resolve(ROOT, "specs/profile/fixtures");
export const PROFILE_INVALID_FIXTURES_DIR = resolve(PROFILE_FIXTURES_DIR, "invalid");
export const PROFILE_KNOWN_ANSWERS_PATH = resolve(PROFILE_FIXTURES_DIR, "known-answers.json");
export const PROFILE_NEGATIVE_EXPECTATIONS_PATH = resolve(
  PROFILE_FIXTURES_DIR,
  "negative-expectations.json",
);
export const PROFILE_EXAMPLE_PATH = resolve(
  ROOT,
  "specs/examples/superagent-agent-federation.profile.json",
);

export const PROFILE_VERSION = "0.1.0";
export const PROFILE_URN_PREFIX = "urn:agent-federation:profile:sha256:";
export const PROFILE_MEDIA_TYPE = "application/json";
export const PROFILE_WELL_KNOWN_PATH = "/.well-known/agent-federation/profile.json";
export const PROFILE_MAX_BYTES = 16384;
export const PROFILE_MAX_DEPTH = 8;
export const PROFILE_FETCH_TIMEOUT_MS = 5000;

const PROFILE_URN_PATTERN = /^urn:agent-federation:profile:sha256:([0-9a-f]{64})$/;
const PEM_BLOCK_PATTERN =
  /-----BEGIN (?:[A-Z0-9]+ )*(?:PRIVATE KEY|PUBLIC KEY|CERTIFICATE|PGP PRIVATE KEY BLOCK)-----/;
const HOSTNAME_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Fields a profile must never carry. Names are compared after lower-casing and
 * removing punctuation so `participant_id` and `participantId` are both caught.
 */
export const FORBIDDEN_PROFILE_FIELDS = new Set([
  "acceptance",
  "acceptancestate",
  "accepted",
  "approval",
  "approved",
  "accesskey",
  "accesskeys",
  "apikey",
  "apikeys",
  "apisecret",
  "attestation",
  "attestations",
  "authority",
  "authorisation",
  "authorization",
  "bearer",
  "capabilitygrant",
  "clientsecret",
  "clientsecrets",
  "credential",
  "credentials",
  "did",
  "grant",
  "grants",
  "identity",
  "issuer",
  "issuers",
  "jwk",
  "jwks",
  "keymaterial",
  "keys",
  "passphrase",
  "passphrases",
  "password",
  "passwords",
  "permission",
  "permissions",
  "participantid",
  "privatekey",
  "privatekeys",
  "publickey",
  "publickeys",
  "secret",
  "secretkey",
  "secrets",
  "signature",
  "signatures",
  "token",
  "tokens",
  "trust",
  "trustscore",
  "verdict",
]);

let cachedSchema: unknown;

export function loadProfileSchema(): unknown {
  if (cachedSchema === undefined) {
    cachedSchema = JSON.parse(readFileSync(PROFILE_SCHEMA_PATH, "utf8")) as unknown;
  }
  return cachedSchema;
}

export function hasUnpairedSurrogate(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function serializeJcs(value: unknown, parentDepth: number, maxDepth: number): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") {
    if (hasUnpairedSurrogate(value)) {
      throw new Error("string contains an unpaired surrogate and is not JCS-safe");
    }
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("number must be finite for JCS canonicalization");
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const depth = parentDepth + 1;
    if (depth > maxDepth) {
      throw new Error(`document exceeds maximum nesting depth ${maxDepth}`);
    }
    for (let index = 0; index < value.length; index += 1) {
      if (!Object.hasOwn(value, index)) {
        throw new Error("sparse arrays are not JCS-safe");
      }
    }
    const items = value.map((item) => serializeJcs(item, depth, maxDepth));
    return `[${items.join(",")}]`;
  }
  if (isPlainObject(value)) {
    const depth = parentDepth + 1;
    if (depth > maxDepth) {
      throw new Error(`document exceeds maximum nesting depth ${maxDepth}`);
    }
    if (Object.getOwnPropertySymbols(value).length > 0) {
      throw new Error("objects with symbol keys are not JCS-safe");
    }
    // RFC 8785 orders property names by UTF-16 code units; JavaScript's default
    // string sort compares UTF-16 code units.
    const keys = Object.keys(value).sort();
    const members = keys.map((key) => {
      if (hasUnpairedSurrogate(key)) {
        throw new Error("object key contains an unpaired surrogate and is not JCS-safe");
      }
      return `${JSON.stringify(key)}:${serializeJcs(value[key], depth, maxDepth)}`;
    });
    return `{${members.join(",")}}`;
  }
  if (typeof value === "object" && value !== null) {
    throw new Error("only plain JSON objects are JCS-safe");
  }
  throw new Error(`unsupported value type ${typeof value} for JCS canonicalization`);
}

export interface JcsOptions {
  maxDepth?: number;
}

/**
 * RFC 8785 JSON Canonicalization Scheme serialization for a JSON value.
 * Object members are sorted by UTF-16 code units, numbers use ECMAScript
 * JSON.stringify serialization, and non-JCS-safe values are rejected.
 */
export function canonicalizeJcs(value: unknown, options: JcsOptions = {}): string {
  return serializeJcs(value, 0, options.maxDepth ?? PROFILE_MAX_DEPTH);
}

/**
 * Detects duplicate object member names in syntactically valid JSON text.
 * Duplicate names make the decoded value parser-dependent and break
 * deterministic canonicalization.
 */
export function findDuplicateJsonKey(text: string): string | undefined {
  interface Frame {
    type: "object" | "array";
    keys: Set<string>;
    expectKey: boolean;
  }
  const stack: Frame[] = [];
  let index = 0;
  while (index < text.length) {
    const character = text[index];
    if (character === '"') {
      const start = index;
      index += 1;
      while (index < text.length) {
        if (text[index] === "\\") index += 2;
        else if (text[index] === '"') {
          index += 1;
          break;
        } else index += 1;
      }
      const frame = stack[stack.length - 1];
      if (frame?.type === "object" && frame.expectKey) {
        let key: string;
        try {
          key = JSON.parse(text.slice(start, index)) as string;
        } catch {
          return "invalid JSON string key";
        }
        if (frame.keys.has(key)) return `duplicate object member name ${JSON.stringify(key)}`;
        frame.keys.add(key);
        frame.expectKey = false;
      }
      continue;
    }
    if (character === "{") {
      stack.push({ type: "object", keys: new Set(), expectKey: true });
      index += 1;
      continue;
    }
    if (character === "[") {
      stack.push({ type: "array", keys: new Set(), expectKey: false });
      index += 1;
      continue;
    }
    if (character === "}" || character === "]") {
      stack.pop();
      index += 1;
      continue;
    }
    if (character === ",") {
      const frame = stack[stack.length - 1];
      if (frame?.type === "object") frame.expectKey = true;
      index += 1;
      continue;
    }
    index += 1;
  }
  return undefined;
}

export interface ProfileDigest {
  canonical: string;
  sha256: string;
  urn: string;
}

export function hashProfile(document: unknown, options: JcsOptions = {}): ProfileDigest {
  const canonical = canonicalizeJcs(document, options);
  const sha256 = createHash("sha256").update(canonical, "utf8").digest("hex");
  return { canonical, sha256, urn: `${PROFILE_URN_PREFIX}${sha256}` };
}

export function parseProfileUrn(value: string): string | undefined {
  const match = PROFILE_URN_PATTERN.exec(value);
  return match?.[1];
}

export function isProfileUrn(value: string): boolean {
  return parseProfileUrn(value) !== undefined;
}

export function validateHomeDomain(homeDomain: string): string | undefined {
  if (typeof homeDomain !== "string" || homeDomain.length === 0) {
    return "home_domain must be a non-empty string";
  }
  if (homeDomain !== homeDomain.trim()) {
    return "home_domain must not have surrounding whitespace";
  }
  const normalized = homeDomain.toLowerCase();
  if (normalized.length > 253) return "home_domain is longer than 253 characters";
  if (normalized.endsWith(".")) return "home_domain must not end with a dot";
  if (!normalized.includes(".")) {
    return "home_domain must be a DNS name with at least two labels";
  }
  const labels = normalized.split(".");
  for (const label of labels) {
    if (!HOSTNAME_LABEL_PATTERN.test(label)) {
      return `home_domain contains an invalid DNS label ${JSON.stringify(label)}`;
    }
  }
  const last = labels[labels.length - 1] ?? "";
  if (/^[0-9]+$/.test(last)) {
    return "home_domain must be a DNS name, not an IP address";
  }
  let parsed: URL;
  try {
    parsed = new URL(`https://${normalized}/`);
  } catch {
    return "home_domain must be a valid DNS hostname";
  }
  if (parsed.hostname !== normalized) {
    return "home_domain must be a DNS name, not an IP address or alternate IPv4 notation";
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(parsed.hostname) || parsed.hostname.startsWith("[")) {
    return "home_domain must be a DNS name, not an IP address";
  }
  return undefined;
}

/**
 * Builds the fixed profile retrieval URL from a UIA ParticipantRecord
 * home_domain. Only a bare DNS hostname is accepted.
 */
export function profileRetrievalUrl(homeDomain: string): string {
  const error = validateHomeDomain(homeDomain);
  if (error) throw new Error(error);
  return `https://${homeDomain.toLowerCase()}${PROFILE_WELL_KNOWN_PATH}`;
}

export interface ParseStrictJsonResult {
  ok: boolean;
  value?: unknown;
  errors: string[];
}

export function parseStrictJson(text: string): ParseStrictJsonResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`invalid JSON: ${(error as Error).message}`] };
  }
  let duplicate: string | undefined;
  try {
    duplicate = findDuplicateJsonKey(text);
  } catch (error) {
    return { ok: false, errors: [`invalid JSON: ${(error as Error).message}`] };
  }
  if (duplicate) return { ok: false, errors: [duplicate] };
  return { ok: true, value, errors: [] };
}

function collectForbiddenContent(document: unknown, errors: string[]): void {
  const stack: Array<{ value: unknown; path: string }> = [{ value: document, path: "$" }];
  const seen = new WeakSet<object>();
  while (stack.length > 0) {
    const entry = stack.pop();
    if (!entry) continue;
    const { value, path } = entry;
    if (typeof value === "string") {
      if (PEM_BLOCK_PATTERN.test(value)) {
        errors.push(`${path}: embedded key or certificate material is forbidden`);
      }
      continue;
    }
    if (typeof value !== "object" || value === null) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    if (Array.isArray(value)) {
      for (let index = value.length - 1; index >= 0; index -= 1) {
        stack.push({ value: value[index], path: `${path}[${index}]` });
      }
      continue;
    }
    const object = value as Record<string, unknown>;
    for (const [key, child] of Object.entries(object)) {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (FORBIDDEN_PROFILE_FIELDS.has(normalized)) {
        errors.push(
          `${path}.${key}: forbidden field; a profile is a declaration and must not carry identity, keys, credentials, authority, or acceptance state`,
        );
      }
      stack.push({ value: child, path: `${path}.${key}` });
    }
  }
}

function validateProfileSemantics(document: unknown, errors: string[]): void {
  if (!isPlainObject(document)) return;

  const capabilities = document.capabilities;
  if (Array.isArray(capabilities)) {
    const ids = new Set<string>();
    for (const [index, capability] of capabilities.entries()) {
      if (!isPlainObject(capability) || typeof capability.id !== "string") continue;
      if (ids.has(capability.id)) {
        errors.push(
          `$.capabilities[${index}].id: duplicate capability id ${JSON.stringify(capability.id)}`,
        );
      }
      ids.add(capability.id);
    }
  }

  const interfaces = document.interfaces;
  if (Array.isArray(interfaces)) {
    const seen = new Set<string>();
    for (const [index, iface] of interfaces.entries()) {
      if (
        !isPlainObject(iface) ||
        typeof iface.protocol !== "string" ||
        typeof iface.endpoint !== "string"
      ) {
        continue;
      }
      const key = `${iface.protocol.toLowerCase()}\u0000${iface.endpoint}`;
      if (seen.has(key)) {
        errors.push(
          `$.interfaces[${index}]: duplicate interface ${JSON.stringify(iface.protocol)} ${JSON.stringify(iface.endpoint)}`,
        );
      }
      seen.add(key);
    }
  }

  const constraints = document.constraints;
  if (
    isPlainObject(constraints) &&
    typeof constraints.max_concurrency === "number" &&
    !Number.isSafeInteger(constraints.max_concurrency)
  ) {
    errors.push("$.constraints.max_concurrency: must be a safe integer");
  }
}

/**
 * Validates a decoded profile document: JCS safety and nesting depth,
 * forbidden declaration-boundary content, JSON Schema conformance, and
 * document-local semantic uniqueness constraints.
 */
export function validateProfileDocument(document: unknown): string[] {
  const errors: string[] = [];
  try {
    canonicalizeJcs(document);
  } catch (error) {
    errors.push((error as Error).message);
  }
  collectForbiddenContent(document, errors);
  let schema: unknown;
  try {
    schema = loadProfileSchema();
  } catch (error) {
    errors.push(`profile schema could not be loaded: ${(error as Error).message}`);
    return errors;
  }
  errors.push(...validateJsonSchema(schema, document));
  validateProfileSemantics(document, errors);
  return errors;
}

export interface ProfileValidationResult {
  valid: boolean;
  errors: string[];
  value?: unknown;
  canonical?: string;
  sha256?: string;
  urn?: string;
}

export function validateProfileText(text: string): ProfileValidationResult {
  if (text.charCodeAt(0) === 0xfeff) {
    return { valid: false, errors: ["profile document must not start with a UTF-8 BOM"] };
  }
  const byteLength = Buffer.byteLength(text, "utf8");
  if (byteLength > PROFILE_MAX_BYTES) {
    return {
      valid: false,
      errors: [
        `profile document size ${byteLength} bytes exceeds maximum size ${PROFILE_MAX_BYTES} bytes`,
      ],
    };
  }
  const parsed = parseStrictJson(text);
  if (!parsed.ok) return { valid: false, errors: parsed.errors };
  return validateProfileValue(parsed.value);
}

function validateProfileValue(value: unknown): ProfileValidationResult {
  const errors = validateProfileDocument(value);
  if (errors.length > 0) return { valid: false, errors, value };
  const digest = hashProfile(value);
  return {
    valid: true,
    errors: [],
    value,
    canonical: digest.canonical,
    sha256: digest.sha256,
    urn: digest.urn,
  };
}

export function validateProfileBytes(bytes: Uint8Array): ProfileValidationResult {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { valid: false, errors: ["profile document must not start with a UTF-8 BOM"] };
  }
  if (bytes.length > PROFILE_MAX_BYTES) {
    return {
      valid: false,
      errors: [
        `profile document size ${bytes.length} bytes exceeds maximum size ${PROFILE_MAX_BYTES} bytes`,
      ],
    };
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { valid: false, errors: ["profile document is not valid UTF-8"] };
  }
  return validateProfileText(text);
}

interface KnownAnswerEntry {
  id: string;
  file: string;
  canonical: string;
  sha256: string;
  urn: string;
}

interface KnownAnswersFile {
  profile_version: string;
  canonicalization: string;
  hash_algorithm: string;
  urn_prefix: string;
  fixtures: KnownAnswerEntry[];
}

interface NegativeExpectation {
  file: string;
  expect: string;
}

interface NegativeExpectationsFile {
  fixtures: NegativeExpectation[];
}

function readJsonFile<T>(path: string, label: string): T {
  if (!existsSync(path)) throw new Error(`${label} not found: ${path}`);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function checkSelfFixtures(): string[] {
  const errors: string[] = [];
  const schema = readJsonFile<unknown>(PROFILE_SCHEMA_PATH, "profile schema");
  errors.push(...validateSchemaDocument(schema).map((error) => `profile.schema.json: ${error}`));

  const known = readJsonFile<KnownAnswersFile>(PROFILE_KNOWN_ANSWERS_PATH, "known-answer fixtures");
  if (known.profile_version !== PROFILE_VERSION) {
    errors.push(
      `known-answers.json: profile_version ${String(known.profile_version)} != ${PROFILE_VERSION}`,
    );
  }
  if (known.canonicalization !== "RFC8785-JCS") {
    errors.push("known-answers.json: canonicalization must be RFC8785-JCS");
  }
  if (known.hash_algorithm !== "sha256") {
    errors.push("known-answers.json: hash_algorithm must be sha256");
  }
  if (known.urn_prefix !== PROFILE_URN_PREFIX) {
    errors.push("known-answers.json: urn_prefix must match the profile URN prefix");
  }
  if (!Array.isArray(known.fixtures) || known.fixtures.length === 0) {
    errors.push("known-answers.json: fixtures must be a non-empty array");
    return errors;
  }
  const knownFiles = new Set<string>();
  for (const fixture of known.fixtures) {
    knownFiles.add(fixture.file);
    const path = resolve(ROOT, fixture.file);
    if (!existsSync(path)) {
      errors.push(`known-answers.json: fixture ${fixture.file} does not exist`);
      continue;
    }
    const result = validateProfileBytes(readFileSync(path));
    if (!result.valid) {
      errors.push(...result.errors.map((error) => `${fixture.file}: ${error}`));
      continue;
    }
    if (result.canonical !== fixture.canonical) {
      errors.push(`known-answers.json: ${fixture.id} canonical form mismatch`);
    }
    if (result.sha256 !== fixture.sha256) {
      errors.push(`known-answers.json: ${fixture.id} sha256 mismatch`);
    }
    if (result.urn !== fixture.urn) {
      errors.push(`known-answers.json: ${fixture.id} urn mismatch`);
    }
    if (fixture.urn !== `${PROFILE_URN_PREFIX}${fixture.sha256}`) {
      errors.push(`known-answers.json: ${fixture.id} urn does not match sha256`);
    }
    const handChecked = createHash("sha256")
      .update(Buffer.from(fixture.canonical, "utf8"))
      .digest("hex");
    if (handChecked !== fixture.sha256) {
      errors.push(`known-answers.json: ${fixture.id} sha256 does not match canonical bytes`);
    }
  }

  for (const requiredFile of [
    "specs/profile/fixtures/minimal.json",
    "specs/profile/fixtures/it-start.json",
    "specs/examples/superagent-agent-federation.profile.json",
  ]) {
    if (!knownFiles.has(requiredFile)) {
      errors.push(`known-answers.json: missing required known-answer fixture ${requiredFile}`);
    }
  }
  if (!existsSync(PROFILE_EXAMPLE_PATH)) {
    errors.push(`example profile not found: ${PROFILE_EXAMPLE_PATH}`);
  }

  const negative = readJsonFile<NegativeExpectationsFile>(
    PROFILE_NEGATIVE_EXPECTATIONS_PATH,
    "negative fixture expectations",
  );
  if (!Array.isArray(negative.fixtures) || negative.fixtures.length === 0) {
    errors.push("negative-expectations.json: fixtures must be a non-empty array");
    return errors;
  }
  const listed = new Set<string>();
  for (const expectation of negative.fixtures) {
    listed.add(expectation.file);
    const path = resolve(PROFILE_INVALID_FIXTURES_DIR, expectation.file);
    if (!existsSync(path)) {
      errors.push(`negative-expectations.json: fixture ${expectation.file} does not exist`);
      continue;
    }
    const result = validateProfileBytes(readFileSync(path));
    if (result.valid) {
      errors.push(`invalid fixture ${expectation.file} was accepted`);
      continue;
    }
    if (!result.errors.some((error) => error.includes(expectation.expect))) {
      errors.push(
        `invalid fixture ${expectation.file} did not fail with expected message ${JSON.stringify(expectation.expect)}; got: ${result.errors.join("; ")}`,
      );
    }
  }
  if (existsSync(PROFILE_INVALID_FIXTURES_DIR)) {
    for (const name of readdirSync(PROFILE_INVALID_FIXTURES_DIR).sort()) {
      if (!name.endsWith(".json")) continue;
      if (!listed.has(name)) {
        errors.push(`negative fixture ${name} is not listed in negative-expectations.json`);
      }
    }
  }
  return errors;
}

function printUsage(): void {
  console.log(`Usage:
  bun scripts/validate-participant-profile.ts
      Validate the schema, known-answer fixtures, example, and negative fixtures.
  bun scripts/validate-participant-profile.ts [--hash] <file>...
      Validate profile files and print their URNs (with --hash, print only the URN).`);
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printUsage();
    return;
  }
  const hashOnly = args.includes("--hash");
  const files = args.filter((arg) => arg !== "--hash");
  if (files.length === 0) {
    if (hashOnly) {
      console.error("validate-participant-profile: --hash requires at least one file");
      process.exit(1);
    }
    const errors = checkSelfFixtures();
    if (errors.length > 0) {
      for (const error of errors) console.error(`validate-participant-profile: ${error}`);
      process.exit(1);
    }
    console.log("validate-participant-profile: OK");
    return;
  }

  let failed = false;
  for (const file of files) {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) {
      console.error(`validate-participant-profile: file not found: ${file}`);
      failed = true;
      continue;
    }
    const result = validateProfileBytes(readFileSync(path));
    if (!result.valid) {
      for (const error of result.errors)
        console.error(`validate-participant-profile: ${file}: ${error}`);
      failed = true;
      continue;
    }
    if (hashOnly) console.log(result.urn);
    else console.log(`valid: ${file} ${result.urn}`);
  }
  if (failed) process.exit(1);
}

if (import.meta.main) main();
