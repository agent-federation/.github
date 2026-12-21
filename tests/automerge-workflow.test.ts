import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const workflowPath = resolve(root, ".github/workflows/automerge.yml");
const callerPath = resolve(root, ".github/workflows/automerge-caller.yml");
const repo = "agent-federation/.github";

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function extractRunStep(workflow: string, stepName: string): string {
  const lines = workflow.split(/\r?\n/);
  const start = lines.findIndex((line) => new RegExp(`^\\s+- name: ${stepName}$`).test(line));
  expect(start).toBeGreaterThanOrEqual(0);
  const startIndent = indentOf(lines[start]!);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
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
  for (let i = runIndex + 1; i < stepLines.length; i += 1) {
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
  return `${body
    .map((line) => (line.trim() === "" ? "" : line.slice(contentIndent)))
    .join("\n")
    .trimEnd()}\n`;
}

const evaluatorScript = extractRunStep(readFileSync(workflowPath, "utf8"), "Evaluate eligibility");

type JsonRecord = Record<string, unknown>;

interface FileChange {
  filename: string;
  previous_filename?: string;
}

interface Scenario {
  pr: JsonRecord;
  compare?: JsonRecord;
  files?: FileChange[];
  filePages?: FileChange[][];
  rules?: unknown[];
  protection?: unknown;
  protectionStatus?: number;
  reviewThreadPages?: boolean[][];
  checks?: JsonRecord[];
  checkPages?: JsonRecord[][];
  runPath?: string;
  event?: JsonRecord;
}

function defaultPr(overrides: JsonRecord = {}): JsonRecord {
  return {
    number: 42,
    state: "open",
    draft: false,
    labels: [{ name: "automerge" }],
    base: { ref: "main", sha: "base-sha", repo: { full_name: repo } },
    head: { ref: "feature", sha: "head-sha", repo: { full_name: repo } },
    mergeable: true,
    mergeable_state: "clean",
    ...overrides,
  };
}

function checkRun(name: string, overrides: JsonRecord = {}): JsonRecord {
  return {
    __typename: "CheckRun",
    name,
    status: "COMPLETED",
    conclusion: "SUCCESS",
    detailsUrl: `https://github.com/${repo}/actions/runs/111/job/1`,
    checkSuite: {
      workflowRun: {
        workflow: {
          name: "ci",
          resourcePath: "/agent-federation/.github/actions/workflows/ci.yml",
        },
      },
    },
    ...overrides,
  };
}

const selfCheckRun = checkRun("automerge", {
  status: "IN_PROGRESS",
  conclusion: null,
  detailsUrl: `https://github.com/${repo}/actions/runs/999/job/2`,
  checkSuite: {
    workflowRun: {
      workflow: {
        name: "automerge",
        resourcePath: "/agent-federation/.github/actions/workflows/automerge-caller.yml",
      },
    },
  },
});

function makeScenario(overrides: Partial<Scenario> = {}): Scenario {
  return {
    pr: defaultPr(),
    compare: { status: "ahead", behind_by: 0, ahead_by: 1 },
    files: [{ filename: "docs/operating-model.md" }],
    rules: [],
    reviewThreadPages: [[true]],
    checks: [checkRun("validate"), checkRun("federation"), selfCheckRun],
    runPath: ".github/workflows/automerge-caller.yml",
    event: {},
    ...overrides,
  };
}

function startServer(scenario: Scenario) {
  return Bun.serve({
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      const path = url.pathname;
      const json = (body: unknown, status = 200) => Response.json(body, { status });
      if (path === "/graphql" && request.method === "POST") {
        const body = (await request.json()) as {
          query?: string;
          variables?: Record<string, unknown>;
        };
        const query = body.query ?? "";
        const variables = body.variables ?? {};
        const pageIndex = typeof variables.cursor === "string" ? Number(variables.cursor) : 0;
        if (query.includes("reviewThreads")) {
          const pages = scenario.reviewThreadPages ?? [[true]];
          const page = pages[pageIndex] ?? [];
          const hasNextPage = pageIndex + 1 < pages.length;
          return json({
            data: {
              repository: {
                pullRequest: {
                  reviewThreads: {
                    pageInfo: {
                      hasNextPage,
                      endCursor: hasNextPage ? String(pageIndex + 1) : null,
                    },
                    nodes: page.map((isResolved) => ({ isResolved })),
                  },
                },
              },
            },
          });
        }
        if (query.includes("statusCheckRollup")) {
          const pages = scenario.checkPages ?? [scenario.checks ?? []];
          const page = pages[pageIndex] ?? [];
          const hasNextPage = pageIndex + 1 < pages.length;
          return json({
            data: {
              repository: {
                object: {
                  statusCheckRollup: {
                    contexts: {
                      pageInfo: {
                        hasNextPage,
                        endCursor: hasNextPage ? String(pageIndex + 1) : null,
                      },
                      nodes: page,
                    },
                  },
                },
              },
            },
          });
        }
        return json({ errors: [{ message: "unexpected graphql query" }] });
      }
      if (path === `/repos/${repo}/pulls/42`) return json(scenario.pr);
      if (path.startsWith(`/repos/${repo}/compare/`)) {
        return json(scenario.compare ?? { status: "ahead", behind_by: 0, ahead_by: 1 });
      }
      if (path === `/repos/${repo}/pulls/42/files`) {
        const page = Number(url.searchParams.get("page") ?? "1");
        if (scenario.filePages) return json(scenario.filePages[page - 1] ?? []);
        const files = scenario.files ?? [];
        return json(page === 1 ? files : []);
      }
      if (path === `/repos/${repo}/rules/branches/main`) return json(scenario.rules ?? []);
      if (path === `/repos/${repo}/branches/main/protection/required_status_checks`) {
        if (scenario.protectionStatus) {
          return json({ message: "branch protection error" }, scenario.protectionStatus);
        }
        if (scenario.protection !== undefined) return json(scenario.protection);
        return json({ message: "Not Found" }, 404);
      }
      if (path === `/repos/${repo}/actions/runs/999`) {
        return json({
          path: scenario.runPath ?? ".github/workflows/automerge-caller.yml",
          name: "automerge",
        });
      }
      return json({ message: `unexpected request ${request.method} ${path}` }, 404);
    },
  });
}

