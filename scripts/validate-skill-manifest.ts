#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { isIPv4, isIPv6 } from "node:net";
import { join, relative, resolve, sep } from "node:path";
import { domainToASCII } from "node:url";
import { hasUnpairedSurrogate, parseStrictJson } from "./validate-participant-profile.js";
import {
  SUPPORTED_SCHEMA_DIALECT,
  validateJsonSchema,
  validateSchemaDocument,
} from "./validate-specs.js";

const ROOT = resolve(import.meta.dir, "..");

export const SKILL_MANIFEST_PROFILE = "skill-manifest.v0.1";
export const SKILL_MANIFEST_VERSION = "0.1.0";
export const SKILL_MANIFEST_DIALECT = SUPPORTED_SCHEMA_DIALECT;
export const SKILL_MANIFEST_FILENAME = "skill-manifest.json";
export const SKILL_MANIFEST_SCHEMA_PATH = resolve(
  ROOT,
  "specs/profiles/skill-manifest.v0.1.schema.json",
);
export const SKILL_MANIFEST_DOC_PATH = resolve(ROOT, "docs/profiles/skill-manifest-v0.1.md");
export const SKILL_MANIFEST_FIXTURES_DIR = resolve(ROOT, "specs/examples/skills");
export const SKILL_MANIFEST_VALID_FIXTURE_PATH = resolve(
  SKILL_MANIFEST_FIXTURES_DIR,
  "valid-readonly-skill.json",
);
export const SKILL_MANIFEST_NETWORK_FIXTURE_PATH = resolve(
  SKILL_MANIFEST_FIXTURES_DIR,
  "unverified-network-skill.json",
);
export const SKILL_MANIFEST_INVALID_FIXTURE_PATH = resolve(
  SKILL_MANIFEST_FIXTURES_DIR,
  "invalid-contradictory-skill.json",
);
export const COMPAT_SPEC_PATH = resolve(ROOT, "compat-spec.json");

export const MAX_PATH_LENGTH = 512;
export const MAX_SKILL_ID_LENGTH = 256;
export const MAX_SKILL_VERSION_LENGTH = 128;
export const MAX_HOST_LENGTH = 253;

const CAPABILITY_PATTERN =
  /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*\/[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*@(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)$/;
const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PATH_SCHEME_OR_DRIVE = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const DRIVE_PREFIX = /^[A-Za-z]:/;
const HOST_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const IPV4_CANONICAL_PATTERN =
  /^(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])(?:\.(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])){3}$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f)) return true;
  }
  return false;
}

let cachedSchema: unknown;

export function loadSkillManifestSchema(): unknown {
  if (cachedSchema === undefined) {
    cachedSchema = JSON.parse(readFileSync(SKILL_MANIFEST_SCHEMA_PATH, "utf8")) as unknown;
  }
  return cachedSchema;
}

/** Strict UTF-8 JSON parsing for manifest bytes (no BOM, duplicate keys rejected). */
export type SkillManifestParseResult =
  | { ok: true; value: unknown; errors: string[] }
  | { ok: false; errors: string[] };

export function parseSkillManifestText(text: string, label = "manifest"): SkillManifestParseResult {
  if (text.startsWith("\ufeff")) {
    return { ok: false, errors: [`${label}: UTF-8 BOM is not allowed`] };
  }
  const parsed = parseStrictJson(text);
  if (!parsed.ok) {
    return { ok: false, errors: parsed.errors.map((error) => `${label}: ${error}`) };
  }
  return { ok: true, value: parsed.value as unknown, errors: [] };
}

export function parseSkillManifestBytes(
  bytes: Uint8Array,
  label = "manifest",
): SkillManifestParseResult {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { ok: false, errors: [`${label}: UTF-8 BOM is not allowed`] };
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, errors: [`${label}: invalid UTF-8`] };
  }
  return parseSkillManifestText(text, label);
}

/**
 * Canonical package-relative path grammar. Inputs are rejected rather than
 * normalized. Returns an error reason without a JSON path prefix.
 */
