import { describe, expect, test } from "bun:test";
import {
  hasSkipSignal,
  isSha,
  parseFederationSpec,
  resolveCommand,
  validateEnginePin,
  validateRepositoryPins,
} from "../scripts/federation-helpers.js";

const VALID_SHA = "0123456789abcdef0123456789abcdef01234567";
const ENGINE_COMMIT = "d44f585481bdbfcea9852d45f1b7eacb05baf750";
const ENGINE_ERROR = 'compat-spec.json: enginePins["uia-core-001"].commit is missing or empty';

function validGate(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "GATE-1",
    name: "Integration check",
    command: "cd ../uia && bun run core001:check",
    repos: ["uia"],
    ...overrides,
  };
}

function validSpec(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    repositories: { uia: {} },
    integrationGates: [validGate()],
    ...overrides,
  };
}

describe("SHA validation", () => {
  test("accepts a lowercase 40-hex SHA", () => {
    expect(isSha(VALID_SHA)).toBe(true);
    expect(isSha("d44f585481bdbfcea9852d45f1b7eacb05baf750")).toBe(true);
  });

  test("rejects malformed SHA strings", () => {
    for (const value of [
      "",
      VALID_SHA.slice(0, 39),
      `${VALID_SHA}0`,
      VALID_SHA.toUpperCase(),
      `g${VALID_SHA.slice(1)}`,
      `0x${VALID_SHA.slice(2)}`,
      ` ${VALID_SHA}`,
      `${VALID_SHA} `,
      `${VALID_SHA.slice(0, 39)}\n`,
    ]) {
      expect(isSha(value), JSON.stringify(value)).toBe(false);
    }
  });

  test("preserves RegExp.test string coercion for non-string values", () => {
    expect(isSha([VALID_SHA])).toBe(true);
    expect(isSha([VALID_SHA, ""])).toBe(false);
    for (const value of [null, undefined, 123, true, {}, []]) {
      expect(isSha(value)).toBe(false);
    }
  });
});

describe("engine pin validation", () => {
  test("accepts a valid engine pin commit", () => {
    expect(
      validateEnginePin({ enginePins: { "uia-core-001": { commit: ENGINE_COMMIT } } }),
    ).toEqual({ ok: true, commit: ENGINE_COMMIT });
  });

  test("reports missing or empty commit values", () => {
    for (const spec of [
      {},
      { enginePins: null },
      { enginePins: "not-an-object" },
      { enginePins: [] },
      { enginePins: {} },
      { enginePins: { "uia-core-001": null } },
      { enginePins: { "uia-core-001": "not-an-object" } },
      { enginePins: { "uia-core-001": {} } },
      { enginePins: { "uia-core-001": { commit: "" } } },
      { enginePins: { "uia-core-001": { commit: 123 } } },
    ]) {
      expect(validateEnginePin(spec)).toEqual({ ok: false, error: ENGINE_ERROR });
    }
  });

  test("reports malformed commit SHAs with the offending value", () => {
    for (const commit of ["abc", VALID_SHA.toUpperCase(), `${VALID_SHA}0`]) {
      expect(validateEnginePin({ enginePins: { "uia-core-001": { commit } } })).toEqual({
        ok: false,
        error: `compat-spec.json: enginePins["uia-core-001"].commit is not a 40-hex SHA (${commit})`,
      });
    }
  });
});

describe("repository pin validation", () => {
  test("accepts empty and all-valid repository maps", () => {
    expect(validateRepositoryPins({})).toEqual([]);
    expect(
      validateRepositoryPins({
        uia: { pinnedSha: VALID_SHA },
        "contract-builder": { pinnedSha: VALID_SHA },
      }),
    ).toEqual([]);
  });

  test("collects malformed pinned SHAs in repository order", () => {
    expect(
      validateRepositoryPins({
        okay: { pinnedSha: VALID_SHA },
        short: { pinnedSha: "abc" },
        upper: { pinnedSha: VALID_SHA.toUpperCase() },
        missing: { pinnedSha: null },
        empty: { pinnedSha: "" },
      }),
    ).toEqual([
      "short: pinnedSha is not a 40-hex SHA (abc)",
      `upper: pinnedSha is not a 40-hex SHA (${VALID_SHA.toUpperCase()})`,
      "missing: pinnedSha is not a 40-hex SHA (null)",
      "empty: pinnedSha is not a 40-hex SHA ()",
    ]);
  });
});

