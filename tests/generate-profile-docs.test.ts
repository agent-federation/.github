import { describe, expect, test } from "bun:test";
import {
  type CompatSpec,
  applyGeneratedBlock,
  BEGIN_MARKER,
  END_MARKER,
  renderRepositoryIndex,
} from "../scripts/generate-profile-docs.js";

const spec = {
  repositories: {
    b: { slug: "o/b", role: "R2", provides: ["p2"], consumes: ["c2"] },
    a: { slug: "o/a", role: "R1", provides: ["p1|special"], consumes: [] },
  },
};

describe("generate-profile-docs", () => {
  test("renders rows sorted by slug", () => {
    const out = renderRepositoryIndex(spec as unknown as CompatSpec);
    expect(out).toContain("[a](https://github.com/o/a)");
    expect(out.indexOf("o/a")).toBeLessThan(out.indexOf("o/b"));
  });

  test("deterministic", () => {
    expect(renderRepositoryIndex(spec as unknown as CompatSpec)).toBe(
      renderRepositoryIndex(spec as unknown as CompatSpec),
    );
  });

  test("escapes pipes", () => {
    expect(renderRepositoryIndex(spec as unknown as CompatSpec)).toContain("p1\\|special");
  });

  test("missing repositories fails", () => {
    expect(() => renderRepositoryIndex({ repositories: null } as unknown as CompatSpec)).toThrow();
  });

  test("malformed field fails", () => {
    expect(() =>
      renderRepositoryIndex({ repositories: [{ slug: "o/x" }] } as unknown as CompatSpec),
    ).toThrow();
  });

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
