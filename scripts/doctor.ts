#!/usr/bin/env bun
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const SPEC_PATH = resolve(ROOT, "compat-spec.json");
const PACKAGE_PATH = resolve(ROOT, "package.json");
const SHA_RE = /^[0-9a-f]{40}$/;

export type CheckStatus = "ok" | "warn" | "fail";

export interface CheckResult {
  id: string;
  status: CheckStatus;
  message: string;
}

export interface DoctorRepoSpec {
  name: string;
  slug: string;
  checkout: string;
  pinnedSha: string;
}

export interface DoctorSpec {
  repositories: DoctorRepoSpec[];
  enginePin: { name: string; commit: string };
}

export type SpecParseResult = { spec: DoctorSpec } | { error: string };

export interface PackageManifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  engines?: { bun?: string };
}

interface SemVersion {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSemVersion(input: string): SemVersion | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
    input.trim(),
  );
  if (!match) return null;
  const prerelease = match[4] ? match[4].split(".") : [];
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease,
  };
}

export function compareSemVersions(a: SemVersion, b: SemVersion): number {
  for (const key of ["major", "minor", "patch"] as const) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0;
  if (a.prerelease.length === 0) return 1;
  if (b.prerelease.length === 0) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index++) {
    const left = a.prerelease[index];
    const right = b.prerelease[index];
    if (left === undefined) return -1;
    if (right === undefined) return 1;
    if (left === right) continue;
    const leftNumeric = /^\d+$/.test(left);
    const rightNumeric = /^\d+$/.test(right);
    if (leftNumeric && rightNumeric) return Number(left) < Number(right) ? -1 : 1;
    if (leftNumeric) return -1;
    if (rightNumeric) return 1;
    return left < right ? -1 : 1;
  }
  return 0;
}

