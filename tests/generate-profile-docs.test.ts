import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  type CompatSpec,
  applyGeneratedBlock,
  BEGIN_MARKER,
  END_MARKER,
  LLMS_BEGIN_MARKER,
  LLMS_END_MARKER,
  readPathArg,
  renderRepositoryIndex,
  renderRepositoryInventory,
} from "../scripts/generate-profile-docs.js";

const spec: CompatSpec = {
  repositories: {
    b: { slug: "o/b", role: "R2", provides: ["p2"], consumes: ["c2"] },
    a: { slug: "o/a", role: "R1", provides: ["p1|special", "x\\y"], consumes: [] },
  },
};

describe("generate-profile-docs rendering", () => {
  test("renders rows sorted by slug", () => {
    const out = renderRepositoryIndex(spec);
    expect(out.indexOf("o/a")).toBeLessThan(out.indexOf("o/b"));
  });

  test("different object insertion orders produce identical output", () => {
    const s1: CompatSpec = {
      repositories: {
        a: { slug: "o/a", role: "R", provides: ["p"], consumes: ["c"] },
        b: { slug: "o/b", role: "R2", provides: [], consumes: [] },
      },
    };
    const s2: CompatSpec = {
      repositories: {
        b: { slug: "o/b", role: "R2", provides: [], consumes: [] },
        a: { slug: "o/a", role: "R", provides: ["p"], consumes: ["c"] },
      },
    };
    expect(renderRepositoryIndex(s1)).toBe(renderRepositoryIndex(s2));
  });

  test("different array input orders produce identical output", () => {
    const s1: CompatSpec = {
      repositories: [
        { slug: "o/b", role: "R2", provides: [], consumes: [] },
        { slug: "o/a", role: "R", provides: [], consumes: [] },
      ],
    };
    const s2: CompatSpec = {
      repositories: [
        { slug: "o/a", role: "R", provides: [], consumes: [] },
        { slug: "o/b", role: "R2", provides: [], consumes: [] },
      ],
    };
    expect(renderRepositoryIndex(s1)).toBe(renderRepositoryIndex(s2));
  });

  test("provides/consumes ordering remains stable", () => {
    const s: CompatSpec = {
      repositories: { a: { slug: "o/a", role: "R", provides: ["z", "a"], consumes: ["m", "b"] } },
    };
    const out = renderRepositoryIndex(s);
    expect(out).toContain("z, a");
    expect(out).toContain("m, b");
  });

  test("deterministic repeated rendering", () => {
    expect(renderRepositoryIndex(spec)).toBe(renderRepositoryIndex(spec));
  });

  test("escapes pipes", () => {
    expect(renderRepositoryIndex(spec)).toContain("p1\\|special");
  });

  test("escapes backslashes before pipes", () => {
    const s: CompatSpec = {
      repositories: { a: { slug: "o/a", role: "R", provides: ["foo\\|bar"], consumes: [] } },
    };
    const out = renderRepositoryIndex(s);
    // intended one backslash before pipe => escaped as \\|
    expect(out).toContain("foo\\\\\\|bar");
  });

  test("adversarial backslashes and pipes", () => {
    const cases = [
      { input: "foo|bar", expect: "foo\\|bar" },
      { input: "foo\\|bar", expect: "foo\\\\\\|bar" },
    ];
    for (const c of cases) {
      const s: CompatSpec = {
        repositories: { a: { slug: "o/a", role: "R", provides: [c.input], consumes: [] } },
      };
      const out = renderRepositoryIndex(s);
      expect(out).toContain(c.expect);
    }
  });

  test("multiple backslashes before pipe", () => {
    const input = "a\\\\|b"; // two backslashes then pipe in source? string has \\ then |
    const s: CompatSpec = {
      repositories: { a: { slug: "o/a", role: "R", provides: [input], consumes: [] } },
    };
    const out = renderRepositoryIndex(s);
    // each backslash doubled, pipe escaped
    expect(out).toContain("a\\\\\\\\\\|b");
  });

  test("CR/LF/CRLF and tabs normalized", () => {
    const input = "a\rb\nc\td\r\ne";
    const s: CompatSpec = {
      repositories: { a: { slug: "o/a", role: "R", provides: [input], consumes: [] } },
    };
    const out = renderRepositoryIndex(s);
    expect(out).toContain("a b c d e");
  });

  test("combinations", () => {
    const input = "x\\\ny|z\tw\r\nq";
    const s: CompatSpec = {
      repositories: { a: { slug: "o/a", role: "R", provides: [input], consumes: [] } },
    };
    const out = renderRepositoryIndex(s);
    expect(out).not.toContain("| |");
  });

  test("missing repositories fails", () => {
    expect(() => renderRepositoryIndex({ repositories: null } as unknown as CompatSpec)).toThrow();
  });

  test("malformed field fails", () => {
    expect(() =>
      renderRepositoryIndex({ repositories: [{ slug: "o/x" }] } as unknown as CompatSpec),
    ).toThrow();
  });

  test("duplicate slug rejected", () => {
    const s: CompatSpec = {
      repositories: [
        { slug: "o/x", role: "R", provides: [], consumes: [] },
        { slug: "o/x", role: "R2", provides: [], consumes: [] },
      ],
    };
    expect(() => renderRepositoryIndex(s)).toThrow();
  });

  test("dot/dotdot slug rejected", () => {
    for (const slug of [". /x".replace(" ", ""), "../x", "o/.", "o/.."]) {
      const s: CompatSpec = {
        repositories: { a: { slug, role: "R", provides: [], consumes: [] } },
      };
      expect(() => renderRepositoryIndex(s)).toThrow();
    }
  });
});

