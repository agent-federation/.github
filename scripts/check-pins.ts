#!/usr/bin/env bun
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const SPEC_PATH = resolve(ROOT, "compat-spec.json");

const strict =
  process.argv.includes("--strict") ||
  process.env.CHECK_PINS_STRICT === "1" ||
  process.env.STRICT === "1";

type RepoSpec = { pinnedSha: string; checkout: string; trackingRef?: string };
type Spec = {
  repositories: Record<string, RepoSpec>;
  enginePins: Record<string, { commit: string }>;
};

function loadJson<T>(p: string): T {
  return JSON.parse(readFileSync(p, "utf8")) as T;
}

function sibling(name: string): string {
  const candidates = [resolve(ROOT, "..", name), resolve(ROOT, name)];
  for (const c of candidates) if (existsSync(c)) return c;
  return candidates[0]!;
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

function isSha(value: string): boolean {
  return /^[0-9a-f]{40}$/.test(value);
}

function main(): void {
  if (!existsSync(SPEC_PATH)) {
    console.error("compat-spec.json not found");
    process.exit(1);
  }

  let spec: Spec;
  try {
    spec = loadJson<Spec>(SPEC_PATH);
  } catch (err) {
    console.error(`compat-spec.json is invalid JSON: ${(err as Error).message}`);
    process.exit(1);
  }

  // Validate the engine pin before any file or checkout checks.
  const enginePins = spec.enginePins as unknown;
  const enginePin =
    enginePins && typeof enginePins === "object"
      ? (enginePins as Record<string, unknown>)["uia-core-001"]
      : undefined;
  const engineCommit =
    enginePin && typeof enginePin === "object"
      ? (enginePin as Record<string, unknown>).commit
      : undefined;
  if (typeof engineCommit !== "string" || engineCommit.length === 0) {
    console.error('compat-spec.json: enginePins["uia-core-001"].commit is missing or empty');
    process.exit(1);
  }
  if (!isSha(engineCommit)) {
    console.error(
      `compat-spec.json: enginePins["uia-core-001"].commit is not a 40-hex SHA (${engineCommit})`,
    );
    process.exit(1);
  }

  const errors: string[] = [];
  let checked = 0;
  let skipped = 0;
  let failed = 0;

  // Validate immutable pin format.
  for (const [name, repo] of Object.entries(spec.repositories)) {
    if (!isSha(repo.pinnedSha)) {
      failed++;
      errors.push(`${name}: pinnedSha is not a 40-hex SHA (${repo.pinnedSha})`);
    }
  }
  if (Object.keys(spec.repositories).length > 0 && errors.length === 0) {
    // Count spec validation as one checked item.
    checked++;
  }

  // --- trust-aware-agent-gateway/docs/pins.json ---
  const gwRoot = sibling("trust-aware-agent-gateway");
  const gwPinsPath = resolve(gwRoot, "docs/pins.json");
  if (!existsSync(gwPinsPath)) {
    if (strict) {
      failed++;
      errors.push(`gateway pins file missing: ${gwPinsPath}`);
    } else {
      skipped++;
      console.log(`skip: gateway pins file not present (${gwPinsPath})`);
    }
  } else {
    try {
      const pins = loadJson<Record<string, { sha?: string }>>(gwPinsPath);
      const cbExpected = spec.repositories["contract-builder"]?.pinnedSha;
      const uiaExpected = spec.repositories.uia?.pinnedSha;
      if (cbExpected && pins["contract-builder"]?.sha !== cbExpected) {
        failed++;
        errors.push(
          `gateway pins contract-builder.sha ${pins["contract-builder"]?.sha ?? "<missing>"} != compat-spec ${cbExpected}`,
        );
      }
      if (uiaExpected && pins.uia?.sha !== uiaExpected) {
        failed++;
        errors.push(
          `gateway pins uia.sha ${pins.uia?.sha ?? "<missing>"} != compat-spec ${uiaExpected}`,
        );
      }
      checked++;
      console.log("checked gateway docs/pins.json");
    } catch (err) {
      failed++;
      errors.push(`gateway pins file unreadable: ${(err as Error).message}`);
    }
  }

  // --- uia/contracts/core-001/engine.lock.json ---
  const uiaRoot = sibling("uia");
  const lockPath = resolve(uiaRoot, "contracts/core-001/engine.lock.json");
  if (!existsSync(lockPath)) {
    if (strict) {
      failed++;
      errors.push(`uia engine lock missing: ${lockPath}`);
    } else {
      skipped++;
      console.log(`skip: uia engine lock not present (${lockPath})`);
    }
  } else {
    try {
      const lock = loadJson<{ commit?: string }>(lockPath);
      const expected = spec.enginePins["uia-core-001"]?.commit;
      if (expected && lock.commit !== expected) {
        failed++;
        errors.push(
          `uia engine.lock commit ${lock.commit ?? "<missing>"} != compat-spec ${expected}`,
        );
      }
      checked++;
      console.log("checked uia engine.lock.json");
    } catch (err) {
      failed++;
      errors.push(`uia engine lock unreadable: ${(err as Error).message}`);
    }
  }

  // --- git HEAD of sibling checkouts ---
  for (const [name, repo] of Object.entries(spec.repositories)) {
    const dir = sibling(name);
    const expected = repo.pinnedSha;
    if (!isSha(expected)) continue;
    if (!existsSync(dir)) {
      if (strict) {
        failed++;
        errors.push(`${name}: checkout missing (${dir})`);
      } else {
        skipped++;
        console.log(`skip: ${name} checkout not present (${dir})`);
      }
      continue;
    }
    const { head, error } = gitHead(dir);
    if (error) {
      failed++;
      errors.push(`${name}: git HEAD inspection failed: ${error}`);
      continue;
    }
    if (head !== expected) {
      failed++;
      errors.push(`${name}: HEAD ${head} != pinned ${expected}`);
    } else {
      checked++;
      console.log(`${name}: HEAD matches pin`);
    }
  }

  console.log(`check-pins: checked=${checked} skipped=${skipped} failed=${failed}`);

  if (failed > 0) {
    console.error("pin verification failed:");
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  if (strict && skipped > 0) {
    console.error("strict mode: required inputs were skipped");
    process.exit(1);
  }
}

main();
