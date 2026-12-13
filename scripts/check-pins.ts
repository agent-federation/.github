#!/usr/bin/env bun
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");

function sibling(name: string): string {
  const candidates = [resolve(ROOT, "..", name), resolve(ROOT, name)];
  for (const c of candidates) if (existsSync(c)) return c;
  return candidates[0]!;
}
const SPEC_PATH = resolve(ROOT, "compat-spec.json");

type RepoPin = { pinnedSha: string };
type Spec = {
  repositories: Record<string, RepoPin>;
  enginePins: Record<string, { commit: string }>;
};

function loadJson<T>(p: string): T {
  return JSON.parse(readFileSync(p, "utf8")) as T;
}

function gitHead(dir: string): string | null {
  try {
    return execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function main(): void {
  if (!existsSync(SPEC_PATH)) {
    console.error("compat-spec.json not found");
    process.exit(1);
  }
  const spec = loadJson<Spec>(SPEC_PATH);

  const errors: string[] = [];
  let checked = 0;

  // --- trust-aware-agent-gateway/docs/pins.json ---
  const gwRoot = sibling("trust-aware-agent-gateway");
  const gwPinsPath = resolve(gwRoot, "docs/pins.json");
  if (existsSync(gwPinsPath)) {
    const pins = loadJson<Record<string, { sha?: string }>>(gwPinsPath);
    const cbExpected = spec.repositories["contract-builder"]!.pinnedSha;
    const uiaExpected = spec.repositories.uia!.pinnedSha;
    if (pins["contract-builder"]?.sha !== cbExpected) {
      errors.push(
        `gateway pins contract-builder.sha ${pins["contract-builder"]?.sha ?? "<missing>"} != compat-spec ${cbExpected}`,
      );
    }
    if (pins.uia?.sha !== uiaExpected) {
      errors.push(
        `gateway pins uia.sha ${pins.uia?.sha ?? "<missing>"} != compat-spec ${uiaExpected}`,
      );
    }
    checked++;
    console.log("checked gateway docs/pins.json");
  } else {
    console.log("skip: gateway checkout not present");
  }

  // --- uia/contracts/core-001/engine.lock.json ---
  const uiaRoot = sibling("uia");
  const lockPath = resolve(uiaRoot, "contracts/core-001/engine.lock.json");
  if (existsSync(lockPath)) {
    const lock = loadJson<{ commit?: string }>(lockPath);
    const expected = spec.enginePins["uia-core-001"]!.commit;
    if (lock.commit !== expected) {
      errors.push(
        `uia engine.lock commit ${lock.commit ?? "<missing>"} != compat-spec ${expected}`,
      );
    }
    checked++;
    console.log("checked uia engine.lock.json");
  } else {
    console.log("skip: uia checkout not present");
  }

  // --- git HEAD of sibling checkouts (when pinned to a full SHA) ---
  const headChecks: Array<[string, string]> = [
    ["contract-builder", sibling("contract-builder")],
    ["uia", uiaRoot],
  ];
  for (const [name, dir] of headChecks) {
    const expected = spec.repositories[name]!.pinnedSha;
    if (!/^[0-9a-f]{40}$/.test(expected)) continue;
    if (!existsSync(dir)) continue;
    const head = gitHead(dir);
    if (head === null) continue;
    if (head !== expected) {
      errors.push(`${name} HEAD ${head} != pinned ${expected}`);
    } else {
      console.log(`${name} HEAD matches pin`);
    }
  }

  if (errors.length > 0) {
    console.error("pin drift detected:");
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`check-pins: OK (${checked} remote pin file(s) checked)`);
}

main();