describe("generated block", () => {
  test("missing markers fail", () => {
    expect(() => applyGeneratedBlock("no markers", "x")).toThrow();
  });

  test("duplicate markers fail", () => {
    const r = `${BEGIN_MARKER}\n${BEGIN_MARKER}\n${END_MARKER}\n${END_MARKER}`;
    expect(() => applyGeneratedBlock(r, "x")).toThrow();
  });

  test("preserves outside content", () => {
    const readme = `before\n${BEGIN_MARKER}\nold\n${END_MARKER}\nafter`;
    const out = applyGeneratedBlock(readme, "NEW");
    expect(out).toBe(`before\n${BEGIN_MARKER}\nNEW\n${END_MARKER}\nafter`);
  });
});

describe("CLI check semantics", () => {
  test("current generated block passes check", () => {
    const dir = mkdtempSync(join(tmpdir(), "gpd-"));
    const specPath = join(dir, "spec.json");
    const readmePath = join(dir, "README.md");
    const specObj = {
      repositories: { a: { slug: "o/a", role: "R", provides: ["p"], consumes: [] } },
    };
    writeFileSync(specPath, JSON.stringify(specObj));
    // readme doesn't exist; generate will fail to read; instead create readme with markers first
    const readme = `# T\n\n${BEGIN_MARKER}\n${END_MARKER}\n`;
    writeFileSync(readmePath, readme);
    spawnSync(
      "bun",
      [resolve("scripts/generate-profile-docs.ts"), "--spec", specPath, "--readme", readmePath],
      { encoding: "utf8" },
    );
    const before = readFileSync(readmePath);
    const check = spawnSync(
      "bun",
      [
        resolve("scripts/generate-profile-docs.ts"),
        "--check",
        "--spec",
        specPath,
        "--readme",
        readmePath,
      ],
      { encoding: "utf8" },
    );
    const after = readFileSync(readmePath);
    expect(check.status).toBe(0);
    expect(before.equals(after)).toBe(true);
  });

  test("stale generated block fails check", () => {
    const dir = mkdtempSync(join(tmpdir(), "gpd-"));
    const specPath = join(dir, "spec.json");
    const readmePath = join(dir, "README.md");
    writeFileSync(
      specPath,
      JSON.stringify({
        repositories: { a: { slug: "o/a", role: "R", provides: ["p"], consumes: [] } },
      }),
    );
    const readme = `# T\n\n${BEGIN_MARKER}\nstale\n${END_MARKER}\n`;
    writeFileSync(readmePath, readme);
    const check = spawnSync(
      "bun",
      [
        resolve("scripts/generate-profile-docs.ts"),
        "--check",
        "--spec",
        specPath,
        "--readme",
        readmePath,
      ],
      { encoding: "utf8" },
    );
    expect(check.status).not.toBe(0);
  });

  test("check does not modify README bytes", () => {
    const dir = mkdtempSync(join(tmpdir(), "gpd-"));
    const specPath = join(dir, "spec.json");
    const readmePath = join(dir, "README.md");
    writeFileSync(
      specPath,
      JSON.stringify({
        repositories: { a: { slug: "o/a", role: "R", provides: ["p"], consumes: [] } },
      }),
    );
    const readme = `# T\n\n${BEGIN_MARKER}\nstale\n${END_MARKER}\n`;
    writeFileSync(readmePath, readme);
    const before = readFileSync(readmePath);
    spawnSync(
      "bun",
      [
        resolve("scripts/generate-profile-docs.ts"),
        "--check",
        "--spec",
        specPath,
        "--readme",
        readmePath,
      ],
      { encoding: "utf8" },
    );
    const after = readFileSync(readmePath);
    expect(before.equals(after)).toBe(true);
  });

  test("write mode preserves outside content", () => {
    const dir = mkdtempSync(join(tmpdir(), "gpd-"));
    const specPath = join(dir, "spec.json");
    const readmePath = join(dir, "README.md");
    writeFileSync(
      specPath,
      JSON.stringify({
        repositories: { a: { slug: "o/a", role: "R", provides: ["p"], consumes: [] } },
      }),
    );
    const readme = `BEFORE\n${BEGIN_MARKER}\nold\n${END_MARKER}\nAFTER`;
    writeFileSync(readmePath, readme);
    spawnSync(
      "bun",
      [resolve("scripts/generate-profile-docs.ts"), "--spec", specPath, "--readme", readmePath],
      { encoding: "utf8" },
    );
    const out = readFileSync(readmePath, "utf8");
    expect(out.startsWith("BEFORE\n")).toBe(true);
    expect(out.endsWith("AFTER")).toBe(true);
  });
});

