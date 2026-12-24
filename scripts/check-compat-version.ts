#!/usr/bin/env bun
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const SPEC_PATH = resolve(ROOT, "compat-spec.json");

export const TRACKED_SECTIONS = [
  "repositories",
  "provides",
  "consumes",
  "enginePins",
  "profiles",
  "integrationGates",
  "links",
  "topology",
] as const;

export type CompatSection = (typeof TRACKED_SECTIONS)[number];

export type CompatSpec = Record<string, unknown>;

export type ParseCompatSpecResult = { ok: true; spec: CompatSpec } | { ok: false; error: string };

export interface CompatVersionCheck {
  ok: boolean;
  baseVersion: string | null;
  currentVersion: string | null;
  changedSections: CompatSection[];
  errors: string[];
}

interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

// Strict SemVer 2.0.0 grammar (https://semver.org/#is-there-a-suggested-regular-expression-regex-to-check-a-semver-string).
const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSemver(value: unknown): Semver | null {
  if (typeof value !== "string") return null;
  const match = SEMVER_PATTERN.exec(value);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

function comparePrerelease(left: string[], right: string[]): number {
  if (left.length === 0 && right.length === 0) return 0;
  if (left.length === 0) return 1;
  if (right.length === 0) return -1;
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const a = left[index]!;
    const b = right[index]!;
    if (a === b) continue;
    const aNumeric = /^\d+$/.test(a);
    const bNumeric = /^\d+$/.test(b);
    if (aNumeric && bNumeric) return Number(a) - Number(b);
    if (aNumeric) return -1;
    if (bNumeric) return 1;
    return a < b ? -1 : 1;
  }
  return left.length - right.length;
}

export function compareVersions(left: string, right: string): number | null {
  const leftVersion = parseSemver(left);
  const rightVersion = parseSemver(right);
  if (!leftVersion || !rightVersion) return null;
  if (leftVersion.major !== rightVersion.major) {
    return leftVersion.major - rightVersion.major;
  }
  if (leftVersion.minor !== rightVersion.minor) {
    return leftVersion.minor - rightVersion.minor;
  }
  if (leftVersion.patch !== rightVersion.patch) {
    return leftVersion.patch - rightVersion.patch;
  }
  return comparePrerelease(leftVersion.prerelease, rightVersion.prerelease);
}

export function isVersionIncreased(baseVersion: string, currentVersion: string): boolean {
  const comparison = compareVersions(currentVersion, baseVersion);
  return comparison !== null && comparison > 0;
}

export function parseCompatSpec(source: string, label = "compat-spec.json"): ParseCompatSpecResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    return { ok: false, error: `${label} is invalid JSON: ${(error as Error).message}` };
  }
  if (!isObject(parsed)) {
    return { ok: false, error: `${label} must contain a JSON object` };
  }
  return { ok: true, spec: parsed };
}

function jsonEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    return left.every((value, index) => jsonEqual(value, right[index]));
  }
  if (isObject(left) && isObject(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every((key) => Object.hasOwn(right, key) && jsonEqual(left[key], right[key]));
  }
  return false;
}

export function findChangedSections(base: CompatSpec, current: CompatSpec): CompatSection[] {
  return TRACKED_SECTIONS.filter((section) => !jsonEqual(base[section], current[section]));
}

export function checkCompatVersion(baseSource: string, currentSource: string): CompatVersionCheck {
  const errors: string[] = [];
  const baseResult = parseCompatSpec(baseSource, "base compat-spec.json");
  const currentResult = parseCompatSpec(currentSource, "compat-spec.json");
  if (!baseResult.ok) errors.push(baseResult.error);
  if (!currentResult.ok) errors.push(currentResult.error);

  if (!baseResult.ok || !currentResult.ok) {
    const baseVersion =
      baseResult.ok && typeof baseResult.spec.version === "string" ? baseResult.spec.version : null;
    const currentVersion =
      currentResult.ok && typeof currentResult.spec.version === "string"
        ? currentResult.spec.version
        : null;
    return { ok: false, baseVersion, currentVersion, changedSections: [], errors };
  }

  const baseSpec = baseResult.spec;
  const currentSpec = currentResult.spec;
  const baseVersion = typeof baseSpec.version === "string" ? baseSpec.version : null;
  const currentVersion = typeof currentSpec.version === "string" ? currentSpec.version : null;
  const changedSections = findChangedSections(baseSpec, currentSpec);

  if (!baseVersion || !parseSemver(baseVersion)) {
    errors.push(
      `base compat-spec.json version is missing or not a valid semver (current value: ${String(baseSpec.version)})`,
    );
  }
  if (!currentVersion || !parseSemver(currentVersion)) {
    errors.push(
      `compat-spec.json version is missing or not a valid semver (current version: ${String(currentSpec.version)})`,
    );
  }

  if (changedSections.length > 0) {
    const increased =
      baseVersion !== null &&
      currentVersion !== null &&
      isVersionIncreased(baseVersion, currentVersion);
    if (!increased) {
      errors.push(
        `compat-spec.json sections changed (${changedSections.join(", ")}) without increasing version: current version ${currentVersion ?? "<missing>"} (base version ${baseVersion ?? "<missing>"})`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    baseVersion,
    currentVersion,
    changedSections,
    errors,
  };
}

function parseBaseArg(argv: string[]): string | null {
  let base: string | null = null;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    if (arg === "--base") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("--base requires a git ref");
      }
      base = value;
      index += 1;
    } else if (arg.startsWith("--base=")) {
      const value = arg.slice("--base=".length);
      if (!value) throw new Error("--base requires a git ref");
      base = value;
    } else if (arg !== "--") {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return base;
}

function resolveBaseRef(explicit: string | null): string {
  const envRef = process.env.COMPAT_BASE_REF?.trim();
  const candidates = explicit ? [explicit] : envRef ? [envRef] : ["origin/main", "main"];
  for (const candidate of candidates) {
    try {
      execFileSync(
        "git",
        ["-C", ROOT, "rev-parse", "--verify", "--quiet", `${candidate}^{commit}`],
        {
          stdio: ["ignore", "pipe", "ignore"],
        },
      );
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }
  throw new Error(
    `unable to resolve base ref (${candidates.join(", ")}); pass --base <ref> or set COMPAT_BASE_REF`,
  );
}

function readBaseSpec(baseRef: string): string {
  try {
    return execFileSync("git", ["-C", ROOT, "show", `${baseRef}:compat-spec.json`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const detail = error as { stderr?: string; message?: string };
    throw new Error(
      `unable to read compat-spec.json from ${baseRef}: ${(detail.stderr ?? detail.message ?? "git show failed").trim()}`,
    );
  }
}

function main(): void {
  const baseRef = resolveBaseRef(parseBaseArg(process.argv.slice(2)));
  const baseSource = readBaseSpec(baseRef);
  const currentSource = readFileSync(SPEC_PATH, "utf8");
  const result = checkCompatVersion(baseSource, currentSource);

  if (!result.ok) {
    for (const error of result.errors) console.error(`check-compat-version: ${error}`);
    process.exit(1);
  }

  if (result.changedSections.length > 0) {
    console.log(
      `check-compat-version: version increased ${result.baseVersion} -> ${result.currentVersion} for changed sections: ${result.changedSections.join(", ")}`,
    );
  } else {
    console.log(
      `check-compat-version: OK (version ${result.currentVersion}; no tracked sections changed)`,
    );
  }
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(`check-compat-version: ${(error as Error).message}`);
    process.exit(1);
  }
}
