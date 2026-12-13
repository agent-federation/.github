#!/usr/bin/env bun
import { execFileSync, execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");

function sibling(name: string): string {
  const candidates = [resolve(ROOT, "..", name), resolve(ROOT, name)];
  for (const c of candidates) if (existsSync(c)) return c;
  return candidates[0]!;
}

type Gate = {
  id: string;
  name: string;
  command: string;
  repos: string[];
  env?: Record<string, string>;
};

const GATES: Gate[] = [
  {
    id: "GATE-1",
    name: "UIA CORE-001 check",
    command: `cd ${sibling("uia")} && bun run core001:check`,
    repos: ["uia", "contract-builder"],
    env: { UIA_ENGINE_ROOT: "__ENGINE_WORKTREE__" },
  },
  {
    id: "GATE-2",
    name: "CB->PAP pack & verify roundtrip",
    command: `rm -rf /tmp/cb-pap-package && cd ${sibling("contract-builder")} && bun run pack:core000 --out /tmp/cb-pap-package && cd ${sibling("pap-verifier")} && bun run pap verify /tmp/cb-pap-package`,
    repos: ["contract-builder", "pap-verifier"],
  },
  {
    id: "GATE-3",
    name: "Gateway end-to-end demo",
    command: `cd ${sibling("trust-aware-agent-gateway")} && GATEWAY_CB_ROOT=${sibling("contract-builder")} GATEWAY_UIA_ROOT=${sibling("uia")} GATEWAY_ENVIRONMENT=demo bun run demo`,
    repos: ["trust-aware-agent-gateway", "contract-builder", "uia"],
  },
];

const REPO_PATHS: Record<string, string> = {
  "contract-builder": sibling("contract-builder"),
  uia: sibling("uia"),
  "pap-verifier": sibling("pap-verifier"),
  "contract-builder-independent": sibling("contract-builder-independent"),
  "trust-aware-agent-gateway": sibling("trust-aware-agent-gateway"),
};

function ensureCheckouts(): void {
  const missing: string[] = [];
  for (const [name, dir] of Object.entries(REPO_PATHS)) {
    if (!existsSync(dir)) missing.push(name);
  }
  // Only require repos used by gates.
  const needed = new Set<string>();
  for (const g of GATES) for (const r of g.repos) needed.add(r);
  const missingNeeded = [...needed].filter((r) => !existsSync(REPO_PATHS[r]!));
  if (missingNeeded.length > 0) {
    console.error("verify-federation: missing sibling checkouts:");
    for (const r of missingNeeded) console.error(`  - ${r} (${REPO_PATHS[r]})`);
    process.exit(1);
  }
}

function ensureEngineWorktree(): string {
  const uiaRoot = sibling("uia");
  const lockPath = resolve(uiaRoot, "contracts/core-001/engine.lock.json");
  const lock = JSON.parse(readFileSync(lockPath, "utf8")) as { commit: string };
  const commit = lock.commit;
  const cbRoot = sibling("contract-builder");
  const worktreePath = resolve(cbRoot, "..", ".cb-engine-worktrees", commit.slice(0, 12));
  if (!existsSync(worktreePath)) {
    mkdirSync(resolve(cbRoot, "..", ".cb-engine-worktrees"), { recursive: true });
    execFileSync("git", ["-C", cbRoot, "worktree", "add", worktreePath, commit], {
      stdio: "inherit",
    });
  }
  if (!existsSync(resolve(worktreePath, "node_modules"))) {
    execFileSync("bun", ["install"], { cwd: worktreePath, stdio: "inherit" });
  }
  return worktreePath;
}

function runGate(gate: Gate): void {
  console.log(`\n=== ${gate.id}: ${gate.name} ===`);
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (gate.env) {
    for (const [k, v] of Object.entries(gate.env)) {
      env[k] = v === "__ENGINE_WORKTREE__" ? ensureEngineWorktree() : v;
    }
  }
  try {
    const out = execSync(gate.command, {
      cwd: ROOT,
      encoding: "utf8",
      env,
      stdio: ["inherit", "pipe", "pipe"],
      timeout: 10 * 60 * 1000,
      shell: "/bin/bash",
    });
    process.stdout.write(out);
    // Fail closed on any skip signal in output.
    if (/\bskip(ped)?\b/i.test(out)) {
      console.error(`${gate.id}: output contains 'skip'; failing closed`);
      process.exit(1);
    }
    console.log(`${gate.id}: PASS`);
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; status?: number };
    if (e.stdout) process.stdout.write(e.stdout);
    if (e.stderr) process.stderr.write(e.stderr);
    console.error(`${gate.id}: FAIL (exit ${e.status ?? "unknown"})`);
    process.exit(1);
  }
}

function main(): void {
  ensureCheckouts();
  for (const gate of GATES) runGate(gate);
  console.log("\nverify-federation: ALL GATES PASS");
}

main();
