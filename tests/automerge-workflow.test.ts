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

const workflowSource = readFileSync(workflowPath, "utf8");
const evaluatorScript = extractRunStep(workflowSource, "Evaluate eligibility");
const revalidationScript = extractRunStep(workflowSource, "Revalidate before merge");

type JsonRecord = Record<string, unknown>;

interface FileChange {
  filename: string;
  previous_filename?: string;
}

interface Scenario {
  pr: JsonRecord;
  prResponses?: JsonRecord[];
  compare?: JsonRecord;
  compareResponses?: (JsonRecord | null)[];
  files?: FileChange[];
  filePages?: FileChange[][];
  rules?: unknown[];
  rulesStatus?: number;
  protection?: unknown;
  protectionStatus?: number;
  reviewThreadPages?: boolean[][];
  reviewThreadsError?: string;
  checks?: JsonRecord[];
  checkPages?: JsonRecord[][];
  statusRollupMode?: "null" | "missing-nodes" | "missing-pageinfo";
  statusRollupError?: string;
  runPath?: string;
  runStatus?: number;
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
      app: { databaseId: 15368, slug: "github-actions" },
      workflowRun: {
        workflow: {
          databaseId: 111,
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
    app: { databaseId: 15368, slug: "github-actions" },
    workflowRun: {
      workflow: {
        databaseId: 777,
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
  let prCalls = 0;
  let compareCalls = 0;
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
          if (scenario.reviewThreadsError) {
            return json({ errors: [{ message: scenario.reviewThreadsError }] });
          }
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
          if (scenario.statusRollupError) {
            return json({ errors: [{ message: scenario.statusRollupError }] });
          }
          const pages = scenario.checkPages ?? [scenario.checks ?? []];
          const page = pages[pageIndex] ?? [];
          const hasNextPage = pageIndex + 1 < pages.length;
          if (scenario.statusRollupMode === "null") {
            return json({ data: { repository: { object: { statusCheckRollup: null } } } });
          }
          if (scenario.statusRollupMode === "missing-nodes") {
            return json({
              data: {
                repository: {
                  object: {
                    statusCheckRollup: {
                      contexts: {
                        pageInfo: { hasNextPage: false, endCursor: null },
                      },
                    },
                  },
                },
              },
            });
          }
          if (scenario.statusRollupMode === "missing-pageinfo") {
            return json({
              data: {
                repository: {
                  object: {
                    statusCheckRollup: { contexts: { nodes: page } },
                  },
                },
              },
            });
          }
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
      if (path === `/repos/${repo}/pulls/42`) {
        const responses = scenario.prResponses ?? [scenario.pr];
        const response = responses[Math.min(prCalls, responses.length - 1)] ?? scenario.pr;
        prCalls += 1;
        return json(response);
      }
      if (path.startsWith(`/repos/${repo}/compare/`)) {
        const responses = scenario.compareResponses ?? [
          scenario.compare ?? { status: "ahead", behind_by: 0, ahead_by: 1 },
        ];
        const response = responses[Math.min(compareCalls, responses.length - 1)];
        compareCalls += 1;
        return json(response === undefined ? {} : response);
      }
      if (path === `/repos/${repo}/pulls/42/files`) {
        const page = Number(url.searchParams.get("page") ?? "1");
        if (scenario.filePages) return json(scenario.filePages[page - 1] ?? []);
        const files = scenario.files ?? [];
        return json(page === 1 ? files : []);
      }
      if (path === `/repos/${repo}/rules/branches/main`) {
        if (scenario.rulesStatus) {
          return json({ message: "rules error" }, scenario.rulesStatus);
        }
        return json(scenario.rules ?? []);
      }
      if (path === `/repos/${repo}/branches/main`) {
        if (scenario.protectionStatus) {
          return json({ message: "branch protection error" }, scenario.protectionStatus);
        }
        if (scenario.protection !== undefined) {
          return json({ name: "main", protected: true, protection: scenario.protection });
        }
        return json({
          name: "main",
          protected: true,
          protection: {
            enabled: false,
            required_status_checks: { enforcement_level: "off", contexts: [], checks: [] },
          },
        });
      }
      if (path === `/repos/${repo}/actions/runs/999`) {
        if (scenario.runStatus) {
          return json({ message: "run error" }, scenario.runStatus);
        }
        return json({
          path: scenario.runPath ?? ".github/workflows/automerge-caller.yml",
          workflow_id: 777,
          name: "automerge",
        });
      }
      return json({ message: `unexpected request ${request.method} ${path}` }, 404);
    },
  });
}

async function executeStep(
  server: ReturnType<typeof startServer>,
  script: string,
  envOverrides: Record<string, string> = {},
  event: JsonRecord = {},
) {
  const tempDir = mkdtempSync(join(tmpdir(), "automerge-test-"));
  try {
    const outputPath = join(tempDir, "output");
    const summaryPath = join(tempDir, "summary");
    const eventPath = join(tempDir, "event.json");
    const scriptPath = join(tempDir, "step.sh");
    writeFileSync(eventPath, JSON.stringify(event));
    writeFileSync(scriptPath, script);
    const proc = Bun.spawn(["bash", scriptPath], {
      cwd: tempDir,
      env: {
        ...process.env,
        GITHUB_TOKEN: "test-token",
        GITHUB_API_URL: server.url.origin,
        GITHUB_GRAPHQL_URL: `${server.url.origin}/graphql`,
        GITHUB_REPOSITORY: repo,
        GITHUB_RUN_ID: "",
        GITHUB_WORKFLOW_REF: "",
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_OUTPUT: outputPath,
        GITHUB_STEP_SUMMARY: summaryPath,
        INPUT_PR_NUMBER: "",
        INPUT_DRY_RUN: "false",
        ...envOverrides,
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
    rmSync(tempDir, { recursive: true, force: true });
  }
}

async function runScenario(
  scenario: Scenario,
  options: {
    dryRun?: boolean;
    event?: JsonRecord;
    inputPr?: string;
    runId?: string;
    workflowRef?: string;
  } = {},
) {
  const server = startServer(scenario);
  try {
    return await executeStep(
      server,
      evaluatorScript,
      {
        GITHUB_RUN_ID: options.runId ?? "999",
        GITHUB_WORKFLOW_REF:
          options.workflowRef ??
          "agent-federation/.github/.github/workflows/automerge-caller.yml@refs/heads/main",
        INPUT_PR_NUMBER: options.inputPr ?? "42",
        INPUT_DRY_RUN: (options.dryRun ?? true) ? "true" : "false",
      },
      options.event ?? scenario.event ?? {},
    );
  } finally {
    await server.stop(true);
  }
}

async function runRevalidation(
  scenario: Scenario,
  expected: { prNumber: string; headSha: string; baseSha: string },
) {
  const server = startServer(scenario);
  try {
    return await executeStep(server, revalidationScript, {
      PR_NUMBER: expected.prNumber,
      EXPECTED_HEAD_SHA: expected.headSha,
      EXPECTED_BASE_SHA: expected.baseSha,
    });
  } finally {
    await server.stop(true);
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
  expect(reusable).toContain("NEEDS_REVIEW");
  expect(reusable).toContain("steps.evaluate.outputs.state == 'ELIGIBLE'");
  expect(reusable).toContain("steps.revalidate.outputs.ok == 'true'");
  expect(reusable).toContain("Revalidate before merge");
  expect(reusable).toContain("steps.evaluate.outputs.dry_run != 'true'");
  const workflowReadme = readFileSync(resolve(root, ".github/workflows/README.md"), "utf8");
  expect(workflowReadme).toContain("strict_required_status_checks_policy");
  expect(workflowReadme).toContain("residual time-of-check/time-of-use window");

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
  expect(result.outputs.state).toBe("ELIGIBLE");
  expect(result.outputs.eligible).toBe("true");
  expect(result.outputs.dry_run).toBe("true");
  expect(result.outputs.pr_number).toBe("42");
  expect(result.outputs.head_sha).toBe("head-sha");
  expect(result.outputs.base_sha).toBe("base-sha");
  expect(result.stdout).toContain("PR #42 is ELIGIBLE");
  expect(result.stdout).toContain("dry run; not merging");
  expect(result.summary).toContain("Result: ELIGIBLE (dry run)");
});

test("eligible pull request can be evaluated for a real merge run", async () => {
  const result = await runScenario(makeScenario(), { dryRun: false });
  expect(result.exitCode).toBe(0);
  expect(result.outputs.state).toBe("ELIGIBLE");
  expect(result.outputs.eligible).toBe("true");
  expect(result.outputs.dry_run).toBe("false");
  expect(result.stdout).not.toContain("dry run");
});

test("missing automerge label refuses", async () => {
  const result = await runScenario(makeScenario({ pr: defaultPr({ labels: [] }) }));
  expect(result.outputs.state).toBe("INELIGIBLE");
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("missing required label: automerge");
});

test("needs-human label refuses", async () => {
  const pr = defaultPr();
  pr.labels = [{ name: "automerge" }, { name: "needs-human" }];
  const result = await runScenario(makeScenario({ pr }));
  expect(result.outputs.state).toBe("INELIGIBLE");
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("pull request has label: needs-human");
});

test("draft pull requests refuse", async () => {
  const result = await runScenario(makeScenario({ pr: defaultPr({ draft: true }) }));
  expect(result.outputs.state).toBe("INELIGIBLE");
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("pull request is a draft");
});

test("fork pull requests refuse", async () => {
  const pr = defaultPr({
    head: { ref: "feature", sha: "head-sha", repo: { full_name: "someone/fork" } },
  });
  const result = await runScenario(makeScenario({ pr }));
  expect(result.outputs.state).toBe("INELIGIBLE");
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("pull request head is from a fork");
});

test("unresolved review threads refuse across paginated results", async () => {
  const result = await runScenario(makeScenario({ reviewThreadPages: [[true], [false]] }));
  expect(result.outputs.state).toBe("INELIGIBLE");
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("has 1 unresolved review thread(s)");
});

test("behind base branch refuses", async () => {
  const result = await runScenario(
    makeScenario({ compare: { status: "behind", behind_by: 2, ahead_by: 1 } }),
  );
  expect(result.outputs.state).toBe("INELIGIBLE");
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain("branch is not up to date with main (behind by 2 commit(s))");
});

test("merge conflicts refuse", async () => {
  const result = await runScenario(
    makeScenario({ pr: defaultPr({ mergeable: false, mergeable_state: "dirty" }) }),
  );
  expect(result.outputs.state).toBe("INELIGIBLE");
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
    expect(result.outputs.state).toBe("INELIGIBLE");
    expect(result.outputs.eligible).toBe("false");
    expect(result.stdout).toContain("touches protected path(s)");
  }
  const renamed = await runScenario(
    makeScenario({
      files: [{ filename: "docs/new.md", previous_filename: "infra/deploy.tf" }],
    }),
  );
  expect(renamed.outputs.state).toBe("INELIGIBLE");
  expect(renamed.outputs.eligible).toBe("false");
  expect(renamed.stdout).toContain("infra/deploy.tf");
});

test("ordinary docs and package changes stay eligible", async () => {
  const result = await runScenario(
    makeScenario({
      files: [{ filename: "docs/rfc.md" }, { filename: "package.json" }],
    }),
  );
  expect(result.outputs.state).toBe("ELIGIBLE");
  expect(result.outputs.eligible).toBe("true");
});

test("running checks need review; skipped, neutral, and failed checks are ineligible", async () => {
  const cases: Array<[string, JsonRecord, string]> = [
    ["running", { status: "IN_PROGRESS", conclusion: null }, "NEEDS_REVIEW"],
    ["skipped", { conclusion: "SKIPPED" }, "INELIGIBLE"],
    ["neutral", { conclusion: "NEUTRAL" }, "INELIGIBLE"],
    ["failed", { conclusion: "FAILURE" }, "INELIGIBLE"],
  ];
  for (const [label, overrides, expectedState] of cases) {
    const result = await runScenario(
      makeScenario({
        checks: [checkRun("validate", overrides), checkRun("federation"), selfCheckRun],
      }),
    );
    expect(result.outputs.state).toBe(expectedState);
    expect(result.outputs.eligible).toBe("false");
    expect(result.stdout).toContain(`check "validate" is not`);
    expect(result.stdout.length).toBeGreaterThan(label.length);
  }
});

test("no checks at all needs review", async () => {
  const result = await runScenario(makeScenario({ checks: [selfCheckRun] }));
  expect(result.outputs.state).toBe("NEEDS_REVIEW");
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
  expect(missing.outputs.state).toBe("NEEDS_REVIEW");
  expect(missing.outputs.eligible).toBe("false");
  expect(missing.stdout).toContain('required check "verify:full" is missing');

  const present = await runScenario(
    makeScenario({
      rules,
      checks: [checkRun("validate"), checkRun("verify:full"), selfCheckRun],
    }),
  );
  expect(present.outputs.state).toBe("ELIGIBLE");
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
  expect(pending.outputs.state).toBe("NEEDS_REVIEW");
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
  expect(success.outputs.state).toBe("ELIGIBLE");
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
  expect(result.outputs.state).toBe("INELIGIBLE");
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
    expect(result.outputs.state).toBe("ELIGIBLE");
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
    expect(result.outputs.state).toBe("ELIGIBLE");
    expect(result.outputs.eligible).toBe("true");
    expect(result.outputs.pr_number).toBe("42");
  }
});

function requiredChecksRule(entries: unknown[]): unknown[] {
  return [
    {
      type: "required_status_checks",
      parameters: { required_status_checks: entries },
    },
  ];
}

function checkRunWithApp(
  name: string,
  appDatabaseId: number | null,
  overrides: JsonRecord = {},
): JsonRecord {
  const run = checkRun(name, overrides);
  const suite = run.checkSuite as JsonRecord;
  return {
    ...run,
    checkSuite: {
      ...suite,
      app:
        appDatabaseId === null ? null : { databaseId: appDatabaseId, slug: `app-${appDatabaseId}` },
    },
  };
}

test("inaccessible branch protection differs from confirmed absence", async () => {
  const unreadable = await runScenario(makeScenario({ protectionStatus: 403 }));
  expect(unreadable.outputs.state).toBe("NEEDS_REVIEW");
  expect(unreadable.outputs.eligible).toBe("false");
  expect(unreadable.stdout).toContain("unable to verify checks");
  expect(unreadable.stdout).toContain("branch protection");

  const absent = await runScenario(
    makeScenario({
      protection: {
        enabled: false,
        required_status_checks: { enforcement_level: "off", contexts: [], checks: [] },
      },
    }),
  );
  expect(absent.outputs.state).toBe("ELIGIBLE");
  expect(absent.outputs.eligible).toBe("true");
});

test("unexpected API errors never become permission to merge", async () => {
  const rulesError = await runScenario(makeScenario({ rulesStatus: 500 }));
  expect(rulesError.outputs.state).toBe("NEEDS_REVIEW");
  expect(rulesError.outputs.eligible).toBe("false");
  expect(rulesError.stdout).toContain("unable to verify checks");
  expect(rulesError.stdout).toContain("unable to read repository rules");

  const statusError = await runScenario(makeScenario({ statusRollupError: "rollup query failed" }));
  expect(statusError.outputs.state).toBe("NEEDS_REVIEW");
  expect(statusError.outputs.eligible).toBe("false");
  expect(statusError.stdout).toContain("unable to verify checks");

  const threadsError = await runScenario(
    makeScenario({ reviewThreadsError: "threads query failed" }),
  );
  expect(threadsError.outputs.state).toBe("NEEDS_REVIEW");
  expect(threadsError.outputs.eligible).toBe("false");
  expect(threadsError.stdout).toContain("unable to verify review threads");
});

test("missing or partial GraphQL status rollup data needs review", async () => {
  for (const mode of ["null", "missing-nodes", "missing-pageinfo"] as const) {
    const result = await runScenario(makeScenario({ statusRollupMode: mode }));
    expect(result.exitCode).toBe(0);
    expect(result.outputs.state).toBe("NEEDS_REVIEW");
    expect(result.outputs.eligible).toBe("false");
    expect(result.stdout).toContain("NEEDS_REVIEW");
  }
  const missingNodes = await runScenario(makeScenario({ statusRollupMode: "missing-nodes" }));
  expect(missingNodes.stdout).toContain("status check rollup nodes are missing");
  const missingPageInfo = await runScenario(makeScenario({ statusRollupMode: "missing-pageinfo" }));
  expect(missingPageInfo.stdout).toContain("pageInfo is incomplete");
});

test("App-bound required checks must match the configured integration identity", async () => {
  const rules = requiredChecksRule([{ context: "verify:full", integration_id: 15368 }]);
  const matching = await runScenario(
    makeScenario({
      rules,
      checks: [checkRun("validate"), checkRunWithApp("verify:full", 15368), selfCheckRun],
    }),
  );
  expect(matching.outputs.state).toBe("ELIGIBLE");

  const wrongApp = await runScenario(
    makeScenario({
      rules,
      checks: [checkRun("validate"), checkRunWithApp("verify:full", 999), selfCheckRun],
    }),
  );
  expect(wrongApp.outputs.state).toBe("INELIGIBLE");
  expect(wrongApp.outputs.eligible).toBe("false");
  expect(wrongApp.stdout).toContain('required check "verify:full" from app id 15368 is missing');

  const unknownIdentity = await runScenario(
    makeScenario({
      rules,
      checks: [checkRun("validate"), checkRunWithApp("verify:full", null), selfCheckRun],
    }),
  );
  expect(unknownIdentity.outputs.state).toBe("NEEDS_REVIEW");
  expect(unknownIdentity.outputs.eligible).toBe("false");
  expect(unknownIdentity.stdout).toContain("cannot verify integration identity");

  const protection = {
    enabled: true,
    required_status_checks: {
      enforcement_level: "everyone",
      contexts: [],
      checks: [{ context: "verify:full", app_id: 15368 }],
    },
  };
  const wrongProtectionApp = await runScenario(
    makeScenario({
      rules: [],
      protection,
      checks: [checkRun("validate"), checkRunWithApp("verify:full", 999), selfCheckRun],
    }),
  );
  expect(wrongProtectionApp.outputs.state).toBe("INELIGIBLE");
  expect(wrongProtectionApp.stdout).toContain(
    'required check "verify:full" from app id 15368 is missing',
  );

  const matchingProtectionApp = await runScenario(
    makeScenario({
      rules: [],
      protection,
      checks: [checkRun("validate"), checkRunWithApp("verify:full", 15368), selfCheckRun],
    }),
  );
  expect(matchingProtectionApp.outputs.state).toBe("ELIGIBLE");
});

test("self-check exclusion uses exact workflow identity, not basename", async () => {
  const otherWorkflow = checkRun("other-automerge", {
    conclusion: "FAILURE",
    checkSuite: {
      app: { databaseId: 15368, slug: "github-actions" },
      workflowRun: {
        workflow: {
          databaseId: 888,
          name: "other",
          resourcePath: "/agent-federation/.github/actions/workflows/other/automerge.yml",
        },
      },
    },
  });
  const result = await runScenario(
    makeScenario({ checks: [checkRun("validate"), otherWorkflow, selfCheckRun] }),
  );
  expect(result.outputs.state).toBe("INELIGIBLE");
  expect(result.outputs.eligible).toBe("false");
  expect(result.stdout).toContain('check "other-automerge" is not green');

  const previousSelfRun = checkRun("automerge / automerge", {
    conclusion: "CANCELLED",
    detailsUrl: `https://github.com/${repo}/actions/runs/123/job/1`,
    checkSuite: {
      app: { databaseId: 15368, slug: "github-actions" },
      workflowRun: {
        workflow: {
          databaseId: 777,
          name: "automerge",
          resourcePath: "/agent-federation/.github/actions/workflows/automerge-caller.yml",
        },
      },
    },
  });
  const excluded = await runScenario(
    makeScenario({ checks: [checkRun("validate"), previousSelfRun, selfCheckRun] }),
  );
  expect(excluded.outputs.state).toBe("ELIGIBLE");
});

test("ambiguous self-workflow identity needs review and ref fallback stays exact", async () => {
  const ambiguous = await runScenario(makeScenario(), { runId: "", workflowRef: "" });
  expect(ambiguous.outputs.state).toBe("NEEDS_REVIEW");
  expect(ambiguous.outputs.eligible).toBe("false");
  expect(ambiguous.stdout).toContain("auto-merge workflow identity");

  const fallback = await runScenario(makeScenario(), { runId: "998" });
  expect(fallback.outputs.state).toBe("ELIGIBLE");
  expect(fallback.outputs.eligible).toBe("true");
});

test("branch comparison uses an explicit status allowlist", async () => {
  const identical = await runScenario(
    makeScenario({ compare: { status: "identical", behind_by: 0 } }),
  );
  expect(identical.outputs.state).toBe("ELIGIBLE");
  expect(identical.outputs.eligible).toBe("true");

  const diverged = await runScenario(
    makeScenario({ compare: { status: "diverged", behind_by: 1, ahead_by: 1 } }),
  );
  expect(diverged.outputs.state).toBe("INELIGIBLE");
  expect(diverged.outputs.eligible).toBe("false");
  expect(diverged.stdout).toContain("branch is not up to date with main");

  const unknown = await runScenario(makeScenario({ compare: { status: "mystery", behind_by: 0 } }));
  expect(unknown.outputs.state).toBe("NEEDS_REVIEW");
  expect(unknown.outputs.eligible).toBe("false");
  expect(unknown.stdout).toContain('branch comparison status "mystery" for main is not recognized');

  const malformedCases: (JsonRecord | null)[] = [
    { behind_by: 0 },
    { status: "ahead" },
    { status: "ahead", behind_by: "0" },
    { status: "ahead", behind_by: -1 },
    { status: "ahead", behind_by: 0.5 },
    null,
  ];
  for (const compare of malformedCases) {
    const result = await runScenario(makeScenario({ compareResponses: [compare] }));
    expect(result.outputs.state).toBe("NEEDS_REVIEW");
    expect(result.outputs.eligible).toBe("false");
    expect(result.stdout).toContain("branch comparison data for main is incomplete or malformed");
  }
});

test("pre-merge revalidation passes when base and head are unchanged", async () => {
  const result = await runRevalidation(makeScenario(), {
    prNumber: "42",
    headSha: "head-sha",
    baseSha: "base-sha",
  });
  expect(result.exitCode).toBe(0);
  expect(result.outputs.state).toBe("ELIGIBLE");
  expect(result.outputs.ok).toBe("true");
  expect(result.stdout).toContain("pre-merge revalidation for PR #42 passed");
});

test("base movement between evaluation and pre-merge gate prevents merge", async () => {
  const scenario = makeScenario({
    prResponses: [
      defaultPr(),
      defaultPr({ base: { ref: "main", sha: "moved-base-sha", repo: { full_name: repo } } }),
    ],
    compareResponses: [
      { status: "ahead", behind_by: 0, ahead_by: 1 },
      { status: "behind", behind_by: 1, ahead_by: 1 },
    ],
  });
  const server = startServer(scenario);
  try {
    const evaluated = await executeStep(server, evaluatorScript, {
      GITHUB_RUN_ID: "999",
      GITHUB_WORKFLOW_REF:
        "agent-federation/.github/.github/workflows/automerge-caller.yml@refs/heads/main",
      INPUT_PR_NUMBER: "42",
      INPUT_DRY_RUN: "false",
    });
    expect(evaluated.outputs.state).toBe("ELIGIBLE");
    expect(evaluated.outputs.base_sha).toBe("base-sha");

    const revalidated = await executeStep(server, revalidationScript, {
      PR_NUMBER: evaluated.outputs.pr_number ?? "",
      EXPECTED_HEAD_SHA: evaluated.outputs.head_sha ?? "",
      EXPECTED_BASE_SHA: evaluated.outputs.base_sha ?? "",
    });
    expect(revalidated.exitCode).toBe(0);
    expect(revalidated.outputs.ok).toBe("false");
    expect(revalidated.outputs.state).toBe("NEEDS_REVIEW");
    expect(revalidated.stdout).toContain("base branch moved since eligibility evaluation");
    expect(revalidated.stdout).toContain("branch is not up to date with main");
  } finally {
    await server.stop(true);
  }
});

test("head movement before pre-merge gate also prevents merge", async () => {
  const scenario = makeScenario({
    prResponses: [
      defaultPr(),
      defaultPr({
        head: { ref: "feature", sha: "moved-head-sha", repo: { full_name: repo } },
      }),
    ],
  });
  const server = startServer(scenario);
  try {
    const evaluated = await executeStep(server, evaluatorScript, {
      GITHUB_RUN_ID: "999",
      GITHUB_WORKFLOW_REF:
        "agent-federation/.github/.github/workflows/automerge-caller.yml@refs/heads/main",
      INPUT_PR_NUMBER: "42",
      INPUT_DRY_RUN: "false",
    });
    expect(evaluated.outputs.state).toBe("ELIGIBLE");
    const revalidated = await executeStep(server, revalidationScript, {
      PR_NUMBER: evaluated.outputs.pr_number ?? "",
      EXPECTED_HEAD_SHA: evaluated.outputs.head_sha ?? "",
      EXPECTED_BASE_SHA: evaluated.outputs.base_sha ?? "",
    });
    expect(revalidated.outputs.ok).toBe("false");
    expect(revalidated.outputs.state).toBe("NEEDS_REVIEW");
    expect(revalidated.stdout).toContain("pull request head changed since eligibility evaluation");
  } finally {
    await server.stop(true);
  }
});
