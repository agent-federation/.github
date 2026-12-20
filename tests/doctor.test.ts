import { describe, expect, test } from "bun:test";
import {
  checkBunVersion,
  checkDependencies,
  checkEngineWorktree,
  checkHeadPin,
  checkSiblingPresent,
  exitCodeFor,
  formatCheckResult,
  parseCompatSpec,
  requiredDependencies,
  summarize,
} from "../scripts/doctor.js";

const PINNED = "ffe2e91c033100c84ecf6414ab180a45b32ed058";

describe("Bun version check", () => {
  test("accepts versions satisfying the requirement", () => {
    expect(checkBunVersion("1.4.4", ">=1.4.0").status).toBe("ok");
    expect(checkBunVersion("1.4.0", ">=1.4.0").status).toBe("ok");
    expect(checkBunVersion("2.0.0", ">=1.4.0").status).toBe("ok");
  });

  test("rejects an older Bun with an upgrade instruction", () => {
    const result = checkBunVersion("1.3.9", ">=1.4.0");
    expect(result.id).toBe("bun-version");
    expect(result.status).toBe("fail");
    expect(result.message).toContain("1.3.9");
    expect(result.message).toContain("bun upgrade");
  });

  test("supports exact, greater-than, bounds and compound requirements", () => {
    expect(checkBunVersion("1.4.2", "=1.4.2").status).toBe("ok");
    expect(checkBunVersion("1.4.2", "1.4.2").status).toBe("ok");
    expect(checkBunVersion("1.4.2", "=1.4.3").status).toBe("fail");
    expect(checkBunVersion("1.4.2", ">1.4.2").status).toBe("fail");
    expect(checkBunVersion("1.4.3", ">1.4.2").status).toBe("ok");
    expect(checkBunVersion("1.4.2", "<2.0.0").status).toBe("ok");
    expect(checkBunVersion("2.0.0", "<2.0.0").status).toBe("fail");
    expect(checkBunVersion("1.5.0", ">=1.4.0 <2.0.0").status).toBe("ok");
    expect(checkBunVersion("2.0.0", ">=1.4.0 <2.0.0").status).toBe("fail");
  });

  test("rejects malformed or missing requirements and versions", () => {
    expect(checkBunVersion("1.4.2", "").status).toBe("fail");
    expect(checkBunVersion("1.4.2", "latest").message).toContain("engines.bun");
    expect(checkBunVersion("not-a-version", ">=1.4.0").status).toBe("fail");
    expect(checkBunVersion(null, ">=1.4.0").status).toBe("fail");
  });

  test("uses Bun's prerelease ordering", () => {
    expect(checkBunVersion("1.4.0-beta.1", ">=1.4.0").status).toBe("fail");
    expect(checkBunVersion("1.4.0-beta.1", ">=1.4.0-beta.1").status).toBe("ok");
  });
});

describe("sibling checkout presence", () => {
  test("reports present checkout", () => {
    const result = checkSiblingPresent({
      name: "uia",
      slug: "agent-federation/uia",
      path: "/work/uia",
      pinnedSha: PINNED,
      present: true,
    });
    expect(result).toEqual({
      id: "sibling:uia",
      status: "ok",
      message: "sibling checkout present at /work/uia",
    });
  });

  test("reports missing checkout with clone and checkout instructions", () => {
    const result = checkSiblingPresent({
      name: "uia",
      slug: "agent-federation/uia",
      path: "/work/uia",
      pinnedSha: PINNED,
      present: false,
    });
    expect(result.id).toBe("sibling:uia");
    expect(result.status).toBe("fail");
    expect(result.message).toContain("/work/uia");
    expect(result.message).toContain("git clone https://github.com/agent-federation/uia.git");
    expect(result.message).toContain(PINNED);
  });
});

describe("HEAD pin check", () => {
  test("reports matching HEAD", () => {
    const result = checkHeadPin({
      name: "uia",
      path: "/work/uia",
      pinnedSha: PINNED,
      present: true,
      head: PINNED,
    });
    expect(result.id).toBe("head:uia");
    expect(result.status).toBe("ok");
    expect(result.message).toContain(PINNED);
  });

  test("reports mismatch with a checkout command", () => {
    const result = checkHeadPin({
      name: "uia",
      path: "/work/uia",
      pinnedSha: PINNED,
      present: true,
      head: "0".repeat(40),
    });
    expect(result.id).toBe("head:uia");
    expect(result.status).toBe("fail");
    expect(result.message).toContain("0".repeat(40));
    expect(result.message).toContain("git -C /work/uia checkout");
  });

  test("reports unreadable HEAD as failure", () => {
    const result = checkHeadPin({
      name: "uia",
      path: "/work/uia",
      pinnedSha: PINNED,
      present: true,
      head: null,
      error: "not a git repository",
    });
    expect(result.status).toBe("fail");
    expect(result.message).toContain("not a git repository");
  });

  test("warns and skips when checkout is absent", () => {
    const result = checkHeadPin({
      name: "uia",
      path: "/work/uia",
      pinnedSha: PINNED,
      present: false,
      head: null,
    });
    expect(result.status).toBe("warn");
    expect(result.message).toContain("missing checkout");
  });
});