describe("llms repository inventory rendering", () => {
  test("renders sorted name-to-URL bullets", () => {
    expect(renderRepositoryInventory(spec)).toBe(
      ["- a: https://github.com/o/a", "- b: https://github.com/o/b"].join("\n"),
    );
  });

  test("different object input orders produce identical output", () => {
    const s1: CompatSpec = {
      repositories: {
        a: { slug: "o/a", role: "R", provides: [], consumes: [] },
        b: { slug: "o/b", role: "R2", provides: [], consumes: [] },
      },
    };
    const s2: CompatSpec = {
      repositories: {
        b: { slug: "o/b", role: "R2", provides: [], consumes: [] },
        a: { slug: "o/a", role: "R", provides: [], consumes: [] },
      },
    };
    expect(renderRepositoryInventory(s1)).toBe(renderRepositoryInventory(s2));
  });

  test("rejects malformed slugs", () => {
    for (const slug of ["not-a-slug", "o/", "/repo", "o/..", "o/a|b"]) {
      const s: CompatSpec = {
        repositories: { a: { slug, role: "R", provides: [], consumes: [] } },
      };
      expect(() => renderRepositoryInventory(s)).toThrow();
    }
  });

  test("rejects duplicate slugs", () => {
    const s: CompatSpec = {
      repositories: [
        { slug: "o/x", role: "R", provides: [], consumes: [] },
        { slug: "o/x", role: "R2", provides: [], consumes: [] },
      ],
    };
    expect(() => renderRepositoryInventory(s)).toThrow(/duplicate repository slug/);
  });
});