export function canonicalPathError(value: unknown): string | undefined {
  if (typeof value !== "string") return "path must be a string";
  if (value.length === 0) return "path must be non-empty";
  if (Array.from(value).length > MAX_PATH_LENGTH) {
    return `path must be at most ${MAX_PATH_LENGTH} characters`;
  }
  if (hasUnpairedSurrogate(value)) {
    return "path must be well-formed Unicode without unpaired surrogates";
  }
  if (value.normalize("NFC") !== value) return "path must be Unicode NFC";
  if (hasControlCharacter(value)) return "path must not contain control characters";
  if (value.includes("\\")) return "path must use / separators and must not contain backslash";
  if (value.startsWith("/")) return "path must be relative, not absolute";
  if (value.endsWith("/")) return "path must not end with /";
  if (DRIVE_PREFIX.test(value)) return "path must not have a drive prefix";
  if (PATH_SCHEME_OR_DRIVE.test(value)) return "path must not have a URI scheme";
  const segments = value.split("/");
  if (segments.some((segment) => segment.length === 0)) {
    return "path must not contain empty segments";
  }
  if (segments.some((segment) => segment === "." || segment === "..")) {
    return "path must not contain . or .. segments";
  }
  let percentIndex = value.indexOf("%");
  while (percentIndex !== -1) {
    const hex = value.slice(percentIndex + 1, percentIndex + 3);
    if (!/^[0-9A-Fa-f]{2}$/.test(hex)) return "path contains malformed percent-encoding";
    if (/^(?:2e|2f|5c)$/i.test(hex)) {
      return "path must not contain percent-encoded ., /, or \\";
    }
    percentIndex = value.indexOf("%", percentIndex + 3);
  }
  return undefined;
}

export interface NormalizedHost {
  kind: "hostname" | "wildcard" | "ipv4" | "ipv6";
  value: string;
}

export type HostNormalizationResult =
  | { ok: true; host: NormalizedHost }
  | { ok: false; error: string };

function normalizeBracketedIPv6(entry: string): HostNormalizationResult {
  if (!entry.startsWith("[") || !entry.endsWith("]")) {
    return { ok: false, error: "IPv6 literals must be bracketed as [address]" };
  }
  const inner = entry.slice(1, -1);
  if (inner.length === 0 || !isIPv6(inner)) {
    return { ok: false, error: "invalid IPv6 literal" };
  }
  try {
    const canonical = new URL(`http://${entry}/`).hostname;
    if (!canonical.startsWith("[") || !canonical.endsWith("]")) {
      return { ok: false, error: "invalid IPv6 literal" };
    }
    return { ok: true, host: { kind: "ipv6", value: canonical } };
  } catch {
    return { ok: false, error: "invalid IPv6 literal" };
  }
}

/**
 * Normalizes a declared host pattern: exact lower-case ASCII DNS hostname,
 * leading-label wildcard `*.domain`, canonical IPv4 literal, or bracketed
 * canonical IPv6 literal. Scheme, port, path, userinfo, percent escapes, and
 * trailing dots are rejected. Unicode hostnames are converted with IDNA.
 */