describe("gate validation", () => {
  test("accepts valid gates and keeps only gate fields", () => {
    const result = parseFederationSpec({
      repositories: { uia: {}, "contract-builder": {} },
      integrationGates: [
        { ...validGate(), description: "ignored" },
        validGate({
          id: "GATE-2",
          name: "Roundtrip",
          command: "cd ../contract-builder",
          repos: ["uia", "contract-builder"],
        }),
      ],
      extra: "ignored",
    });
    expect(result).toEqual({
      ok: true,
      repositories: { uia: {}, "contract-builder": {} },
      integrationGates: [
        {
          id: "GATE-1",
          name: "Integration check",
          command: "cd ../uia && bun run core001:check",
          repos: ["uia"],
        },
        {
          id: "GATE-2",
          name: "Roundtrip",
          command: "cd ../contract-builder",
          repos: ["uia", "contract-builder"],
        },
      ],
    });
  });

  test("accepts a gate with no repository dependencies", () => {
    expect(
      parseFederationSpec({
        repositories: { uia: {} },
        integrationGates: [validGate({ repos: [] })],
      }),
    ).toHaveProperty("ok", true);
  });

  test("rejects malformed repositories values", () => {
    for (const repositories of [undefined, null, "", "repos", 123, false]) {
      const spec =
        repositories === undefined
          ? { integrationGates: [validGate()] }
          : { repositories, integrationGates: [validGate()] };
      expect(parseFederationSpec(spec)).toEqual({
        ok: false,
        error: "compat-spec.json: repositories must be an object",
      });
    }
  });

  test("rejects missing or non-array integrationGates", () => {
    for (const integrationGates of [undefined, null, {}, "gates", 1]) {
      const spec =
        integrationGates === undefined
          ? { repositories: { uia: {} } }
          : { repositories: { uia: {} }, integrationGates };
      expect(parseFederationSpec(spec)).toEqual({
        ok: false,
        error: "compat-spec.json: integrationGates must be an array",
      });
    }
  });

  test("rejects non-object gate entries with their index", () => {
    for (const raw of [null, "GATE-1", 1, false]) {
      expect(parseFederationSpec(validSpec({ integrationGates: [raw] }))).toEqual({
        ok: false,
        error: "integrationGates[0] must be an object",
      });
    }
    expect(parseFederationSpec(validSpec({ integrationGates: [validGate(), null] }))).toEqual({
      ok: false,
      error: "integrationGates[1] must be an object",
    });
  });

  test("rejects missing, empty or non-string gate ids", () => {
    for (const id of [undefined, null, "", 7]) {
      const gate = validGate();
      if (id === undefined) delete gate.id;
      else gate.id = id;
      expect(parseFederationSpec(validSpec({ integrationGates: [gate] }))).toEqual({
        ok: false,
        error: "integrationGates[0].id must be a non-empty string",
      });
    }
  });

  test("rejects duplicate gate ids", () => {
    expect(
      parseFederationSpec(
        validSpec({
          integrationGates: [validGate(), validGate({ name: "Second check" })],
        }),
      ),
    ).toEqual({
      ok: false,
      error: "duplicate integration gate id: GATE-1",
    });
  });

  test("rejects missing, empty or non-string names and commands", () => {
    for (const name of [undefined, null, "", 7]) {
      const gate = validGate();
      if (name === undefined) delete gate.name;
      else gate.name = name;
      expect(parseFederationSpec(validSpec({ integrationGates: [gate] }))).toEqual({
        ok: false,
        error: "GATE-1: name must be a non-empty string",
      });
    }
    for (const command of [undefined, null, "", 7]) {
      const gate = validGate();
      if (command === undefined) delete gate.command;
      else gate.command = command;
      expect(parseFederationSpec(validSpec({ integrationGates: [gate] }))).toEqual({
        ok: false,
        error: "GATE-1: command must be a non-empty string",
      });
    }
  });

  test("rejects missing, non-array or non-string repos", () => {
    for (const repos of [undefined, null, "uia", {}, ["uia", 1], ["uia", null]]) {
      const gate = validGate();
      if (repos === undefined) delete gate.repos;
      else gate.repos = repos;
      expect(parseFederationSpec(validSpec({ integrationGates: [gate] }))).toEqual({
        ok: false,
        error: "GATE-1: repos must be an array of strings",
      });
    }
  });

  test("rejects unknown repository dependencies", () => {
    expect(
      parseFederationSpec({
        repositories: { uia: {} },
        integrationGates: [validGate({ repos: ["uia", "pap-verifier"] })],
      }),
    ).toEqual({
      ok: false,
      error: "GATE-1: unknown repository dependency pap-verifier",
    });
  });

  test("rejects an empty gate list", () => {
    expect(parseFederationSpec(validSpec({ integrationGates: [] }))).toEqual({
      ok: false,
      error: "compat-spec.json: integrationGates must not be empty",
    });
  });

  test("validates gates in order and reports the first problem", () => {
    expect(
      parseFederationSpec(
        validSpec({
          integrationGates: [validGate(), validGate({ id: "GATE-2", name: "", command: "" })],
        }),
      ),
    ).toEqual({
      ok: false,
      error: "GATE-2: name must be a non-empty string",
    });
  });
});

