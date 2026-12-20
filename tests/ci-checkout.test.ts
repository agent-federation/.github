import { expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
// Both workflows inline the checkout script: a local composite action cannot
// run before the repository is checked out. The parity assertion below keeps
// the two copies synchronized.
const workflowPaths = [".github/workflows/control-plane.yml", ".github/workflows/integration.yml"];

type CheckoutStep = { text: string; script: string };

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function extractCheckoutStep(workflowPath: string): CheckoutStep {
  const lines = readFileSync(resolve(root, workflowPath), "utf8").split(/\r?\n/);
  const start = lines.findIndex((line) => /^\s+- name: Check out\b/.test(line));
  expect(start).toBeGreaterThanOrEqual(0);
  const startIndent = indentOf(lines[start]!);

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trimStart().startsWith("- name:") && indentOf(line) <= startIndent) {
      end = i;
      break;
    }
  }

  const stepLines = lines.slice(start, end);
  const runIndex = stepLines.findIndex((line) => /^\s+run: \|\s*$/.test(line));
  expect(runIndex).toBeGreaterThanOrEqual(0);
  const runIndent = indentOf(stepLines[runIndex]!);

  const body: string[] = [];
  for (let i = runIndex + 1; i < stepLines.length; i++) {
    const line = stepLines[i]!;
    if (line.trim() === "") {
      body.push("");
      continue;
    }
    if (indentOf(line) <= runIndent) break;
    body.push(line);
  }

  const contentIndent = Math.min(
    ...body.filter((line) => line.trim()).map((line) => indentOf(line)),
  );
  const script = `${body
    .map((line) => (line.trim() === "" ? "" : line.slice(contentIndent)))
    .join("\n")
    .trimEnd()}\n`;
  return { text: stepLines.join("\n"), script };
}

type GitResult = { status: number; stdout: string; stderr: string };