describe("dependency check", () => {
  test("reports all direct dependencies installed", () => {
    const installed = new Set(["typescript", "@types/bun"]);
    const result = checkDependencies({
      name: "control-plane",
      path: "/work",
      present: true,
      manifest: { devDependencies: { typescript: "5.9.3", "@types/bun": "1.4.4" } },
      isInstalled: (dependency) => installed.has(dependency),
    });
    expect(result.id).toBe("deps:control-plane");
    expect(result.status).toBe("ok");
    expect(result.message).toContain("all 2 direct dependencies installed");
  });

  test("lists missing dependencies with an install instruction", () => {
    const result = checkDependencies({
      name: "uia",
      path: "/work/uia",
      present: true,
      manifest: {
        dependencies: { zod: "4.0.0" },
        devDependencies: { typescript: "5.9.3", zod: "4.0.0" },
      },
      isInstalled: (dependency) => dependency === "zod",
    });
    expect(result.id).toBe("deps:uia");
    expect(result.status).toBe("fail");
    expect(result.message).toContain("typescript");
    expect(result.message).toContain("bun install");
    expect(result.message).not.toContain("zod");
  });

  test("handles repositories without a package.json", () => {
    const result = checkDependencies({
      name: "docs",
      path: "/work/docs",
      present: true,
      manifest: null,
      isInstalled: () => false,
    });
    expect(result.status).toBe("ok");
    expect(result.message).toContain("no package.json");
  });

  test("handles manifests without dependencies", () => {
    const result = checkDependencies({
      name: "docs",
      path: "/work/docs",
      present: true,
      manifest: {},
      isInstalled: () => false,
    });
    expect(result.status).toBe("ok");
    expect(result.message).toContain("no direct dependencies");
  });

  test("warns and skips when checkout is absent", () => {
    const result = checkDependencies({
      name: "uia",
      path: "/work/uia",
      present: false,
      manifest: null,
      isInstalled: () => false,
    });
    expect(result.status).toBe("warn");
    expect(result.message).toContain("checkout missing");
  });

  test("deduplicates and sorts dependency names", () => {
    expect(
      requiredDependencies({
        dependencies: { zod: "4.0.0" },
        devDependencies: { "@types/bun": "1.4.4", zod: "4.0.0" },
      }),
    ).toEqual(["@types/bun", "zod"]);
  });
});

describe("engine worktree check", () => {
  const base = {
    pinName: "uia-core-001",
    commit: PINNED,
    path: "/work/.cb-engine-worktrees/ffe2e91c0331",
    basePath: "/work/contract-builder",
    basePresent: true,
    exists: true,
    hasGitMetadata: true,
    hasNodeModules: true,
    head: PINNED,
  };

  test("reports an available worktree", () => {
    const result = checkEngineWorktree(base);
    expect(result.id).toBe("engine-worktree:uia-core-001");
    expect(result.status).toBe("ok");
    expect(result.message).toContain("ffe2e91c0331");
  });

  test("warns when the worktree is not provisioned yet", () => {
    const result = checkEngineWorktree({
      ...base,
      exists: false,
      hasGitMetadata: false,
      hasNodeModules: false,
      head: null,
    });
    expect(result.status).toBe("warn");
    expect(result.message).toContain("bun run verify:all");
    expect(result.message).toContain(base.path);
  });

  test("fails when the path is not a git worktree", () => {
    const result = checkEngineWorktree({ ...base, hasGitMetadata: false });
    expect(result.status).toBe("fail");
    expect(result.message).toContain("not a git worktree");
    expect(result.message).toContain("rm -rf");
  });

  test("fails when the worktree HEAD differs from the pin", () => {
    const result = checkEngineWorktree({ ...base, head: "0".repeat(40) });
    expect(result.status).toBe("fail");
    expect(result.message).toContain("does not match pinned");
  });

  test("fails when the worktree HEAD cannot be read", () => {
    const result = checkEngineWorktree({
      ...base,
      head: null,
      headError: "git error",
    });
    expect(result.status).toBe("fail");
    expect(result.message).toContain("git error");
  });

  test("warns when node_modules is missing from the worktree", () => {
    const result = checkEngineWorktree({ ...base, hasNodeModules: false });
    expect(result.status).toBe("warn");
    expect(result.message).toContain("node_modules");
    expect(result.message).toContain("bun install");
  });

  test("warns and skips when contract-builder is absent", () => {
    const result = checkEngineWorktree({ ...base, basePresent: false });
    expect(result.status).toBe("warn");
    expect(result.message).toContain("contract-builder");
  });

  test("fails on an invalid engine pin", () => {
    const result = checkEngineWorktree({ ...base, commit: "not-a-sha" });
    expect(result.status).toBe("fail");
    expect(result.message).toContain("invalid engine pin");
  });
});

