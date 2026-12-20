#!/usr/bin/env bun
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import {
  type Gate,
  hasSkipSignal,
  parseFederationSpec,
  resolveCommand,
} from "./federation-helpers.js";

const ROOT = resolve(import.meta.dir, "..");
const SPEC_PATH = resolve(ROOT, "compat-spec.json");

function sibling(name: string): string {
  const candidates = [resolve(ROOT, "..", name), resolve(ROOT, name)];
  for (const c of candidates) if (existsSync(c)) return c;
  return candidates[0]!;
}

function loadSpec(): { repositories: Record<string, unknown>; integrationGates: Gate[] } {
  if (!existsSync(SPEC_PATH)) {
    console.error("compat-spec.json not found");
    process.exit(1);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(SPEC_PATH, "utf8"));
  } catch (err) {
    console.error(`compat-spec.json is invalid JSON: ${(err as Error).message}`);
    process.exit(1);
  }
  const result = parseFederationSpec(parsed);
  if (!result.ok) {
    console.error(result.error);
    process.exit(1);
  }
  return { repositories: result.repositories, integrationGates: result.integrationGates };
}

function ensureEngineWorktree(): string {
  const uiaRoot = sibling("uia");
  const lockPath = resolve(uiaRoot, "contracts/core-001/engine.lock.json");
  const lock = JSON.parse(readFileSync(lockPath, "utf8")) as { commit: string };
  const commit = lock.commit;
  const cbRoot = sibling("contract-builder");
  const worktreeRoot = resolve(cbRoot, "..", ".cb-engine-worktrees");
  mkdirSync(worktreeRoot, { recursive: true });
  const worktreePath = resolve(worktreeRoot, commit.slice(0, 12));
  if (!existsSync(worktreePath)) {
    execFileSync("git", ["-C", cbRoot, "worktree", "add", worktreePath, commit], {
      stdio: "inherit",
    });
  }
  if (!existsSync(resolve(worktreePath, "node_modules"))) {
    execFileSync("bun", ["install"], { cwd: worktreePath, stdio: "inherit" });
  }
  return worktreePath;
}

function resolveGateCommand(command: string, repos: Record<string, unknown>): string {
  const repoPaths: Record<string, string> = {};
  for (const repo of Object.keys(repos)) repoPaths[repo] = sibling(repo);
  return resolveCommand(command, repoPaths, process.env.CB_PAP_PACKAGE);
}

function ensureCheckouts(gates: Gate[]): void {
  const needed = new Set<string>();
  for (const gate of gates) for (const repo of gate.repos) needed.add(repo);
  const missing = [...needed].filter((repo) => !existsSync(sibling(repo as string)));
  if (missing.length > 0) {
    console.error("verify-federation: missing sibling checkouts:");
    for (const repo of missing) console.error(`  - ${repo} (${sibling(repo)})`);
    process.exit(1);
  }
}

function main(): void {
  const { repositories, integrationGates } = loadSpec();
  ensureCheckouts(integrationGates);

  const tempPackageDir = mkdtempSync(resolve(tmpdir(), "agent-federation-cb-pap-"));
  process.env.CB_PAP_PACKAGE = tempPackageDir;

  const env: NodeJS.ProcessEnv = { ...process.env };
  env.GATEWAY_CB_ROOT = sibling("contract-builder");
  env.GATEWAY_UIA_ROOT = sibling("uia");
  env.CB_ROOT = sibling("contract-builder");
  env.UIA_ROOT = sibling("uia");
  env.GATEWAY_ROOT = sibling("trust-aware-agent-gateway");

  let success = true;
  try {
    for (const gate of integrationGates) {
      console.log(`\n=== ${gate.id}: ${gate.name} ===`);
      if (gate.repos.includes("uia")) {
        env.UIA_ENGINE_ROOT = ensureEngineWorktree();
      }

      const result = spawnSync(
        "/bin/bash",
        ["-c", resolveGateCommand(gate.command, repositories)],
        {
          cwd: ROOT,
          env,
          encoding: "utf8",
          timeout: 10 * 60 * 1000,
        },
      );

      const stdout = result.stdout ?? "";
      const stderr = result.stderr ?? "";
      if (stdout.length > 0) process.stdout.write(stdout);
      if (stderr.length > 0) process.stderr.write(stderr);

      const skipSignal = hasSkipSignal(stdout, stderr);
      if (result.status !== 0) {
        console.error(`${gate.id}: FAIL (exit ${result.status ?? "unknown"})`);
        success = false;
        break;
      }
      if (skipSignal) {
        console.error(`${gate.id}: output contains 'skip'; failing closed`);
        success = false;
        break;
      }
      console.log(`${gate.id}: PASS`);
    }

    if (success) {
      console.log("\nverify-federation: ALL GATES PASS");
    } else {
      process.exitCode = 1;
    }
  } finally {
    rmSync(tempPackageDir, { recursive: true, force: true });
  }

  if (!success) process.exit(1);
}

main();