export function normalizeHostPattern(entry: unknown): HostNormalizationResult {
  if (typeof entry !== "string") return { ok: false, error: "host must be a string" };
  if (entry.length === 0) return { ok: false, error: "host must be non-empty" };
  if (hasUnpairedSurrogate(entry)) {
    return { ok: false, error: "host must be well-formed Unicode" };
  }
  if (entry !== entry.trim()) {
    return { ok: false, error: "host must not have surrounding whitespace" };
  }
  if (hasControlCharacter(entry)) {
    return { ok: false, error: "host must not contain control characters" };
  }
  if (Array.from(entry).length > MAX_HOST_LENGTH) {
    return { ok: false, error: `host must be at most ${MAX_HOST_LENGTH} characters` };
  }
  if (/[\s/?#@%\\]/.test(entry)) {
    return {
      ok: false,
      error:
        "host must not contain whitespace, path, query, fragment, userinfo, percent, or backslash",
    };
  }
  if (entry.endsWith(".")) return { ok: false, error: "host must not end with a trailing dot" };

  if (entry.includes(":")) {
    if (entry.startsWith("[")) return normalizeBracketedIPv6(entry);
    return {
      ok: false,
      error: "host must not include a port; IPv6 literals must be bracketed",
    };
  }
  if (entry.startsWith("[") || entry.endsWith("]")) {
    return { ok: false, error: "IPv6 literals must be bracketed as [address]" };
  }
  if (IPV4_CANONICAL_PATTERN.test(entry) && isIPv4(entry)) {
    return { ok: true, host: { kind: "ipv4", value: entry } };
  }

  let wildcard = false;
  let hostnamePart = entry;
  if (entry.startsWith("*.")) {
    wildcard = true;
    hostnamePart = entry.slice(2);
  }
  if (hostnamePart.includes("*")) {
    return { ok: false, error: "wildcard is supported only as a leading *. label" };
  }
  if (hostnamePart.length === 0) return { ok: false, error: "host must be non-empty" };

  const ascii = domainToASCII(hostnamePart.toLowerCase());
  if (ascii.length === 0) {
    return { ok: false, error: "host must be a valid DNS hostname or IP literal" };
  }
  if (ascii.length > MAX_HOST_LENGTH) {
    return { ok: false, error: `host must be at most ${MAX_HOST_LENGTH} characters` };
  }
  if (ascii.endsWith(".")) return { ok: false, error: "host must not end with a trailing dot" };

  let parsedHostname: string;
  try {
    parsedHostname = new URL(`http://${ascii}/`).hostname;
  } catch {
    return { ok: false, error: "host must be a valid DNS hostname or IP literal" };
  }
  if (
    parsedHostname.startsWith("[") ||
    IPV4_CANONICAL_PATTERN.test(parsedHostname) ||
    parsedHostname !== ascii
  ) {
    return {
      ok: false,
      error:
        "host must be a canonical lowercase DNS hostname or explicit IP literal; alternate IPv4 spellings are rejected",
    };
  }
  const labels = ascii.split(".");
  for (const label of labels) {
    if (!HOST_LABEL_PATTERN.test(label)) {
      return { ok: false, error: `host contains invalid DNS label ${JSON.stringify(label)}` };
    }
  }
  if (wildcard) {
    if (labels.length < 2) {
      return {
        ok: false,
        error: "wildcard host requires a suffix with at least two DNS labels",
      };
    }
    if (/^[0-9]+$/.test(labels[labels.length - 1] ?? "")) {
      return { ok: false, error: "wildcard host must not target an IP-like suffix" };
    }
    return { ok: true, host: { kind: "wildcard", value: `*.${ascii}` } };
  }
  return { ok: true, host: { kind: "hostname", value: ascii } };
}

/** Normalizes an observed request/connection host for matching. */
export function normalizeObservedHost(host: unknown): HostNormalizationResult {
  if (typeof host !== "string") return { ok: false, error: "host must be a string" };
  let value = host;
  if (value.endsWith(".") && !value.endsWith("..")) value = value.slice(0, -1);
  if (value.includes("*")) {
    return { ok: false, error: "observed host must not contain a wildcard" };
  }
  return normalizeHostPattern(value);
}

/**
 * Matches an observed host against normalized allowlist entries. Invalid hosts
 * or uninterpretable patterns fail closed (false).
 */
export function matchesAllowedHost(host: string, allowedHosts: readonly string[]): boolean {
  const observed = normalizeObservedHost(host);
  if (!observed.ok) return false;
  let matched = false;
  for (const entry of allowedHosts) {
    const pattern = normalizeHostPattern(entry);
    if (!pattern.ok) return false;
    if (pattern.host.kind === "wildcard") {
      const suffix = pattern.host.value.slice(2);
      if (
        observed.host.kind === "hostname" &&
        observed.host.value.length > suffix.length + 1 &&
        observed.host.value.endsWith(`.${suffix}`)
      ) {
        matched = true;
      }
    } else if (
      pattern.host.kind === observed.host.kind &&
      pattern.host.value === observed.host.value
    ) {
      matched = true;
    }
  }
  return matched;
}

/** Evaluates a declared egress boundary against an observed host. Invalid declarations fail closed. */
export function egressAllowsHost(egress: unknown, host: string): boolean {
  if (!isObject(egress)) return false;
  const mode = egress.mode;
  const allowedHosts = egress.allowedHosts;
  if (!isStringArray(allowedHosts)) return false;
  if (mode === "none") return false;
  if (mode === "unrestricted") return allowedHosts.length === 0;
  if (mode === "allowlist") {
    if (allowedHosts.length === 0) return false;
    return matchesAllowedHost(host, allowedHosts);
  }
  return false;
}

function collectCapabilityList(
  value: unknown,
  base: string,
  errors: string[],
): Map<string, number> {
  const seen = new Map<string, number>();
  if (!Array.isArray(value)) return seen;
  value.forEach((id, index) => {
    if (typeof id !== "string") return;
    if (!CAPABILITY_PATTERN.test(id)) {
      errors.push(
        `${base}[${index}]: invalid capability identifier ${JSON.stringify(id)}; expected namespace/name@MAJOR.MINOR.PATCH`,
      );
    }
    const previous = seen.get(id);
    if (previous !== undefined) {
      errors.push(
        `${base}[${index}]: duplicate capability identifier ${JSON.stringify(id)} (also declared at ${base}[${previous}])`,
      );
    } else {
      seen.set(id, index);
    }
  });
  return seen;
}

/**
 * Validates cross-field and cross-array constraints that the restricted schema
 * cannot express. Every error names the offending manifest path.
 */
export function validateSkillManifestSemantics(manifest: unknown): string[] {
  const errors: string[] = [];
  if (!isObject(manifest)) {
    return ["$: manifest must be a JSON object"];
  }

  const artifactPaths = new Map<string, number>();
  if (Array.isArray(manifest.artifacts)) {
    manifest.artifacts.forEach((artifact, index) => {
      if (!isObject(artifact)) return;
      const base = `$.artifacts[${index}]`;
      const rawPath = artifact.path;
      if (typeof rawPath === "string") {
        const normalized = rawPath.normalize("NFC");
        const previous = artifactPaths.get(normalized);
        if (previous !== undefined) {
          errors.push(
            `${base}.path: duplicate artifact path ${JSON.stringify(rawPath)} normalizes to ${JSON.stringify(normalized)} and was already declared at $.artifacts[${previous}].path`,
          );
        } else {
          artifactPaths.set(normalized, index);
        }
        const pathError = canonicalPathError(rawPath);
        if (pathError) {
          errors.push(`${base}.path: ${pathError}: ${JSON.stringify(rawPath)}`);
        }
        if (normalized === SKILL_MANIFEST_FILENAME) {
          errors.push(
            `${base}.path: the manifest file ${JSON.stringify(SKILL_MANIFEST_FILENAME)} must not be included in its own artifact inventory (no self-hash)`,
          );
        }
      }
      if (typeof artifact.bytes === "number" && !Number.isSafeInteger(artifact.bytes)) {
        errors.push(`${base}.bytes: must be a safe integer`);
      }
    });
  }

  if (isObject(manifest.skill) && typeof manifest.skill.entrypoint === "string") {
    const entrypoint = manifest.skill.entrypoint;
    const entrypointError = canonicalPathError(entrypoint);
    if (entrypointError) {
      errors.push(`$.skill.entrypoint: ${entrypointError}: ${JSON.stringify(entrypoint)}`);
    }
    if (!artifactPaths.has(entrypoint.normalize("NFC"))) {
      errors.push(
        `$.skill.entrypoint: entrypoint ${JSON.stringify(entrypoint)} must appear in artifacts[].path`,
      );
    }
  }

  if (isObject(manifest.skill) && typeof manifest.skill.id === "string") {
    const id = manifest.skill.id;
    if (Array.from(id).length > MAX_SKILL_ID_LENGTH) {
      errors.push(`$.skill.id: must be at most ${MAX_SKILL_ID_LENGTH} characters`);
    }
  }

  const capabilities = manifest.declaredCapabilities;
  if (isObject(capabilities)) {
    const required = collectCapabilityList(
      capabilities.toolsRequired,
      "$.declaredCapabilities.toolsRequired",
      errors,
    );
    collectCapabilityList(
      capabilities.toolsForbidden,
      "$.declaredCapabilities.toolsForbidden",
      errors,
    );
    const forbiddenEntries = Array.isArray(capabilities.toolsForbidden)
      ? capabilities.toolsForbidden
      : [];
    forbiddenEntries.forEach((id, index) => {
      if (typeof id !== "string") return;
      const requiredIndex = required.get(id);
      if (requiredIndex !== undefined) {
        errors.push(
          `$.declaredCapabilities.toolsForbidden[${index}]: capability ${JSON.stringify(id)} is both required and forbidden (also declared at $.declaredCapabilities.toolsRequired[${requiredIndex}])`,
        );
      }
    });

    const egress = capabilities.networkEgress;
    if (isObject(egress)) {
      const mode = egress.mode;
      const hosts = egress.allowedHosts;
      if (Array.isArray(hosts)) {
        if (mode === "none" && hosts.length > 0) {
          errors.push(
            '$.declaredCapabilities.networkEgress.allowedHosts: must be empty when mode is "none"',
          );
        }
        if (mode === "allowlist" && hosts.length === 0) {
          errors.push(
            '$.declaredCapabilities.networkEgress.allowedHosts: must contain at least one host when mode is "allowlist"',
          );
        }
        if (mode === "unrestricted" && hosts.length > 0) {
          errors.push(
            '$.declaredCapabilities.networkEgress.allowedHosts: must be empty when mode is "unrestricted"',
          );
        }
        const seenHosts = new Map<string, number>();
        hosts.forEach((host, index) => {
          const base = `$.declaredCapabilities.networkEgress.allowedHosts[${index}]`;
          const result = normalizeHostPattern(host);
          if (!result.ok) {
            errors.push(`${base}: ${result.error}: ${JSON.stringify(host)}`);
            return;
          }
          const key = `${result.host.kind}:${result.host.value}`;
          const previous = seenHosts.get(key);
          if (previous !== undefined) {
            errors.push(
              `${base}: duplicate host pattern after normalization ${JSON.stringify(result.host.value)} (also declared at [${previous}])`,
            );
          } else {
            seenHosts.set(key, index);
          }
        });
      }
    }

    const filesystemAccess = capabilities.filesystemAccess;
    if (isObject(filesystemAccess)) {
      for (const field of ["read", "write"] as const) {
        const entries = filesystemAccess[field];
        if (!Array.isArray(entries)) continue;
        const seenPaths = new Map<string, number>();
        entries.forEach((entry, index) => {
          if (typeof entry !== "string") return;
          const base = `$.declaredCapabilities.filesystemAccess.${field}[${index}]`;
          const pathError = canonicalPathError(entry);
          if (pathError) {
            errors.push(`${base}: ${pathError}: ${JSON.stringify(entry)}`);
            return;
          }
          const normalized = entry.normalize("NFC");
          const previous = seenPaths.get(normalized);
          if (previous !== undefined) {
            errors.push(
              `${base}: duplicate filesystem path ${JSON.stringify(entry)} (also declared at [${previous}])`,
            );
          } else {
            seenPaths.set(normalized, index);
          }
        });
      }
    }

    if (Array.isArray(capabilities.envVarsRequired)) {
      const seenEnv = new Map<string, number>();
      capabilities.envVarsRequired.forEach((name, index) => {
        if (typeof name !== "string") return;
        const base = `$.declaredCapabilities.envVarsRequired[${index}]`;
        if (!ENV_NAME_PATTERN.test(name)) {
          errors.push(`${base}: invalid environment variable name ${JSON.stringify(name)}`);
        }
        const previous = seenEnv.get(name);
        if (previous !== undefined) {
          errors.push(
            `${base}: duplicate environment variable ${JSON.stringify(name)} (also declared at [${previous}])`,
          );
        } else {
          seenEnv.set(name, index);
        }
      });
    }
  }

  return errors;
}

export function validateSkillManifestSchemaDocument(schema: unknown): string[] {
  const errors = validateSchemaDocument(schema);
  if (errors.length > 0) return errors;
  if (!isObject(schema)) return errors;
  if (schema.$schema !== SKILL_MANIFEST_DIALECT) {
    errors.push(
      `$schema: skill-manifest.v0.1 schema must declare dialect ${JSON.stringify(SKILL_MANIFEST_DIALECT)}; got ${JSON.stringify(schema.$schema)}`,
    );
  }
  const properties = schema.properties;
  const profile = isObject(properties) ? properties.profile : undefined;
  if (!isObject(profile) || profile.const !== SKILL_MANIFEST_PROFILE) {
    errors.push(
      `$.properties.profile.const: skill-manifest.v0.1 schema must require ${JSON.stringify(SKILL_MANIFEST_PROFILE)}`,
    );
  }
  return errors;
}

export function validateSkillManifest(
  manifest: unknown,
  schema: unknown = loadSkillManifestSchema(),
): string[] {
  const schemaErrors = validateJsonSchema(schema, manifest);
  if (schemaErrors.length > 0) return schemaErrors;
  return validateSkillManifestSemantics(manifest);
}

/**
 * Reports declared capabilities that a consumer does not support. Consumers
 * must fail closed or report these; unknown identifiers never acquire meaning.
 */
export function findUnsupportedCapabilities(
  manifest: unknown,
  supportedIdentifiers: Iterable<string>,
): string[] {
  const supported = new Set(supportedIdentifiers);
  const errors: string[] = [];
  if (!isObject(manifest) || !isObject(manifest.declaredCapabilities)) return errors;
  const capabilities = manifest.declaredCapabilities;
  for (const field of ["toolsRequired", "toolsForbidden"] as const) {
    const entries = capabilities[field];
    if (!Array.isArray(entries)) continue;
    entries.forEach((id, index) => {
      if (typeof id === "string" && !supported.has(id)) {
        errors.push(
          `$.declaredCapabilities.${field}[${index}]: unsupported capability identifier ${JSON.stringify(id)}; consumers must fail closed or report it unsupported`,
        );
      }
    });
  }
  return errors;
}

function posixRelative(path: string): string {
  return relative(ROOT, path).split(sep).join("/");
}

export function validateSkillManifestRegistration(compatSpec: unknown): string[] {
  if (!isObject(compatSpec)) return ["compat-spec.json: must be a JSON object"];
  const profiles = compatSpec.profiles;
  if (!isObject(profiles)) return ["compat-spec.json: missing profiles registry"];
  const entry = profiles[SKILL_MANIFEST_PROFILE];
  if (!isObject(entry)) {
    return [
      `compat-spec.json: missing profiles[${JSON.stringify(SKILL_MANIFEST_PROFILE)}] registration`,
    ];
  }
  const errors: string[] = [];
  const expectedSchema = posixRelative(SKILL_MANIFEST_SCHEMA_PATH);
  const expectedSpec = posixRelative(SKILL_MANIFEST_DOC_PATH);
  if (entry.schema !== expectedSchema) {
    errors.push(
      `compat-spec.json: profiles[${JSON.stringify(SKILL_MANIFEST_PROFILE)}].schema must be ${JSON.stringify(expectedSchema)}`,
    );
  }
  if (entry.specification !== expectedSpec) {
    errors.push(
      `compat-spec.json: profiles[${JSON.stringify(SKILL_MANIFEST_PROFILE)}].specification must be ${JSON.stringify(expectedSpec)}`,
    );
  }
  if (entry.version !== SKILL_MANIFEST_VERSION) {
    errors.push(
      `compat-spec.json: profiles[${JSON.stringify(SKILL_MANIFEST_PROFILE)}].version must be ${JSON.stringify(SKILL_MANIFEST_VERSION)}`,
    );
  }
  return errors;
}

/**
 * Independently verifies the manifest's artifact inventory against actual
 * package bytes. The manifest file at the package root is excluded from its own
 * inventory. Symlinks and non-regular entries are rejected; unlisted regular
 * files other than the manifest are rejected.
 */
export function verifyArtifactInventory(
  manifest: unknown,
  packageRoot: string,
  manifestPath = SKILL_MANIFEST_FILENAME,
): string[] {
  const errors: string[] = [];
  if (!isObject(manifest)) return ["$: manifest must be a JSON object"];
  if (canonicalPathError(manifestPath)) {
    return [`$: invalid manifest filename ${JSON.stringify(manifestPath)}`];
  }
  const root = resolve(packageRoot);
  let rootStat: ReturnType<typeof lstatSync>;
  try {
    rootStat = lstatSync(root);
  } catch {
    return [`$: package root does not exist: ${root}`];
  }
  if (rootStat.isSymbolicLink()) {
    return [`$: package root must not be a symbolic link: ${root}`];
  }
  if (!rootStat.isDirectory()) {
    return [`$: package root must be a directory: ${root}`];
  }

  const declaredPaths = new Set<string>();
  const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
  artifacts.forEach((rawArtifact, index) => {
    const base = `$.artifacts[${index}]`;
    if (!isObject(rawArtifact)) return;
    const rawPath = rawArtifact.path;
    if (typeof rawPath !== "string") return;
    const pathError = canonicalPathError(rawPath);
    if (pathError) {
      errors.push(`${base}.path: ${pathError}: ${JSON.stringify(rawPath)}`);
      return;
    }
    const normalized = rawPath.normalize("NFC");
    if (normalized === manifestPath) {
      errors.push(
        `${base}.path: the manifest file ${JSON.stringify(manifestPath)} must not be listed in its own inventory`,
      );
      return;
    }
    if (declaredPaths.has(normalized)) {
      errors.push(`${base}.path: duplicate artifact path ${JSON.stringify(rawPath)}`);
      return;
    }
    declaredPaths.add(normalized);

    const segments = rawPath.split("/");
    let current = root;
    let structureOk = true;
    for (const [segmentIndex, segment] of segments.entries()) {
      current = join(current, segment);
      const prefix = segments.slice(0, segmentIndex + 1).join("/");
      let stat: ReturnType<typeof lstatSync>;
      try {
        stat = lstatSync(current);
      } catch {
        errors.push(
          `${base}.path: artifact file ${JSON.stringify(rawPath)} is missing ("${prefix}")`,
        );
        structureOk = false;
        break;
      }
      if (stat.isSymbolicLink()) {
        errors.push(
          `${base}.path: artifact path ${JSON.stringify(rawPath)} traverses a symbolic link at ${JSON.stringify(prefix)}`,
        );
        structureOk = false;
        break;
      }
      if (segmentIndex < segments.length - 1) {
        if (!stat.isDirectory()) {
          errors.push(
            `${base}.path: parent ${JSON.stringify(prefix)} of artifact ${JSON.stringify(rawPath)} is not a directory`,
          );
          structureOk = false;
          break;
        }
      } else if (!stat.isFile()) {
        errors.push(
          `${base}.path: artifact ${JSON.stringify(rawPath)} must be a regular file (found non-regular entry)`,
        );
        structureOk = false;
        break;
      }
    }
    if (!structureOk) return;

    let bytes: Buffer;
    try {
      bytes = readFileSync(join(root, rawPath));
    } catch (error) {
      errors.push(
        `${base}.path: cannot read artifact ${JSON.stringify(rawPath)}: ${(error as Error).message}`,
      );
      return;
    }
    if (rawArtifact.bytes !== bytes.length) {
      errors.push(
        `${base}.bytes: declared ${String(rawArtifact.bytes)} bytes but actual file ${JSON.stringify(rawPath)} is ${bytes.length} bytes`,
      );
    }
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (rawArtifact.sha256 !== digest) {
      errors.push(
        `${base}.sha256: declared ${String(rawArtifact.sha256)} does not match actual sha256 ${digest} of ${JSON.stringify(rawPath)}`,
      );
    }
  });

  let manifestEntrySeen = false;
  const walk = (directory: string, prefix: string): void => {
    let names: string[];
    try {
      names = readdirSync(directory, { encoding: "utf8" });
    } catch (error) {
      errors.push(
        `$: cannot read package directory ${JSON.stringify(prefix || ".")}: ${(error as Error).message}`,
      );
      return;
    }
    const sorted = [...names].sort();
    for (const name of sorted) {
      const rel = prefix ? `${prefix}/${name}` : name;
      const abs = join(directory, name);
      let stat: ReturnType<typeof lstatSync>;
      try {
        stat = lstatSync(abs);
      } catch (error) {
        errors.push(
          `$: cannot inspect package entry ${JSON.stringify(rel)}: ${(error as Error).message}`,
        );
        continue;
      }
      if (rel === manifestPath) {
        manifestEntrySeen = true;
        if (stat.isSymbolicLink()) {
          errors.push(
            `$: manifest file ${JSON.stringify(manifestPath)} must not be a symbolic link`,
          );
          continue;
        }
        if (!stat.isFile()) {
          errors.push(`$: manifest file ${JSON.stringify(manifestPath)} must be a regular file`);
        }
        continue;
      }
      if (stat.isSymbolicLink()) {
        errors.push(
          `$: package entry ${JSON.stringify(rel)} is a symbolic link; symlinks are rejected`,
        );
        continue;
      }
      if (stat.isDirectory()) {
        walk(abs, rel);
        continue;
      }
      if (!stat.isFile()) {
        errors.push(`$: package entry ${JSON.stringify(rel)} is not a regular file or directory`);
        continue;
      }
      if (!declaredPaths.has(rel)) {
        errors.push(
          `$.artifacts: unlisted package file ${JSON.stringify(rel)} is not declared in the artifact inventory`,
        );
      }
    }
  };
  walk(root, "");
  if (!manifestEntrySeen) {
    errors.push(`$: manifest file ${JSON.stringify(manifestPath)} is missing from package root`);
  }
  return errors;
}

function loadNamedJson(path: string, label: string): SkillManifestParseResult {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    return { ok: false, errors: [`${label}: cannot read file: ${(error as Error).message}`] };
  }
  return parseSkillManifestBytes(bytes, label);
}