function parseRequirement(
  requirement: string,
): { op: ">=" | ">" | "<=" | "<" | "="; version: SemVersion } | null {
  const match =
    /^(>=|<=|>|<|==|=)?\s*(v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/.exec(
      requirement.trim(),
    );
  if (!match) return null;
  const version = parseSemVersion(match[2] ?? "");
  if (!version) return null;
  const rawOp = match[1] ?? "=";
  const op = rawOp === "==" ? "=" : (rawOp as ">=" | ">" | "<=" | "<" | "=");
  return { op, version };
}

function satisfiesRequirement(current: SemVersion, requirement: string): boolean | null {
  const parsed = parseRequirement(requirement);
  if (!parsed) return null;
  const comparison = compareSemVersions(current, parsed.version);
  switch (parsed.op) {
    case ">=":
      return comparison >= 0;
    case ">":
      return comparison > 0;
    case "<=":
      return comparison <= 0;
    case "<":
      return comparison < 0;
    case "=":
      return comparison === 0;
  }
}

export function checkBunVersion(
  actual: string | null | undefined,
  requirement: string,
): CheckResult {
  const id = "bun-version";
  if (requirement.trim().length === 0) {
    return {
      id,
      status: "fail",
      message:
        "missing Bun requirement in package.json engines.bun; set it to a version constraint such as '>=1.4.0'",
    };
  }
  if (parseRequirement(requirement) === null) {
    return {
      id,
      status: "fail",
      message: `invalid Bun requirement '${requirement}' in package.json engines.bun; use a semver constraint such as '>=1.4.0'`,
    };
  }
  const current = actual ? parseSemVersion(actual) : null;
  if (!current) {
    return {
      id,
      status: "fail",
      message: `unable to determine the current Bun version (${actual ?? "missing"}); run this script with Bun satisfying ${requirement} (see https://bun.sh)`,
    };
  }
  const satisfied = satisfiesRequirement(current, requirement);
  if (!satisfied) {
    return {
      id,
      status: "fail",
      message: `Bun ${actual} does not satisfy required ${requirement}; run 'bun upgrade' or install a matching Bun version from https://bun.sh`,
    };
  }
  return {
    id,
    status: "ok",
    message: `Bun ${actual} satisfies required ${requirement}`,
  };
}

export function parseCompatSpec(raw: unknown): SpecParseResult {
  if (!isObject(raw)) return { error: "compat-spec.json root must be an object" };
  if (!isObject(raw.repositories)) {
    return { error: "compat-spec.json: repositories must be an object" };
  }
  const repositories: DoctorRepoSpec[] = [];
  for (const [name, value] of Object.entries(raw.repositories)) {
    if (!isObject(value))
      return { error: `compat-spec.json: repository ${name} must be an object` };
    if (typeof value.slug !== "string" || value.slug.trim().length === 0) {
      return { error: `compat-spec.json: repository ${name} is missing a valid slug` };
    }
    if (typeof value.pinnedSha !== "string" || !SHA_RE.test(value.pinnedSha)) {
      return { error: `compat-spec.json: repository ${name} pinnedSha must be a 40-hex SHA` };
    }
    const checkout =
      typeof value.checkout === "string" && value.checkout.trim().length > 0
        ? value.checkout
        : `../${name}`;
    repositories.push({ name, slug: value.slug, checkout, pinnedSha: value.pinnedSha });
  }
  if (repositories.length === 0) {
    return { error: "compat-spec.json: repositories must not be empty" };
  }
  repositories.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const enginePins = isObject(raw.enginePins) ? raw.enginePins : null;
  const enginePin =
    enginePins && isObject(enginePins["uia-core-001"]) ? enginePins["uia-core-001"] : null;
  if (!enginePin) {
    return { error: 'compat-spec.json: enginePins["uia-core-001"] is missing' };
  }
  if (typeof enginePin.commit !== "string" || !SHA_RE.test(enginePin.commit)) {
    return { error: 'compat-spec.json: enginePins["uia-core-001"].commit must be a 40-hex SHA' };
  }
  return { spec: { repositories, enginePin: { name: "uia-core-001", commit: enginePin.commit } } };
}

export function checkSiblingPresent(input: {
  name: string;
  slug: string;
  path: string;
  pinnedSha: string;
  present: boolean;
}): CheckResult {
  const id = `sibling:${input.name}`;
  if (input.present) {
    return { id, status: "ok", message: `sibling checkout present at ${input.path}` };
  }
  return {
    id,
    status: "fail",
    message: `missing sibling checkout at ${input.path}; run 'git clone https://github.com/${input.slug}.git ${input.path} && git -C ${input.path} checkout ${input.pinnedSha}'`,
  };
}

export function checkHeadPin(input: {
  name: string;
  path: string;
  pinnedSha: string;
  present: boolean;
  head: string | null;
  error?: string | null;
}): CheckResult {
  const id = `head:${input.name}`;
  if (!input.present) {
    return {
      id,
      status: "warn",
      message: `HEAD check skipped: missing checkout at ${input.path}`,
    };
  }
  if (input.head === null) {
    return {
      id,
      status: "fail",
      message: `cannot read git HEAD in ${input.path}: ${input.error ?? "unknown error"}; ensure it is a valid git checkout`,
    };
  }
  if (input.head !== input.pinnedSha) {
    return {
      id,
      status: "fail",
      message: `HEAD ${input.head} does not match pinned ${input.pinnedSha}; run 'git -C ${input.path} checkout ${input.pinnedSha}'`,
    };
  }
  return {
    id,
    status: "ok",
    message: `HEAD matches pinned ${input.pinnedSha}`,
  };
}

export function requiredDependencies(manifest: PackageManifest | null): string[] {
  if (!manifest) return [];
  const names = new Set<string>();
  for (const field of [manifest.dependencies, manifest.devDependencies]) {
    if (field && typeof field === "object" && !Array.isArray(field)) {
      for (const name of Object.keys(field)) names.add(name);
    }
  }
  return [...names].sort();
}

export function checkDependencies(input: {
  name: string;
  path: string;
  present: boolean;
  manifest: PackageManifest | null;
  isInstalled: (dependency: string) => boolean;
}): CheckResult {
  const id = `deps:${input.name}`;
  if (!input.present) {
    return {
      id,
      status: "warn",
      message: `dependency check skipped: checkout missing at ${input.path}`,
    };
  }
  if (input.manifest === null) {
    return {
      id,
      status: "ok",
      message: `no package.json at ${input.path}; no dependencies to check`,
    };
  }
  const required = requiredDependencies(input.manifest);
  const missing = required.filter((dependency) => !input.isInstalled(dependency));
  if (missing.length > 0) {
    return {
      id,
      status: "fail",
      message: `missing ${missing.length} dependencies in ${input.path}: ${missing.join(", ")}; run 'bun install' in ${input.path}`,
    };
  }
  if (required.length === 0) {
    return {
      id,
      status: "ok",
      message: `no direct dependencies declared in ${input.path}`,
    };
  }
  return {
    id,
    status: "ok",
    message: `all ${required.length} direct dependencies installed in ${input.path}`,
  };
}

export function checkEngineWorktree(input: {
  pinName: string;
  commit: string;
  path: string;
  basePath: string;
  basePresent: boolean;
  exists: boolean;
  hasGitMetadata: boolean;
  hasNodeModules: boolean;
  head: string | null;
  headError?: string | null;
}): CheckResult {
  const id = `engine-worktree:${input.pinName}`;
  if (!SHA_RE.test(input.commit)) {
    return {
      id,
      status: "fail",
      message: `invalid engine pin '${input.commit}' in compat-spec.json; expected a 40-hex commit SHA`,
    };
  }
  if (!input.basePresent) {
    return {
      id,
      status: "warn",
      message: `engine worktree check skipped: contract-builder checkout missing at ${input.basePath}`,
    };
  }
  const short = input.commit.slice(0, 12);
  if (!input.exists) {
    return {
      id,
      status: "warn",
      message: `engine worktree for ${short} is not provisioned at ${input.path}; 'bun run verify:all' creates it automatically, or create it manually at ${input.commit}`,
    };
  }
  if (!input.hasGitMetadata) {
    return {
      id,
      status: "fail",
      message: `engine worktree path exists but is not a git worktree: ${input.path}; remove it with 'rm -rf ${input.path}' and rerun 'bun run verify:all'`,
    };
  }
  if (input.head === null) {
    return {
      id,
      status: "fail",
      message: `cannot read git HEAD of engine worktree ${input.path}: ${input.headError ?? "unknown error"}; remove it and rerun 'bun run verify:all'`,
    };
  }
  if (input.head !== input.commit) {
    return {
      id,
      status: "fail",
      message: `engine worktree HEAD ${input.head} does not match pinned ${input.commit}; run 'git -C ${input.path} checkout ${input.commit}' or recreate the worktree`,
    };
  }
  if (!input.hasNodeModules) {
    return {
      id,
      status: "warn",
      message: `engine worktree at ${input.path} is missing node_modules; 'bun run verify:all' installs it automatically (or run 'bun install' in ${input.path})`,
    };
  }
  return {
    id,
    status: "ok",
    message: `engine worktree for ${short} is available at ${input.path}`,
  };
}

export function summarize(results: CheckResult[]): { ok: number; warn: number; fail: number } {
  const counts = { ok: 0, warn: 0, fail: 0 };
  for (const result of results) counts[result.status]++;
  return counts;
}

export function exitCodeFor(results: CheckResult[]): number {
  return results.some((result) => result.status === "fail") ? 1 : 0;
}

export function formatCheckResult(result: CheckResult): string {
  return `[${result.status}] ${result.id}: ${result.message}`;
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readJson(path: string): { value: unknown; error: string | null } {
  try {
    return { value: JSON.parse(readFileSync(path, "utf8")), error: null };
  } catch (err) {
    return { value: null, error: (err as Error).message };
  }
}

function gitHead(dir: string): { head: string | null; error: string | null } {
  try {
    const head = execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return { head, error: null };
  } catch (err) {
    const e = err as { stderr?: string; message?: string };
    return { head: null, error: (e.stderr ?? e.message ?? "git rev-parse failed").trim() };
  }
}

function loadManifest(dir: string): {
  exists: boolean;
  manifest: PackageManifest | null;
  error: string | null;
} {
  const path = resolve(dir, "package.json");
  if (!existsSync(path)) return { exists: false, manifest: null, error: null };
  const parsed = readJson(path);
  if (parsed.error) return { exists: true, manifest: null, error: parsed.error };
  if (!isObject(parsed.value)) {
    return { exists: true, manifest: null, error: "package.json root must be an object" };
  }
  return { exists: true, manifest: parsed.value as PackageManifest, error: null };
}

function resolveSibling(root: string, name: string, checkout: string): string {
  const primary = resolve(root, checkout);
  if (existsSync(primary)) return primary;
  const local = resolve(root, name);
  if (existsSync(local)) return local;
  return primary;
}

function main(): number {
  const results: CheckResult[] = [];
  const packageFile = readJson(PACKAGE_PATH);
  let controlManifest: PackageManifest | null = null;
  if (packageFile.error) {
    results.push({
      id: "package-json",
      status: "fail",
      message: `cannot read ${PACKAGE_PATH}: ${packageFile.error}; fix package.json`,
    });
  } else if (!isObject(packageFile.value)) {
    results.push({
      id: "package-json",
      status: "fail",
      message: `${PACKAGE_PATH} root must be an object; fix package.json`,
    });
  } else {
    controlManifest = packageFile.value as PackageManifest;
  }

  const requirement =
    controlManifest &&
    isObject(controlManifest.engines) &&
    typeof controlManifest.engines.bun === "string"
      ? controlManifest.engines.bun
      : "";
  results.push(checkBunVersion(Bun.version, requirement));

  if (controlManifest) {
    results.push(
      checkDependencies({
        name: "control-plane",
        path: ROOT,
        present: true,
        manifest: controlManifest,
        isInstalled: (dependency) => existsSync(resolve(ROOT, "node_modules", dependency)),
      }),
    );
  }

  let spec: DoctorSpec | null = null;
  const specFile = readJson(SPEC_PATH);
  if (specFile.error) {
    results.push({
      id: "compat-spec",
      status: "fail",
      message: `cannot read ${SPEC_PATH}: ${specFile.error}; fix compat-spec.json`,
    });
  } else {
    const parsed = parseCompatSpec(specFile.value);
    if ("error" in parsed) {
      results.push({
        id: "compat-spec",
        status: "fail",
        message: `${parsed.error}; fix compat-spec.json`,
      });
    } else {
      spec = parsed.spec;
      results.push({
        id: "compat-spec",
        status: "ok",
        message: `${spec.repositories.length} pinned repositories and engine pin loaded from compat-spec.json`,
      });
    }
  }

  if (spec) {
    for (const repo of spec.repositories) {
      const path = resolveSibling(ROOT, repo.name, repo.checkout);
      const present = isDirectory(path);
      results.push(
        checkSiblingPresent({
          name: repo.name,
          slug: repo.slug,
          path,
          pinnedSha: repo.pinnedSha,
          present,
        }),
      );

      let head: string | null = null;
      let headError: string | null = null;
      if (present) {
        const git = gitHead(path);
        head = git.head;
        headError = git.error;
      }
      results.push(
        checkHeadPin({
          name: repo.name,
          path,
          pinnedSha: repo.pinnedSha,
          present,
          head,
          error: headError,
        }),
      );

      if (!present) {
        results.push(
          checkDependencies({
            name: repo.name,
            path,
            present: false,
            manifest: null,
            isInstalled: () => false,
          }),
        );
        continue;
      }
      const manifest = loadManifest(path);
      if (manifest.error) {
        results.push({
          id: `deps:${repo.name}`,
          status: "fail",
          message: `cannot read package.json in ${path}: ${manifest.error}; fix or remove it`,
        });
        continue;
      }
      results.push(
        checkDependencies({
          name: repo.name,
          path,
          present: true,
          manifest: manifest.manifest,
          isInstalled: (dependency) => existsSync(resolve(path, "node_modules", dependency)),
        }),
      );
    }

    const contractBuilder = spec.repositories.find((repo) => repo.name === "contract-builder");
    const basePath = contractBuilder
      ? resolveSibling(ROOT, contractBuilder.name, contractBuilder.checkout)
      : resolveSibling(ROOT, "contract-builder", "../contract-builder");
    const basePresent = isDirectory(basePath);
    const worktreePath = resolve(
      basePath,
      "..",
      ".cb-engine-worktrees",
      spec.enginePin.commit.slice(0, 12),
    );
    const worktreeExists = isDirectory(worktreePath);
    const hasGitMetadata = worktreeExists && existsSync(resolve(worktreePath, ".git"));
    const hasNodeModules = worktreeExists && isDirectory(resolve(worktreePath, "node_modules"));
    let worktreeHead: string | null = null;
    let worktreeHeadError: string | null = null;
    if (worktreeExists && hasGitMetadata) {
      const git = gitHead(worktreePath);
      worktreeHead = git.head;
      worktreeHeadError = git.error;
    }
    results.push(
      checkEngineWorktree({
        pinName: spec.enginePin.name,
        commit: spec.enginePin.commit,
        path: worktreePath,
        basePath,
        basePresent,
        exists: worktreeExists,
        hasGitMetadata,
        hasNodeModules,
        head: worktreeHead,
        headError: worktreeHeadError,
      }),
    );
  }

  for (const result of results) console.log(formatCheckResult(result));
  const counts = summarize(results);
  console.log("");
  console.log(`doctor: ${counts.ok} ok, ${counts.warn} warn, ${counts.fail} fail`);
  if (exitCodeFor(results) !== 0) {
    console.error("doctor: fix the failed checks above before running 'bun run verify:full'");
    return 1;
  }
  console.log("doctor: environment is ready for 'bun run verify:full'");
  return 0;
}

if (import.meta.main) {
  process.exitCode = main();
}
