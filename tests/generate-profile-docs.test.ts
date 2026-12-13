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
  renderRepositoryIndex,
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