function validateManifestFile(path: string, schema?: unknown): string[] {
  const loaded = loadNamedJson(path, relative(ROOT, path) || path);
  if (!loaded.ok) return loaded.errors;
  let activeSchema = schema;
  if (activeSchema === undefined) {
    try {
      activeSchema = loadSkillManifestSchema();
    } catch (error) {
      return [`schema: cannot load skill-manifest schema: ${(error as Error).message}`];
    }
  }
  return validateSkillManifest(loaded.value, activeSchema);
}

function validateDefaultFixtures(): string[] {
  const errors: string[] = [];
  let schema: unknown;
  try {
    schema = loadSkillManifestSchema();
  } catch (error) {
    return [`schema: cannot load skill-manifest schema: ${(error as Error).message}`];
  }
  errors.push(...validateSkillManifestSchemaDocument(schema));

  try {
    const compat = JSON.parse(readFileSync(COMPAT_SPEC_PATH, "utf8")) as unknown;
    errors.push(...validateSkillManifestRegistration(compat));
  } catch (error) {
    errors.push(`compat-spec.json: cannot parse: ${(error as Error).message}`);
  }

  for (const fixturePath of [
    SKILL_MANIFEST_VALID_FIXTURE_PATH,
    SKILL_MANIFEST_NETWORK_FIXTURE_PATH,
  ]) {
    const label = relative(ROOT, fixturePath);
    const loaded = loadNamedJson(fixturePath, label);
    if (!loaded.ok) {
      errors.push(...loaded.errors);
      continue;
    }
    for (const error of validateSkillManifest(loaded.value, schema)) {
      errors.push(`${label}: ${error}`);
    }
  }

  const invalidLabel = relative(ROOT, SKILL_MANIFEST_INVALID_FIXTURE_PATH);
  const invalidLoaded = loadNamedJson(SKILL_MANIFEST_INVALID_FIXTURE_PATH, invalidLabel);
  if (!invalidLoaded.ok) {
    errors.push(...invalidLoaded.errors);
  } else {
    const invalidErrors = validateSkillManifest(invalidLoaded.value, schema);
    if (invalidErrors.length === 0) {
      errors.push(`${invalidLabel}: expected rejection for contradictory capabilities but passed`);
    } else if (
      !invalidErrors.some(
        (error) =>
          error.includes("$.declaredCapabilities.toolsForbidden") &&
          error.includes("both required and forbidden"),
      )
    ) {
      errors.push(
        `${invalidLabel}: expected a contradictory-capability error naming the offending path, got: ${invalidErrors.join("; ")}`,
      );
    }
  }

  return errors;
}