describe("llms generated inventory block", () => {
  const curated = [
    "# agent-federation",
    "",
    "## Live node",
    "- Gateway: https://gateway.zae.life",
    "",
    "## Repositories",
    "- Control plane: https://github.com/agent-federation/.github",
    LLMS_BEGIN_MARKER,
    "old",
    LLMS_END_MARKER,
    "- Full inventory: https://github.com/agent-federation/.github/blob/main/docs/architecture/projects.md",
    "",
    "## Agent calling rules",
    "- On `rejected`: request `explain_conformance: true`.",
    "",
  ].join("\n");

  test("replaces only the marked block and preserves curated sections", () => {
    const out = applyGeneratedBlock(
      curated,
      "- a: https://github.com/o/a",
      LLMS_BEGIN_MARKER,
      LLMS_END_MARKER,
    );
    expect(out).toContain("## Live node\n- Gateway: https://gateway.zae.life");
    expect(out).toContain("- Control plane: https://github.com/agent-federation/.github");
    expect(out).toContain(
      "- Full inventory: https://github.com/agent-federation/.github/blob/main/docs/architecture/projects.md",
    );
    expect(out).toContain(
      "## Agent calling rules\n- On `rejected`: request `explain_conformance: true`.",
    );
    expect(out).toContain(`${LLMS_BEGIN_MARKER}\n- a: https://github.com/o/a\n${LLMS_END_MARKER}`);
    expect(out).not.toContain("\nold\n");
  });

  test("missing markers fail", () => {
    expect(() =>
      applyGeneratedBlock(
        "## Repositories\n- a: https://github.com/o/a\n",
        "- a: https://github.com/o/a",
        LLMS_BEGIN_MARKER,
        LLMS_END_MARKER,
      ),
    ).toThrow();
  });

  test("duplicate and reversed markers fail", () => {
    const duplicate = `${LLMS_BEGIN_MARKER}\n${LLMS_BEGIN_MARKER}\n${LLMS_END_MARKER}\n${LLMS_END_MARKER}`;
    expect(() => applyGeneratedBlock(duplicate, "x", LLMS_BEGIN_MARKER, LLMS_END_MARKER)).toThrow();
    const reversed = `${LLMS_END_MARKER}\n${LLMS_BEGIN_MARKER}`;
    expect(() => applyGeneratedBlock(reversed, "x", LLMS_BEGIN_MARKER, LLMS_END_MARKER)).toThrow();
  });
});

const curatedLlms = [
  "# agent-federation",
  "",
  "## Live node",
  "- Gateway: https://gateway.zae.life",
  "",
  "## Repositories",
  "- Control plane: https://github.com/agent-federation/.github",
  LLMS_BEGIN_MARKER,
  "stale",
  LLMS_END_MARKER,
  "- Full inventory: https://github.com/agent-federation/.github/blob/main/docs/architecture/projects.md",
  "",
  "## Agent calling rules",
  "- On `rejected`: request `explain_conformance: true`.",
  "",
].join("\n");

function llmsFixture(initial: string) {
  const dir = mkdtempSync(join(tmpdir(), "gpd-llms-"));
  const specPath = join(dir, "spec.json");
  const llmsPath = join(dir, "llms.txt");
  writeFileSync(
    specPath,
    JSON.stringify({
      repositories: {
        b: { slug: "o/b", role: "R2", provides: ["p2"], consumes: [] },
        a: { slug: "o/a", role: "R1", provides: ["p1"], consumes: ["c1"] },
      },
    }),
  );
  writeFileSync(llmsPath, initial);
  const run = (...extra: string[]) =>
    spawnSync(
      "bun",
      [
        resolve("scripts/generate-profile-docs.ts"),
        "--spec",
        specPath,
        "--llms",
        llmsPath,
        ...extra,
      ],
      { encoding: "utf8" },
    );
  return { llmsPath, specPath, run };
}

