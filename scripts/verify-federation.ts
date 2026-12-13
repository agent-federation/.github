#!/usr/bin/env bun
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const SPEC_PATH = resolve(ROOT, "compat-spec.json");

function sibling(name: string): string {
  const candidates = [resolve(ROOT, "..", name), resolve(ROOT, name)];
  for (const c of candidates) if (existsSync(c)) return c;
  return candidates[0]!;
}

type Gate = { id: string; name: string; command: string; repos: string[] };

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
  const spec = parsed as { repositories?: unknown; integrationGates?: unknown };
  if (!spec.repositories || typeof spec.repositories !== "object") {
    console.error("compat-spec.json: repositories must be an object");
    process.exit(1);
  }
  if (!Array.isArray(spec.integrationGates)) {
    console.error("compat-spec.json: integrationGates must be an array");
    process.exit(1);
  }
  const repos = spec.repositories as Record<string, unknown>;
  const gates: Gate[] = [];
  const ids = new Set<string>();
  for (const [index, raw] of spec.integrationGates.entries()) {
    if (!raw || typeof raw !== "object") {
      console.error(`integrationGates[${index}] must be an object`);
      process.exit(1);
    }
    const gate = raw as Record<string, unknown>;
    if (typeof gate.id !== "string" || gate.id.length === 0) {
      console.error(`integrationGates[${index}].id must be a non-empty string`);
      process.exit(1);
    }
    if (ids.has(gate.id)) {
      console.error(`duplicate integration gate id: ${gate.id}`);
      process.exit(1);
    }
    ids.add(gate.id);
    if (typeof gate.name !== "string" || gate.name.length === 0) {
      console.error(`${gate.id}: name must be a non-empty string`);
      process.exit(1);
    }
    if (typeof gate.command !== "string" || gate.command.length === 0) {
      console.error(`${gate.id}: command must be a non-empty string`);
      process.exit(1);
    }
    if (!Array.isArray(gate.repos) || gate.repos.some((r) => typeof r !== "string")) {
      console.error(`${gate.id}: repos must be an array of strings`);
      process.exit(1);
    }
    for (const repo of gate.repos as string[]) {
      if (!(repo in repos)) {
        console.error(`${gate.id}: unknown repository dependency ${repo}`);
        process.exit(1);
      }
    }
    gates.push({
      id: gate.id,
      name: gate.name,
      command: gate.command,
      repos: gate.repos as string[],
    });
  }
  if (gates.length === 0) {
    console.error("compat-spec.json: integrationGates must not be empty");
    process.exit(1);
  }
  return { repositories: repos, integrationGates: gates };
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

function resolveCommand(command: string, repos: Record<string, unknown>): string {
  let resolved = command;
  const repoNames = Object.keys(repos).sort((a, b) => b.length - a.length);
  for (const repo of repoNames) {
    const path = sibling(repo);
    resolved = resolved.replaceAll(`$PWD/../${repo}`, path);
    resolved = resolved.replaceAll(`../${repo}`, path);
  }
  const temp = process.env.CB_PAP_PACKAGE;
  if (temp) resolved = resolved.replaceAll("/tmp/cb-pap-package", temp);
  return resolved;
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

      const result = spawnSync("/bin/bash", ["-c", resolveCommand(gate.command, repositories)], {
        cwd: ROOT,
        env,
        encoding: "utf8",
        timeout: 10 * 60 * 1000,
      });

      const stdout = result.stdout ?? "";
      const stderr = result.stderr ?? "";
      if (stdout.length > 0) process.stdout.write(stdout);
      if (stderr.length > 0) process.stderr.write(stderr);

      const skipSignal = /\bskip(ped)?\b/i.test(stdout) || /\bskip(ped)?\b/i.test(stderr);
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