function validatePackageDirectory(directory: string): string[] {
  const root = resolve(directory);
  const manifestFile = join(root, SKILL_MANIFEST_FILENAME);
  let schema: unknown;
  try {
    schema = loadSkillManifestSchema();
  } catch (error) {
    return [`schema: cannot load skill-manifest schema: ${(error as Error).message}`];
  }
  const loaded = loadNamedJson(manifestFile, relative(ROOT, manifestFile) || manifestFile);
  if (!loaded.ok) return loaded.errors;
  const errors = [...validateSkillManifest(loaded.value, schema)];
  errors.push(...verifyArtifactInventory(loaded.value, root));
  return errors;
}

const USAGE = `Usage:
  bun scripts/validate-skill-manifest.ts
  bun scripts/validate-skill-manifest.ts <manifest.json>
  bun scripts/validate-skill-manifest.ts --package <package-root>

With no arguments, validates the schema, dialect, compat-spec registration, and
the reference fixtures under specs/examples/skills/.
With a path, validates that manifest document.
With --package <dir>, validates <dir>/skill-manifest.json and verifies its
declared artifact inventory against actual package bytes.`;

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(USAGE);
    return;
  }
  let errors: string[];
  if (args.length === 0) {
    errors = validateDefaultFixtures();
  } else if (args[0] === "--package") {
    if (args.length !== 2 || args[1] === undefined) {
      console.error("validate-skill-manifest: --package requires exactly one directory argument");
      process.exit(1);
    }
    errors = validatePackageDirectory(args[1]);
  } else if (args.length === 1 && args[0] !== undefined && !args[0].startsWith("--")) {
    errors = validateManifestFile(resolve(args[0]));
  } else {
    console.error(`validate-skill-manifest: invalid arguments\n${USAGE}`);
    process.exit(1);
  }

  if (errors.length > 0) {
    for (const error of errors) console.error(`validate-skill-manifest: ${error}`);
    process.exit(1);
  }
  console.log("validate-skill-manifest: OK");
}

if (import.meta.main) main();