describe("llms CLI check semantics", () => {
  test("generate writes sorted inventory, is idempotent, and preserves curated sections", () => {
    const f = llmsFixture(curatedLlms);
    const firstRun = f.run();
    expect(firstRun.status).toBe(0);
    const generated = readFileSync(f.llmsPath, "utf8");
    expect(generated).toContain(
      `${LLMS_BEGIN_MARKER}\n- a: https://github.com/o/a\n- b: https://github.com/o/b\n${LLMS_END_MARKER}`,
    );
    expect(generated).toContain("## Live node\n- Gateway: https://gateway.zae.life");
    expect(generated).toContain("- Control plane: https://github.com/agent-federation/.github");
    expect(generated).toContain(
      "- Full inventory: https://github.com/agent-federation/.github/blob/main/docs/architecture/projects.md",
    );
    expect(generated).toContain(
      "## Agent calling rules\n- On `rejected`: request `explain_conformance: true`.",
    );
    expect(generated).not.toContain("stale");

    const secondRun = f.run();
    expect(secondRun.status).toBe(0);
    expect(readFileSync(f.llmsPath, "utf8")).toBe(generated);

    const check = f.run("--check");
    expect(check.status).toBe(0);
    expect(check.stdout).toContain("docs:check passed");
    expect(readFileSync(f.llmsPath, "utf8")).toBe(generated);
  });

  test("changed slug fails check with a useful message and does not write", () => {
    const f = llmsFixture(curatedLlms);
    expect(f.run().status).toBe(0);
    const before = readFileSync(f.llmsPath, "utf8");
    const spec = JSON.parse(readFileSync(f.specPath, "utf8"));
    spec.repositories.a.slug = "o/renamed";
    writeFileSync(f.specPath, JSON.stringify(spec));
    const check = f.run("--check");
    expect(check.status).not.toBe(0);
    expect(check.stderr).toContain(f.llmsPath);
    expect(check.stderr).toContain("stale");
    expect(check.stderr).toContain("docs:generate");
    expect(readFileSync(f.llmsPath, "utf8")).toBe(before);
  });

  test("missing repository fails check with a useful message", () => {
    const f = llmsFixture(curatedLlms);
    expect(f.run().status).toBe(0);
    const spec = JSON.parse(readFileSync(f.specPath, "utf8"));
    delete spec.repositories.b;
    writeFileSync(f.specPath, JSON.stringify(spec));
    const check = f.run("--check");
    expect(check.status).not.toBe(0);
    expect(check.stderr).toContain(f.llmsPath);
    expect(check.stderr).toContain("stale");
    expect(check.stderr).toContain("docs:generate");
  });

  test("missing markers fail generate without modifying the file", () => {
    const f = llmsFixture("## Repositories\n- original\n");
    const before = readFileSync(f.llmsPath, "utf8");
    const result = f.run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(f.llmsPath);
    expect(readFileSync(f.llmsPath, "utf8")).toBe(before);
  });

  test("both targets update together when both paths are given", () => {
    const dir = mkdtempSync(join(tmpdir(), "gpd-both-"));
    const specPath = join(dir, "spec.json");
    const readmePath = join(dir, "README.md");
    const llmsPath = join(dir, "llms.txt");
    writeFileSync(
      specPath,
      JSON.stringify({
        repositories: { a: { slug: "o/a", role: "R", provides: [], consumes: [] } },
      }),
    );
    writeFileSync(readmePath, `# T\n${BEGIN_MARKER}\nstale\n${END_MARKER}\n`);
    writeFileSync(llmsPath, curatedLlms);
    const args = [
      resolve("scripts/generate-profile-docs.ts"),
      "--spec",
      specPath,
      "--readme",
      readmePath,
      "--llms",
      llmsPath,
    ];
    const generate = spawnSync("bun", args, { encoding: "utf8" });
    expect(generate.status).toBe(0);
    expect(readFileSync(readmePath, "utf8")).toContain("o/a");
    expect(readFileSync(llmsPath, "utf8")).toContain("- a: https://github.com/o/a");
    const check = spawnSync("bun", [...args, "--check"], { encoding: "utf8" });
    expect(check.status).toBe(0);
  });
});

describe("path argument parsing", () => {
  test("returns a flag value only when it is present and not another flag", () => {
    expect(readPathArg(["--llms", "/tmp/llms.txt"], "--llms", "/default")).toBe("/tmp/llms.txt");
    expect(readPathArg(["--llms", "--check"], "--llms", "/default")).toBe("/default");
    expect(readPathArg(["--llms"], "--llms", "/default")).toBe("/default");
    expect(readPathArg(["--check"], "--llms", "/default")).toBe("/default");
  });
});

describe("partial write protection", () => {
  test("a marker failure in one target leaves all targets unchanged", () => {
    const dir = mkdtempSync(join(tmpdir(), "gpd-atomic-"));
    const specPath = join(dir, "spec.json");
    const readmePath = join(dir, "README.md");
    const llmsPath = join(dir, "llms.txt");
    writeFileSync(
      specPath,
      JSON.stringify({
        repositories: { a: { slug: "o/a", role: "R", provides: [], consumes: [] } },
      }),
    );
    const staleReadme = `# T\n${BEGIN_MARKER}\nstale\n${END_MARKER}\n`;
    const noMarkersLlms = "## Repositories\n- original\n";
    writeFileSync(readmePath, staleReadme);
    writeFileSync(llmsPath, noMarkersLlms);
    const result = spawnSync(
      "bun",
      [
        resolve("scripts/generate-profile-docs.ts"),
        "--spec",
        specPath,
        "--readme",
        readmePath,
        "--llms",
        llmsPath,
      ],
      { encoding: "utf8" },
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(llmsPath);
    expect(readFileSync(readmePath, "utf8")).toBe(staleReadme);
    expect(readFileSync(llmsPath, "utf8")).toBe(noMarkersLlms);
  });
});