describe("command resolution", () => {
  test("replaces both relative path forms for every repository", () => {
    expect(
      resolveCommand(
        'cd ../uia && test -f "$PWD/../uia/core.ts" && cd ../contract-builder && test -d "$PWD/../contract-builder"',
        { uia: "/work/uia", "contract-builder": "/work/contract-builder" },
      ),
    ).toBe(
      'cd /work/uia && test -f "/work/uia/core.ts" && cd /work/contract-builder && test -d "/work/contract-builder"',
    );
  });

  test("replaces the longest repository names first", () => {
    expect(
      resolveCommand("cd ../contract-builder-independent && cd ../contract-builder", {
        "contract-builder": "/work/contract-builder",
        "contract-builder-independent": "/work/contract-builder-independent",
      }),
    ).toBe("cd /work/contract-builder-independent && cd /work/contract-builder");
  });

  test("replaces every occurrence and leaves unrelated paths alone", () => {
    expect(resolveCommand("echo ../uia ../uia ../unknown ../UIA", { uia: "/work/uia" })).toBe(
      "echo /work/uia /work/uia ../unknown ../UIA",
    );
  });

  test("resolves the temporary package placeholder when provided", () => {
    expect(
      resolveCommand(
        'rm -rf "/tmp/cb-pap-package" && cp /tmp/cb-pap-package/out.tgz /tmp/cb-pap-package/backup.tgz',
        {},
        "/tmp/agent-federation-cb-pap-123",
      ),
    ).toBe(
      'rm -rf "/tmp/agent-federation-cb-pap-123" && cp /tmp/agent-federation-cb-pap-123/out.tgz /tmp/agent-federation-cb-pap-123/backup.tgz',
    );
  });

  test("leaves the placeholder when no temporary package is set", () => {
    expect(resolveCommand("echo /tmp/cb-pap-package", { uia: "/work/uia" })).toBe(
      "echo /tmp/cb-pap-package",
    );
    expect(resolveCommand("echo /tmp/cb-pap-package", {}, "")).toBe("echo /tmp/cb-pap-package");
  });

  test("handles empty commands, no repositories and literal repository names", () => {
    expect(resolveCommand("", { uia: "/work/uia" })).toBe("");
    expect(resolveCommand("echo hello", {})).toBe("echo hello");
    expect(resolveCommand("cd ../repo.name", { "repo.name": "/work/repo.name" })).toBe(
      "cd /work/repo.name",
    );
  });
});

describe("skip signal detection", () => {
  test("detects skip and skipped case-insensitively across outputs", () => {
    for (const output of ["skip", "skipped", "SKIPPED", "no-skip", "result: Skip: none"]) {
      expect(hasSkipSignal(output)).toBe(true);
      expect(hasSkipSignal("all good", output)).toBe(true);
    }
  });

  test("ignores output without a skip word", () => {
    for (const output of ["", "healthy", "skipper", "skipping", "unskipped"]) {
      expect(hasSkipSignal(output)).toBe(false);
      expect(hasSkipSignal(output, output)).toBe(false);
    }
    expect(hasSkipSignal()).toBe(false);
  });
});