function git(cwd: string, args: string[], env: Record<string, string> = {}): GitResult {
  const result = Bun.spawnSync(["git", ...args], {
    cwd,
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    status: result.exitCode ?? 1,
    stdout: result.stdout.toString().trim(),
    stderr: result.stderr.toString().trim(),
  };
}

function gitOk(cwd: string, args: string[], env: Record<string, string> = {}): string {
  const result = git(cwd, args, env);
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout;
}

type Fixture = { dir: string; remote: string; work: string };

function createFixture(objectFormat: "sha1" | "sha256" = "sha1"): Fixture {
  const dir = mkdtempSync(join(tmpdir(), "ci-checkout-"));
  const remote = join(dir, "remote.git");
  const work = join(dir, "work");
  gitOk(dir, ["init", "-q", "--bare", `--object-format=${objectFormat}`, remote]);
  gitOk(dir, ["init", "-q", `--object-format=${objectFormat}`, work]);
  gitOk(work, ["config", "user.name", "Test"]);
  gitOk(work, ["config", "user.email", "test@example.com"]);
  gitOk(work, ["config", "commit.gpgsign", "false"]);
  gitOk(work, ["remote", "add", "origin", remote]);
  return { dir, remote, work };
}

function commitFile(work: string, file: string, content: string, message: string): string {
  writeFileSync(join(work, file), content);
  gitOk(work, ["add", "--", file]);
  gitOk(work, ["commit", "-q", "-m", message]);
  return gitOk(work, ["rev-parse", "HEAD"]);
}

function push(work: string, refspec: string, force = false, remote = "origin"): void {
  gitOk(work, ["push", "-q", ...(force ? ["--force"] : []), remote, refspec]);
}

function workspace(dir: string, name: string): string {
  const path = join(dir, name);
  mkdirSync(path);
  return path;
}

function canFetchSha(
  dir: string,
  remote: string,
  sha: string,
  objectFormat: "sha1" | "sha256" = "sha1",
): boolean {
  const client = mkdtempSync(join(dir, "fetch-client-"));
  gitOk(dir, ["init", "-q", `--object-format=${objectFormat}`, client]);
  gitOk(client, ["remote", "add", "origin", remote]);
  return git(client, ["fetch", "--no-tags", "--depth=1", "origin", sha]).status === 0;
}

type RemoteMapping = { repo: string; remote: string };

function runCheckout(
  script: string,
  cwd: string,
  env: Record<string, string>,
  mappingOrMappings: RemoteMapping | RemoteMapping[],
  pathPrepend?: string,
): GitResult {
  const mappings = Array.isArray(mappingOrMappings) ? mappingOrMappings : [mappingOrMappings];
  const childEnv: Record<string, string | undefined> = {
    ...process.env,
    ...env,
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_COUNT: String(mappings.length),
  };
  for (const [index, mapping] of mappings.entries()) {
    childEnv[`GIT_CONFIG_KEY_${index}`] = `url.file://${mapping.remote}.insteadOf`;
    childEnv[`GIT_CONFIG_VALUE_${index}`] = `https://github.com/${mapping.repo}.git`;
  }
  if (pathPrepend) {
    childEnv.PATH = `${pathPrepend}:${process.env.PATH ?? ""}`;
  }
  const result = Bun.spawnSync(["bash", "-c", script], {
    cwd,
    env: childEnv,
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    status: result.exitCode ?? 1,
    stdout: result.stdout.toString().trim(),
    stderr: result.stderr.toString().trim(),
  };
}

function createStrictGitShim(dir: string, rejectedRemotes: string[]): string {
  const realGit = Bun.which("git");
  if (!realGit) throw new Error("git executable not found");
  const binDir = join(dir, "strict-git");
  mkdirSync(binDir);
  const shim = `#!/bin/bash
prev=""
for arg in "$@"; do
  for remote in ${rejectedRemotes.join(" ")}; do
    if [[ "$prev" == "$remote" && "$arg" =~ ^[0-9a-f]{40}([0-9a-f]{24})?$ ]]; then
      echo "fatal: remote error: upload-pack: not our ref $arg" >&2
      exit 1
    fi
  done
  prev="$arg"
done
exec "${realGit}" "$@"
`;
  writeFileSync(join(binDir, "git"), shim, { mode: 0o755 });
  return binDir;
}

const steps = workflowPaths.map((path) => ({ path, ...extractCheckoutStep(path) }));
const script = steps[0]!.script;

test("both workflows keep the fork-safe checkout env and identical logic", () => {
  const dollar = "$";
  for (const step of steps) {
    expect(step.text).toContain(
      `CHECKOUT_REPO: ${dollar}{{ github.event.pull_request.head.repo.full_name || github.repository }}`,
    );
    expect(step.text).toContain(
      `CHECKOUT_REF: ${dollar}{{ github.event.pull_request.head.ref || github.ref_name }}`,
    );
    expect(step.text).toContain(
      `CHECKOUT_REF_TYPE: ${dollar}{{ github.event.pull_request.head.ref && 'branch' || github.ref_type || 'branch' }}`,
    );
    expect(step.text).toContain(
      `CHECKOUT_SHA: ${dollar}{{ github.event.pull_request.head.sha || github.sha }}`,
    );
    expect(step.text).toContain(`CHECKOUT_BASE_REPO: ${dollar}{{ github.repository }}`);
    expect(step.text).toContain(
      `CHECKOUT_PR: ${dollar}{{ github.event.pull_request.number || '' }}`,
    );
    expect(step.text).toContain(`"https://github.com/${dollar}{CHECKOUT_REPO}.git"`);
    expect(step.script.length).toBeGreaterThan(200);
  }
  expect(steps[1]!.script).toBe(steps[0]!.script);
  const syntax = Bun.spawnSync(["bash", "-n"], {
    stdin: new TextEncoder().encode(script),
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(syntax.exitCode).toBe(0);
});

test("checks out the exact event SHA after the branch moves", () => {
  const fixture = createFixture();
  try {
    const eventSha = commitFile(fixture.work, "marker.txt", "event\n", "event");
    push(fixture.work, "HEAD:refs/heads/main");
    const movedSha = commitFile(fixture.work, "marker.txt", "moved\n", "moved");
    push(fixture.work, "HEAD:refs/heads/main");
    expect(movedSha).not.toBe(eventSha);

    const ws = workspace(fixture.dir, "checkout");
    const result = runCheckout(
      script,
      ws,
      { CHECKOUT_REPO: "acme/demo", CHECKOUT_REF: "main", CHECKOUT_SHA: eventSha },
      { repo: "acme/demo", remote: fixture.remote },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(gitOk(ws, ["rev-parse", "HEAD"])).toBe(eventSha);
    expect(readFileSync(join(ws, "marker.txt"), "utf8")).toBe("event\n");
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test("checks out the exact event SHA after a push-event force-push", () => {
  const fixture = createFixture();
  try {
    const eventSha = commitFile(fixture.work, "marker.txt", "original\n", "original");
    push(fixture.work, "HEAD:refs/heads/main");
    gitOk(fixture.work, ["checkout", "-q", "--orphan", "replacement"]);
    gitOk(fixture.work, ["rm", "-rf", "-q", "."]);
    const replacementSha = commitFile(fixture.work, "other.txt", "replacement\n", "replacement");
    push(fixture.work, "HEAD:refs/heads/main", true);
    expect(replacementSha).not.toBe(eventSha);
    expect(
      git(fixture.dir, [
        "--git-dir",
        fixture.remote,
        "merge-base",
        "--is-ancestor",
        eventSha,
        replacementSha,
      ]).status,
    ).not.toBe(0);

    const ws = workspace(fixture.dir, "checkout");
    const result = runCheckout(
      script,
      ws,
      {
        CHECKOUT_REPO: "acme/demo",
        CHECKOUT_REF: "main",
        CHECKOUT_SHA: eventSha,
        CHECKOUT_BASE_REPO: "acme/demo",
        CHECKOUT_PR: "",
      },
      { repo: "acme/demo", remote: fixture.remote },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(gitOk(ws, ["rev-parse", "HEAD"])).toBe(eventSha);
    expect(readFileSync(join(ws, "marker.txt"), "utf8")).toBe("original\n");
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test("supports fork PR checkout from the fork repository", () => {
  const base = createFixture();
  const fork = createFixture();
  try {
    const baseSha = commitFile(base.work, "base.txt", "base\n", "base");
    push(base.work, "HEAD:refs/heads/main");
    expect(baseSha).not.toBe("");

    const eventSha = commitFile(fork.work, "marker.txt", "fork-event\n", "fork event");
    push(fork.work, "HEAD:refs/heads/feature/x");
    const movedSha = commitFile(fork.work, "marker.txt", "fork-moved\n", "fork moved");
    push(fork.work, "HEAD:refs/heads/feature/x");
    expect(movedSha).not.toBe(eventSha);

    const ws = workspace(base.dir, "checkout");
    const result = runCheckout(
      script,
      ws,
      { CHECKOUT_REPO: "contributor/demo", CHECKOUT_REF: "feature/x", CHECKOUT_SHA: eventSha },
      { repo: "contributor/demo", remote: fork.remote },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(gitOk(ws, ["rev-parse", "HEAD"])).toBe(eventSha);
    expect(readFileSync(join(ws, "marker.txt"), "utf8")).toBe("fork-event\n");
  } finally {
    rmSync(base.dir, { recursive: true, force: true });
    rmSync(fork.dir, { recursive: true, force: true });
  }
});

test("recovers a force-pushed fork event SHA from the base PR ref when the fork rejects unreachable objects", () => {
  const fixture = createFixture();
  const forkRemote = join(fixture.dir, "fork.git");
  try {
    gitOk(fixture.dir, ["init", "-q", "--bare", forkRemote]);
    gitOk(fixture.work, ["remote", "add", "fork", forkRemote]);
    commitFile(fixture.work, "base.txt", "base\n", "base");
    push(fixture.work, "HEAD:refs/heads/main");

    gitOk(fixture.work, ["checkout", "-q", "-b", "feature/x"]);
    const eventSha = commitFile(fixture.work, "marker.txt", "event\n", "event");
    push(fixture.work, "HEAD:refs/heads/feature/x", false, "fork");
    push(fixture.work, "HEAD:refs/pull/7/head");

    gitOk(fixture.work, ["checkout", "-q", "--orphan", "replacement"]);
    gitOk(fixture.work, ["rm", "-rf", "-q", "."]);
    const replacementSha = commitFile(fixture.work, "marker.txt", "replacement\n", "replacement");
    push(fixture.work, "HEAD:refs/heads/feature/x", true, "fork");
    expect(replacementSha).not.toBe(eventSha);

    expect(
      gitOk(fixture.dir, [
        "--git-dir",
        fixture.remote,
        "for-each-ref",
        "--contains",
        eventSha,
        "--format=%(refname)",
      ]),
    ).toBe("refs/pull/7/head");
    expect(canFetchSha(fixture.dir, forkRemote, eventSha)).toBe(true);
    const shimDir = createStrictGitShim(fixture.dir, ["head"]);
    const ws = workspace(fixture.dir, "checkout");
    const result = runCheckout(
      script,
      ws,
      {
        CHECKOUT_REPO: "contributor/demo",
        CHECKOUT_REF: "feature/x",
        CHECKOUT_SHA: eventSha,
        CHECKOUT_BASE_REPO: "acme/demo",
        CHECKOUT_PR: "7",
      },
      [
        { repo: "contributor/demo", remote: forkRemote },
        { repo: "acme/demo", remote: fixture.remote },
      ],
      shimDir,
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toContain("not our ref");
    expect(gitOk(ws, ["rev-parse", "HEAD"])).toBe(eventSha);
    expect(readFileSync(join(ws, "marker.txt"), "utf8")).toBe("event\n");
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test("recovers a dangling force-pushed event SHA from the base repository by exact SHA", () => {
  const fixture = createFixture();
  const forkRemote = join(fixture.dir, "fork.git");
  try {
    gitOk(fixture.dir, ["init", "-q", "--bare", forkRemote]);
    gitOk(fixture.work, ["remote", "add", "fork", forkRemote]);
    commitFile(fixture.work, "base.txt", "base\n", "base");
    push(fixture.work, "HEAD:refs/heads/main");

    gitOk(fixture.work, ["checkout", "-q", "-b", "feature/x"]);
    const eventSha = commitFile(fixture.work, "marker.txt", "event\n", "event");
    push(fixture.work, "HEAD:refs/heads/feature/x", false, "fork");
    push(fixture.work, "HEAD:refs/pull/7/head");

    gitOk(fixture.work, ["checkout", "-q", "--orphan", "replacement"]);
    gitOk(fixture.work, ["rm", "-rf", "-q", "."]);
    const replacementSha = commitFile(fixture.work, "marker.txt", "replacement\n", "replacement");
    push(fixture.work, "HEAD:refs/heads/feature/x", true, "fork");
    push(fixture.work, "HEAD:refs/pull/7/head", true);
    expect(replacementSha).not.toBe(eventSha);

    // The event SHA is retained in the base object store but is no longer
    // reachable from any branch or PR ref in either repository.
    expect(
      gitOk(fixture.dir, [
        "--git-dir",
        fixture.remote,
        "for-each-ref",
        "--contains",
        eventSha,
        "--format=%(refname)",
      ]),
    ).toBe("");
    expect(
      git(fixture.dir, ["--git-dir", fixture.remote, "cat-file", "-e", `${eventSha}^{commit}`])
        .status,
    ).toBe(0);

    // Model a fork remote that no longer has the unreachable object at all.
    gitOk(fixture.dir, ["--git-dir", forkRemote, "reflog", "expire", "--expire=now", "--all"]);
    gitOk(fixture.dir, ["--git-dir", forkRemote, "gc", "--prune=now"]);
    expect(canFetchSha(fixture.dir, forkRemote, eventSha)).toBe(false);

    const ws = workspace(fixture.dir, "checkout");
    const result = runCheckout(
      script,
      ws,
      {
        CHECKOUT_REPO: "contributor/demo",
        CHECKOUT_REF: "feature/x",
        CHECKOUT_SHA: eventSha,
        CHECKOUT_BASE_REPO: "acme/demo",
        CHECKOUT_PR: "7",
      },
      [
        { repo: "contributor/demo", remote: forkRemote },
        { repo: "acme/demo", remote: fixture.remote },
      ],
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("refs/pull/7/head no longer points at");
    expect(gitOk(ws, ["rev-parse", "HEAD"])).toBe(eventSha);
    expect(readFileSync(join(ws, "marker.txt"), "utf8")).toBe("event\n");
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test("push-event force-push fails clearly when the server rejects the unreachable SHA", () => {
  const fixture = createFixture();
  try {
    const eventSha = commitFile(fixture.work, "marker.txt", "event\n", "event");
    push(fixture.work, "HEAD:refs/heads/main");
    gitOk(fixture.work, ["checkout", "-q", "--orphan", "replacement"]);
    gitOk(fixture.work, ["rm", "-rf", "-q", "."]);
    const replacementSha = commitFile(fixture.work, "marker.txt", "replacement\n", "replacement");
    push(fixture.work, "HEAD:refs/heads/main", true);
    expect(replacementSha).not.toBe(eventSha);

    const shimDir = createStrictGitShim(fixture.dir, ["origin"]);
    const ws = workspace(fixture.dir, "checkout");
    const result = runCheckout(
      script,
      ws,
      {
        CHECKOUT_REPO: "acme/demo",
        CHECKOUT_REF: "main",
        CHECKOUT_SHA: eventSha,
        CHECKOUT_PR: "",
      },
      { repo: "acme/demo", remote: fixture.remote },
      shimDir,
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("not our ref");
    expect(result.stdout).toContain("Unable to fetch commit");
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test("supports SHA-256 repository object format", () => {
  const fixture = createFixture("sha256");
  try {
    const eventSha = commitFile(fixture.work, "marker.txt", "sha256\n", "sha256");
    expect(eventSha).toHaveLength(64);
    push(fixture.work, "HEAD:refs/heads/main");
    commitFile(fixture.work, "marker.txt", "moved\n", "moved");
    push(fixture.work, "HEAD:refs/heads/main");

    const ws = workspace(fixture.dir, "checkout");
    const result = runCheckout(
      script,
      ws,
      { CHECKOUT_REPO: "acme/demo", CHECKOUT_REF: "main", CHECKOUT_SHA: eventSha },
      { repo: "acme/demo", remote: fixture.remote },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(gitOk(ws, ["rev-parse", "HEAD"])).toBe(eventSha);
    expect(readFileSync(join(ws, "marker.txt"), "utf8")).toBe("sha256\n");
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test("rejects unsafe inputs without executing shell content or touching the workspace", () => {
  const fixture = createFixture();
  try {
    const validSha = commitFile(fixture.work, "marker.txt", "valid\n", "valid");
    push(fixture.work, "HEAD:refs/heads/main");
    const valid = {
      CHECKOUT_REPO: "acme/demo",
      CHECKOUT_REF: "main",
      CHECKOUT_REF_TYPE: "branch",
      CHECKOUT_SHA: validSha,
    };
    const cases: Array<[string, Record<string, string>]> = [
      ["sha command substitution", { ...valid, CHECKOUT_SHA: "$(touch pwned)" }],
      ["sha shell separator", { ...valid, CHECKOUT_SHA: `${validSha}; touch pwned` }],
      ["sha too short", { ...valid, CHECKOUT_SHA: validSha.slice(0, 39) }],
      ["sha uppercase", { ...valid, CHECKOUT_SHA: validSha.toUpperCase() }],
      ["repo shell separator", { ...valid, CHECKOUT_REPO: "acme/demo; touch pwned" }],
      ["repo option injection", { ...valid, CHECKOUT_REPO: "--upload-pack=touch pwned/foo" }],
      ["repo parent segment", { ...valid, CHECKOUT_REPO: "../demo" }],
      ["repo current segment", { ...valid, CHECKOUT_REPO: "./demo" }],
      ["repo missing", { ...valid, CHECKOUT_REPO: "" }],
      ["base repo shell separator", { ...valid, CHECKOUT_BASE_REPO: "acme/base; touch pwned" }],
      ["base repo parent segment", { ...valid, CHECKOUT_BASE_REPO: "../base" }],
      ["pr shell separator", { ...valid, CHECKOUT_PR: "7; touch pwned" }],
      ["pr non numeric", { ...valid, CHECKOUT_PR: "7abc" }],
      ["ref type shell separator", { ...valid, CHECKOUT_REF_TYPE: "tag; touch pwned" }],
      ["ref type invalid", { ...valid, CHECKOUT_REF_TYPE: "pull" }],
      ["sha missing", { ...valid, CHECKOUT_SHA: "" }],
    ];
    let index = 0;
    for (const [name, env] of cases) {
      const ws = workspace(fixture.dir, `unsafe-${index++}`);
      const result = runCheckout(script, ws, env, {
        repo: "acme/demo",
        remote: fixture.remote,
      });
      expect(result.status, name).not.toBe(0);
      expect(existsSync(join(ws, "pwned")), name).toBe(false);
      expect(readdirSync(ws), name).toEqual([]);
    }
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test("validates CHECKOUT_REF only when the ref fallback is attempted", () => {
  const fixture = createFixture();
  try {
    const eventSha = commitFile(fixture.work, "marker.txt", "event\n", "event");
    push(fixture.work, "HEAD:refs/heads/main");
    const shimDir = createStrictGitShim(fixture.dir, ["origin"]);
    const cases: Array<[string, string]> = [
      ["ref shell separator", "main; touch pwned"],
      ["ref command substitution", "$(touch pwned)"],
      ["ref option injection", "--upload-pack=touch pwned"],
      ["ref missing", ""],
    ];
    let index = 0;
    for (const [name, ref] of cases) {
      const ws = workspace(fixture.dir, `invalid-ref-${index++}`);
      const result = runCheckout(
        script,
        ws,
        {
          CHECKOUT_REPO: "acme/demo",
          CHECKOUT_REF: ref,
          CHECKOUT_SHA: eventSha,
        },
        { repo: "acme/demo", remote: fixture.remote },
        shimDir,
      );
      expect(result.status, name).not.toBe(0);
      expect(existsSync(join(ws, "pwned")), name).toBe(false);
      expect(result.stdout, name).toContain("skipping ref-history fallback");
      expect(result.stdout, name).toContain("Unable to fetch commit");
    }
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test("does not validate CHECKOUT_REF when the exact-SHA fetch succeeds", () => {
  const fixture = createFixture();
  try {
    const eventSha = commitFile(fixture.work, "marker.txt", "tag\n", "tag");
    push(fixture.work, "HEAD:refs/heads/main");
    const cases: Array<[string, string]> = [
      ["tag", "v1..0"],
      ["tag", "release.lock"],
      ["branch", "bad..branch"],
    ];
    let index = 0;
    for (const [refType, ref] of cases) {
      const ws = workspace(fixture.dir, `invalid-ref-fetch-${index++}`);
      const result = runCheckout(
        script,
        ws,
        {
          CHECKOUT_REPO: "acme/demo",
          CHECKOUT_REF: ref,
          CHECKOUT_REF_TYPE: refType,
          CHECKOUT_SHA: eventSha,
        },
        { repo: "acme/demo", remote: fixture.remote },
      );
      expect(result.status, `${refType}:${ref}`).toBe(0);
      expect(gitOk(ws, ["rev-parse", "HEAD"])).toBe(eventSha);
      expect(readFileSync(join(ws, "marker.txt"), "utf8")).toBe("tag\n");
    }
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test("recovers a tag event SHA from refs/tags when direct SHA fetch is rejected", () => {
  const fixture = createFixture();
  try {
    commitFile(fixture.work, "base.txt", "base\n", "base");
    push(fixture.work, "HEAD:refs/heads/main");
    const eventSha = commitFile(fixture.work, "marker.txt", "tagged\n", "tagged");
    push(fixture.work, "HEAD:refs/tags/v1.0");
    const shimDir = createStrictGitShim(fixture.dir, ["origin"]);
    const ws = workspace(fixture.dir, "checkout");
    const result = runCheckout(
      script,
      ws,
      {
        CHECKOUT_REPO: "acme/demo",
        CHECKOUT_REF: "v1.0",
        CHECKOUT_REF_TYPE: "tag",
        CHECKOUT_SHA: eventSha,
      },
      { repo: "acme/demo", remote: fixture.remote },
      shimDir,
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("Trying refs/tags/v1.0 on origin");
    expect(gitOk(ws, ["rev-parse", "HEAD"])).toBe(eventSha);
    expect(readFileSync(join(ws, "marker.txt"), "utf8")).toBe("tagged\n");
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});