describe("compat-spec parsing", () => {
  test("parses repositories and the engine pin", () => {
    const parsed = parseCompatSpec({
      repositories: {
        uia: {
          slug: "agent-federation/uia",
          checkout: "../uia",
          pinnedSha: PINNED,
        },
      },
      enginePins: {
        "uia-core-001": {
          repository: "agent-federation/uia",
          commit: "d44f585481bdbfcea9852d45f1b7eacb05baf750",
        },
      },
    });
    expect("spec" in parsed).toBe(true);
    if (!("spec" in parsed)) return;
    expect(parsed.spec.repositories).toHaveLength(1);
    expect(parsed.spec.repositories[0]?.checkout).toBe("../uia");
    expect(parsed.spec.enginePin.commit).toBe("d44f585481bdbfcea9852d45f1b7eacb05baf750");
    expect(parsed.spec.enginePin.repository).toBe("agent-federation/uia");
  });

  test("defaults checkout to the sibling convention", () => {
    const parsed = parseCompatSpec({
      repositories: {
        uia: { slug: "agent-federation/uia", pinnedSha: PINNED },
      },
      enginePins: {
        "uia-core-001": {
          repository: "agent-federation/uia",
          commit: "d44f585481bdbfcea9852d45f1b7eacb05baf750",
        },
      },
    });
    if (!("spec" in parsed)) throw new Error(parsed.error);
    expect(parsed.spec.repositories[0]?.checkout).toBe("../uia");
  });

  test("rejects malformed repositories and missing or unlisted engine pins", () => {
    const validPin = {
      repository: "agent-federation/uia",
      commit: "d44f585481bdbfcea9852d45f1b7eacb05baf750",
    };
    expect("error" in parseCompatSpec({})).toBe(true);
    expect(
      "error" in
        parseCompatSpec({
          repositories: { uia: { slug: "agent-federation/uia", pinnedSha: "bad" } },
          enginePins: { "uia-core-001": validPin },
        }),
    ).toBe(true);
    expect(
      "error" in
        parseCompatSpec({
          repositories: { uia: { slug: "agent-federation/uia", pinnedSha: PINNED } },
          enginePins: {},
        }),
    ).toBe(true);
    expect(
      "error" in
        parseCompatSpec({
          repositories: { uia: { slug: "agent-federation/uia", pinnedSha: PINNED } },
          enginePins: { "uia-core-001": { commit: validPin.commit } },
        }),
    ).toBe(true);
    expect(
      "error" in
        parseCompatSpec({
          repositories: { uia: { slug: "agent-federation/uia", pinnedSha: PINNED } },
          enginePins: {
            "uia-core-001": { ...validPin, repository: "agent-federation/other" },
          },
        }),
    ).toBe(true);
  });
});

describe("result reporting", () => {
  test("summarizes statuses and exits non-zero only on failure", () => {
    const results = [
      { id: "a", status: "ok" as const, message: "ok" },
      { id: "b", status: "warn" as const, message: "warn" },
    ];
    expect(summarize(results)).toEqual({ ok: 1, warn: 1, fail: 0 });
    expect(exitCodeFor(results)).toBe(0);

    const failing = [...results, { id: "c", status: "fail" as const, message: "fail" }];
    expect(summarize(failing)).toEqual({ ok: 1, warn: 1, fail: 1 });
    expect(exitCodeFor(failing)).toBe(1);
  });

  test("formats check results", () => {
    expect(
      formatCheckResult({ id: "bun-version", status: "ok", message: "Bun 1.4.4 is ready" }),
    ).toBe("[ok] bun-version: Bun 1.4.4 is ready");
  });
});