async function runScenario(
  scenario: Scenario,
  options: { dryRun?: boolean; event?: JsonRecord; inputPr?: string } = {},
) {
  const server = startServer(scenario);
  const tempDir = mkdtempSync(join(tmpdir(), "automerge-test-"));
  try {
    const outputPath = join(tempDir, "output");
    const summaryPath = join(tempDir, "summary");
    const eventPath = join(tempDir, "event.json");
    const scriptPath = join(tempDir, "evaluate.sh");
    writeFileSync(eventPath, JSON.stringify(options.event ?? scenario.event ?? {}));
    writeFileSync(scriptPath, evaluatorScript);
    const proc = Bun.spawn(["bash", scriptPath], {
      cwd: tempDir,
      env: {
        ...process.env,
        GITHUB_TOKEN: "test-token",
        GITHUB_API_URL: server.url.origin,
        GITHUB_GRAPHQL_URL: `${server.url.origin}/graphql`,
        GITHUB_REPOSITORY: repo,
        GITHUB_RUN_ID: "999",
        GITHUB_WORKFLOW_REF:
          "agent-federation/.github/.github/workflows/automerge-caller.yml@refs/heads/main",
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_OUTPUT: outputPath,
        GITHUB_STEP_SUMMARY: summaryPath,
        INPUT_PR_NUMBER: options.inputPr ?? "42",
        INPUT_DRY_RUN: (options.dryRun ?? true) ? "true" : "false",
      },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    const outputText = existsSync(outputPath) ? readFileSync(outputPath, "utf8") : "";
    const outputs: Record<string, string> = {};
    for (const line of outputText.split("\n")) {
      if (!line) continue;
      const index = line.indexOf("=");
      if (index > 0) outputs[line.slice(0, index)] = line.slice(index + 1);
    }
    const summary = existsSync(summaryPath) ? readFileSync(summaryPath, "utf8") : "";
    return { exitCode, stdout, stderr, outputs, summary };
  } finally {
    await server.stop(true);
    rmSync(tempDir, { recursive: true, force: true });
  }
}

test("reusable workflow has callable and dry-run triggers plus guarded squash merge", () => {
  const reusable = readFileSync(workflowPath, "utf8");
  expect(reusable).toContain("workflow_call:");
  expect(reusable).toContain("workflow_dispatch:");
  expect(reusable).toMatch(/dry_run:/);
  expect(reusable).toContain("reviewThreads(first: 100");
  expect(reusable).toContain("isResolved");
  expect(reusable).toContain("contents: write");
  expect(reusable).toContain("pull-requests: write");
  expect(reusable).toContain("gh pr merge");
  expect(reusable).toContain("--squash");
  expect(reusable).toContain("--delete-branch");
  expect(reusable).toContain("--match-head-commit");
  expect(reusable).toContain("steps.evaluate.outputs.eligible == 'true'");
  expect(reusable).toContain("steps.evaluate.outputs.dry_run != 'true'");

  const caller = readFileSync(callerPath, "utf8");
  expect(caller).toContain("uses: ./.github/workflows/automerge.yml");
  expect(caller).toContain("workflow_run:");
  expect(caller).toContain("workflows: [control-plane, integration]");
  expect(caller).toContain("pull_request_review_comment:");
  expect(caller).toContain("contents: write");
  expect(caller).toContain("pull-requests: write");
});

test("dry-run reports a docs-only labeled pull request as eligible and ignores its own check", async () => {
  const result = await runScenario(makeScenario(), { dryRun: true });
  expect(result.exitCode).toBe(0);
  expect(result.stderr).toBe("");
  expect(result.outputs.eligible).toBe("true");
  expect(result.outputs.dry_run).toBe("true");
  expect(result.outputs.pr_number).toBe("42");
  expect(result.outputs.head_sha).toBe("head-sha");
  expect(result.stdout).toContain("PR #42 is eligible");
  expect(result.stdout).toContain("dry run; not merging");
  expect(result.summary).toContain("Result: eligible (dry run)");
});

test("eligible pull request can be evaluated for a real merge run", async () => {
  const result = await runScenario(makeScenario(), { dryRun: false });
  expect(result.exitCode).toBe(0);
  expect(result.outputs.eligible).toBe("true");
  expect(result.outputs.dry_run).toBe("false");
  expect(result.stdout).not.toContain("dry run");
});

test("missing automerge label refuses", async () => {
  const result = await runScenario(makeScenario({ pr: defaultPr({ labels: [] }) }));
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("missing required label: automerge");
});

test("needs-human label refuses", async () => {
  const pr = defaultPr();
  pr.labels = [{ name: "automerge" }, { name: "needs-human" }];
  const result = await runScenario(makeScenario({ pr }));
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("pull request has label: needs-human");
});

test("draft pull requests refuse", async () => {
  const result = await runScenario(makeScenario({ pr: defaultPr({ draft: true }) }));
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("pull request is a draft");
});

test("fork pull requests refuse", async () => {
  const pr = defaultPr({
    head: { ref: "feature", sha: "head-sha", repo: { full_name: "someone/fork" } },
  });
  const result = await runScenario(makeScenario({ pr }));
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("pull request head is from a fork");
});

test("unresolved review threads refuse across paginated results", async () => {
  const result = await runScenario(makeScenario({ reviewThreadPages: [[true], [false]] }));
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("has 1 unresolved review thread(s)");
});

test("behind base branch refuses", async () => {
  const result = await runScenario(
    makeScenario({ compare: { status: "behind", behind_by: 2, ahead_by: 1 } }),
  );
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("branch is not up to date with main (behind by 2 commit(s))");
});

test("merge conflicts refuse", async () => {
  const result = await runScenario(
    makeScenario({ pr: defaultPr({ mergeable: false, mergeable_state: "dirty" }) }),
  );
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("pull request has merge conflicts");
});

const protectedCases = [
  "compat-spec.json",
  "architecture-registry.json",
  "specs/well-known-agent-federation.schema.json",
  "contracts/core-001/engine.lock.json",
  ".github/workflows/control-plane.yml",
  "docs/.github/CODEOWNERS",
  "CODEOWNERS",
  "SECURITY.md",
  "migrations/0001_init.sql",
  "db/migrations/0001_init.sql",
  "infra/deploy.tf",
  "release-please-config.json",
  ".release-please-manifest.json",
  ".releaserc.json",
  "release.config.js",
  ".goreleaser.yml",
  "release.toml",
  "engine.lock.json",
  "uia/contracts/core-001/engine.lock.json",
];

test("protected paths refuse, including rename sources", async () => {
  for (const filename of protectedCases) {
    const result = await runScenario(makeScenario({ files: [{ filename }] }));
    expect(result.exitCode).toBe(0);
    expect(result.outputs.eligible).toBe("false");
    expect(result.stdout).toContain("touches protected path(s)");
  }
  const renamed = await runScenario(
    makeScenario({
      files: [{ filename: "docs/new.md", previous_filename: "infra/deploy.tf" }],
    }),
  );
  expect(renamed.outputs.eligible).toBe("false");
  expect(renamed.stdout).toContain("infra/deploy.tf");
});

test("ordinary docs and package changes stay eligible", async () => {
  const result = await runScenario(
    makeScenario({
      files: [{ filename: "docs/rfc.md" }, { filename: "package.json" }],
    }),
  );
  expect(result.outputs.eligible).toBe("true");
});

test("missing, running, skipped, neutral, and failed checks refuse", async () => {
  const cases: Array<[string, JsonRecord]> = [
    ["running", { status: "IN_PROGRESS", conclusion: null }],
    ["skipped", { conclusion: "SKIPPED" }],
    ["neutral", { conclusion: "NEUTRAL" }],
    ["failed", { conclusion: "FAILURE" }],
  ];
  for (const [label, overrides] of cases) {
    const result = await runScenario(
      makeScenario({
        checks: [checkRun("validate", overrides), checkRun("federation"), selfCheckRun],
      }),
    );
    expect(result.outputs.eligible).toBe("false");
    expect(result.stdout).toContain(`check "validate" is not`);
    expect(result.stdout.length).toBeGreaterThan(label.length);
  }
});

test("no checks at all refuses", async () => {
  const result = await runScenario(makeScenario({ checks: [selfCheckRun] }));
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("no checks reported for the pull request head commit");
});

test("required status check from repository rules must be present", async () => {
  const rules = [
    {
      type: "required_status_checks",
      parameters: { required_status_checks: [{ context: "verify:full" }] },
    },
  ];
  const missing = await runScenario(makeScenario({ rules }));
  expect(missing.outputs.eligible).toBe("false");
  expect(missing.stdout).toContain('required check "verify:full" is missing');

  const present = await runScenario(
    makeScenario({
      rules,
      checks: [checkRun("validate"), checkRun("verify:full"), selfCheckRun],
    }),
  );
  expect(present.outputs.eligible).toBe("true");
});

test("commit status contexts must be green", async () => {
  const pending = await runScenario(
    makeScenario({
      checks: [
        checkRun("validate"),
        { __typename: "StatusContext", context: "ci/external", state: "PENDING" },
        selfCheckRun,
      ],
    }),
  );
  expect(pending.outputs.eligible).toBe("false");
  expect(pending.stdout).toContain('status check "ci/external" is not green (state: pending)');

  const success = await runScenario(
    makeScenario({
      checks: [
        checkRun("validate"),
        { __typename: "StatusContext", context: "ci/external", state: "SUCCESS" },
        selfCheckRun,
      ],
    }),
  );
  expect(success.outputs.eligible).toBe("true");
});

test("check pagination is followed", async () => {
  const result = await runScenario(
    makeScenario({
      checkPages: [
        [checkRun("validate")],
        [checkRun("federation", { conclusion: "FAILURE" })],
        [selfCheckRun],
      ],
    }),
  );
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain('check "federation" is not green');
});

test("events without an associated pull request skip without merging", async () => {
  const result = await runScenario(makeScenario(), {
    inputPr: "",
    event: { ref: "refs/heads/main" },
  });
  expect(result.exitCode).toBe(0);
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("no pull request associated with this event");
});

test("check_suite and workflow_run events resolve the pull request number", async () => {
  for (const event of [
    { check_suite: { pull_requests: [{ number: 42 }] } },
    { workflow_run: { pull_requests: [{ number: 42 }] } },
  ]) {
    const result = await runScenario(makeScenario(), { inputPr: "", event });
    expect(result.exitCode).toBe(0);
    expect(result.outputs.eligible).toBe("true");
    expect(result.outputs.pr_number).toBe("42");
  }
});

test("omitted or zero pr_number input falls back to the event pull request", async () => {
  for (const inputPr of ["", "0"]) {
    const result = await runScenario(makeScenario(), {
      inputPr,
      event: { pull_request: { number: 42 } },
    });
    expect(result.exitCode).toBe(0);
    expect(result.outputs.eligible).toBe("true");
    expect(result.outputs.pr_number).toBe("42");
  }
});
