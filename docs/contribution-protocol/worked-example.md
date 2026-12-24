# Worked Example — `agent-federation/pap-verifier`

**Protocol:** `AGENT-FEDERATION-CONTROL-PLANE-002`, slice version `0.1.0`  
**Target repository:** `agent-federation/pap-verifier` at
`4cd1d8d2edf5e87eef8f00d8cdf99314db788135` (the `pap-verifier` pin in
[`compat-spec.json`](../../compat-spec.json) version `0.3.0`).  
**Nature of this example:** instructional only. It is not an authorization for any change in
`pap-verifier`, not evidence of an actual contribution, and it does not modify
`pap-verifier`. The illustrative artifacts live under this docs directory and are not
issued tasks or real verification results.

The example follows one documentation-only contribution from `discover` through `report`.
Every `pap-verifier` command named below was checked against its `package.json` or CI
workflow at the pinned revision, and every `pap-verifier` path named below exists there.
Control-plane validation commands are named as such.

## 1. Discover

A contributor reads only tracked repository files at the pin:

| Source | Facts it establishes |
| --- | --- |
| [`AGENTS.md`](https://github.com/agent-federation/pap-verifier/blob/4cd1d8d2edf5e87eef8f00d8cdf99314db788135/AGENTS.md) | Repository purpose (independent PAP v0.1 verifier); import boundary enforced by `tests/boundary.test.ts`; CLI, report schema and exit codes are frozen RFC §9 surfaces; commands and layout. |
| [`README.md`](https://github.com/agent-federation/pap-verifier/blob/4cd1d8d2edf5e87eef8f00d8cdf99314db788135/README.md) | Purpose and canonical format owner (`contract-builder` RFC); offline, no-network, no-code-execution guarantees; CLI commands; schemas under `schemas/`. |
| [`package.json`](https://github.com/agent-federation/pap-verifier/blob/4cd1d8d2edf5e87eef8f00d8cdf99314db788135/package.json) | Scripts: `typecheck`, `lint`, `format:check`, `build`, `h2`, `test`, `pap`, `digest:verify`, `release:artifacts`; Bun `1.4.2` package manager, Node `>=20`. |
| [`.github/CODEOWNERS`](https://github.com/agent-federation/pap-verifier/blob/4cd1d8d2edf5e87eef8f00d8cdf99314db788135/.github/CODEOWNERS) | Every path is owned by `@zaebee`; the automation account cannot satisfy the Code Owner review. |
| [`docs/governance.md`](https://github.com/agent-federation/pap-verifier/blob/4cd1d8d2edf5e87eef8f00d8cdf99314db788135/docs/governance.md) | Roles (`@zaebee` maintainer/merge, `@it-start` automation that never merges or auto-merges); review rules from ODR-PROC-001/002; branch and PR conventions; release authority. |
| [`.github/workflows/ci.yml`](https://github.com/agent-federation/pap-verifier/blob/4cd1d8d2edf5e87eef8f00d8cdf99314db788135/.github/workflows/ci.yml) | Actual CI sequence: install, `bun audit`, typecheck, lint and format check, seed check, build, Node smoke test, `bun run h2`, tests. |
| [`.github/PULL_REQUEST_TEMPLATE.md`](https://github.com/agent-federation/pap-verifier/blob/4cd1d8d2edf5e87eef8f00d8cdf99314db788135/.github/PULL_REQUEST_TEMPLATE.md) | Proof commands, contract-surface checklist, verdict-parity rule, pre-review record fields (reviewer model/route, reviewed head SHA, verdict, findings). |
| `schemas/` and `src/` at the pin | Public interfaces: JSON Schemas under `schemas/` (including `verification-report.schema.json`, `manifest.schema.json`, `trust-policy.schema.json` and `schemas/v0.2/`); CLI in `src/cli.ts` and `bin/pap`. |

### Source conflict found during discovery

`AGENTS.md` summarizes CI as running `bun run audit`, but `package.json` defines no `audit`
script and `.github/workflows/ci.yml` runs `bun audit` directly. Under the precedence in
[01-discover.md](01-discover.md), the contributor follows the CI workflow and package
metadata, and reports the prose discrepancy as a knowledge-artifact freshness gap. The
example task below does not depend on an `audit` script.

### Gaps found during discovery

- `pap-verifier` does not publish a machine-readable repository knowledge artifact
  (`.agent/` is absent at the pin). This is recorded as a gap; the example contract and
  report therefore cite only facts traceable to the files above.
- Its canonical format lives in `contract-builder` decision records and RFC sections; those
  are referenced by link rather than copied.

## 2. Understand

The minimum artifact `pap-verifier` would publish on adoption is shown below as an
illustrative content table. This is not a published artifact; stable invariant IDs are not
assigned here because inventing IDs outside the owning repository would be false authority.

| Minimum element | Concrete content from the pinned revision | Source |
| --- | --- | --- |
| Identity and version | Repository `agent-federation/pap-verifier`, role: independent offline PAP v0.1 verifier. | `README.md`, `package.json` |
| Owners and review route | Maintainer `@zaebee` owns all paths and merges; automation pushes branches and never merges; independent-family pre-review required for code changes. | `.github/CODEOWNERS`, `docs/governance.md` |
| Interfaces | CLI `pap` (`bin/pap`, `src/cli.ts`); JSON Schemas under `schemas/`; verification report, manifest, claims and trust-policy contracts; `dist/` release entry point built by `bun run build`. | `README.md`, `AGENTS.md`, `schemas/` |
| Authoritative contracts | PAP RFC §4–§12 and Appendices A–E, and decision records in `contract-builder`; version pinned for the federation by the control plane's `compat-spec.json`. | `README.md`, `docs/governance.md` |
| Invariants (no IDs published yet) | Import boundary: only `node:` built-ins and `src/` modules; offline, no network, no package code execution, no unlisted file reads; CLI, report schema and exit codes frozen by RFC §9; releases are maintainer actions and nothing is published yet. | `AGENTS.md`, `README.md`, `docs/governance.md` |
| Verification workflows | `bun install --frozen-lockfile`, `bun run typecheck`, `bun run lint`, `bun run format:check`, `bun run build`, `bun run h2`, `bun test tests/package-smoke.test.ts`, `bun run test`; CI runs the same sequence. | `package.json`, `.github/workflows/ci.yml` |
| Known gaps | No machine-readable knowledge artifact; `AGENTS.md` CI summary names `bun run audit` while CI runs `bun audit`; no `docs/pins.json` in this repository at the pin (the control plane pins it). | Discovery above |
| Freshness | To be added with the artifact (`lastReviewed` date/revision); update when CLI, schemas, exit codes, commands, CI or ownership change. | [02-understand.md](02-understand.md) |

## 3. Contract

The example task contract is
[`examples/pap-verifier-docs-schema-index-example.task.json`](examples/pap-verifier-docs-schema-index-example.task.json).
It validates with the existing control-plane validator:

```bash
bun run validate:agent-tasks docs/contribution-protocol/examples/pap-verifier-docs-schema-index-example.task.json
# validate-agent-tasks: docs/contribution-protocol/examples/pap-verifier-docs-schema-index-example.task.json OK
```

Concrete fields:

| Field | Example value |
| --- | --- |
| `format` / `contractVersion` | `agent-federation-contributor-task` / `0.1.0` |
| `taskId` | `PAP-VERIFIER-DOCS-SCHEMA-INDEX-EXAMPLE` |
| `objective` | Add a short README section indexing the normative JSON Schemas under `schemas/` and stating that changing the CLI, exit-code contract or report schema requires a separate decision record. |
| `scope.allowedPaths` | `["README.md"]` |
| `scope.forbiddenPaths` | `src/**`, `schemas/**`, `fixtures/**`, `tests/**`, `scripts/**`, `bin/**`, `docs/**`, `.github/**`, `AGENTS.md`, `package.json`, `bun.lock` |
| `invariants` | `INV-PASS-NOT-INDEPENDENT`, `INV-SKIP-NOT-SUCCESS` — IDs resolve in [`.agent/invariants.json`](../../.agent/invariants.json) because this example is issued in the control-plane task format, like the existing `PAP-VERIFIER-IMPLEMENT-V0.2` contract. |
| `permissions.declaredOperations` | `read-repository-files`, `modify-files-in-scope`, `execute-verification-commands`, `create-commits`; the contract also carries the required enforcement statement. |
| `acceptanceCriteria` | `AC-SCHEMA-INDEX` (`human-reviewed`, review README against `schemas/`); `AC-SCOPE` (`machine-checkable`, diff lists only `README.md`); `AC-CHECKS` (`machine-checkable`, all required verification items pass). |
| `verificationPlan` | `VP-INSTALL` (`bun install --frozen-lockfile`), `VP-TYPECHECK` (`bun run typecheck`), `VP-LINT` (`bun run lint`), `VP-FORMAT` (`bun run format:check`), `VP-TEST` (`bun run test`), `VP-DIFF` (`git diff --name-only $(git merge-base HEAD origin/main)..HEAD`), `VP-REVIEW` (independent review of the final head). All `required: true`. |
| Evidence required | The six-document Contribution Evidence Package required by [05-report.md](05-report.md); results map to `verificationPlan` and `acceptanceCriteria` IDs. |
| `constraints` | Target pin `4cd1d8d2...`; illustrative not authorization; do not change CLI/exit codes/report schema/source/schemas; no publish/tag/release; no merge or auto-merge; a script pass does not satisfy the human-reviewed criterion; stop and request authorization on ambiguity. |
| `unresolvedQuestions` | Whether `README.md` is the maintainer-preferred location for the schema index; if not, a new contract is needed. |

Scope semantics applied to candidate paths:

| Candidate path | Matches allowed? | Matches forbidden? | Result |
| --- | --- | --- | --- |
| `README.md` | yes | no | Permitted. |
| `schemas/verification-report.schema.json` | no | yes (`schemas/**`) | Forbidden; stop. |
| `CHANGELOG.md` | no | no | Outside scope; stop and request authorization. |
| `README.md` if it also matched a forbidden pattern | yes | yes | Forbidden; forbidden wins. |

## 4. Execute

- The contributor may edit `README.md`, read repository files, run the verification
  commands, and create commits if the host grants those operations. The declared
  permissions are not grants; `pap-verifier` governance and host access rules control the
  actual operations.
- The contributor must not edit `schemas/`, `src/`, `tests/`, `fixtures/`, `docs/`,
  `.github/`, `AGENTS.md`, `package.json`, or `bun.lock`, even if the index would be "more
  complete" after a schema change. If the work requires a schema edit, the contributor stops
  and requests a new contract.
- Any skipped or failed required check is recorded as such; it is not converted to success.
  If `bun run test` fails for an unrelated reason, the contributor reports the failure and
  stops rather than weakening or skipping the check.

## 5. Verify

An independent reviewer (not the contributor or contributor-controlled automation; in
`pap-verifier` this also follows ODR-PROC-002 independent-family pre-review and the
maintainer-only merge rule in `docs/governance.md`) verifies at a specific head SHA:

1. Confirm the contract and scope: path `README.md` only, via `git diff --name-only
   $(git merge-base HEAD origin/main)..HEAD` (expected output `README.md`). Any other path
   is a scope violation, whether or not it was disclosed.
2. Confirm the required verification items:
   - `bun install --frozen-lockfile`, `bun run typecheck`, `bun run lint`,
     `bun run format:check`, `bun run test` (or the CI `check` job results bound to the same
     head SHA);
   - confirm `bun run test` actually ran the suite and no required item was skipped or
     not-run.
3. Evaluate `AC-SCHEMA-INDEX` personally: compare the new README section against the
   schema listing (`find schemas -type f` at the reviewed revision) and confirm it lists
   every schema and states the decision-record requirement. A contributor PASS or
   `validate:contribution` exit 0 does not satisfy this human-reviewed criterion.
4. Inspect the evidence package: confirm the embedded task snapshot digest matches
   `examples/pap-verifier-docs-schema-index-example.task.json`, the changed-path inventory
   matches the diff, limitations disclose what remains open, and the package contains no
   approval or verdict fields.
5. Record the outcome in the `pap-verifier` pull-request review channel using the
   pre-review record in its PR template (reviewer model and route, reviewed head SHA,
   verdict, findings and dispositions). Merge remains a `@zaebee` maintainer action; the
   contributing agent never merges or enables auto-merge.

The illustrative package below is the state *before* step 5: `VP-REVIEW` is `not-run`,
`AC-SCHEMA-INDEX` and `AC-CHECKS` have no independent assessment, and
`INV-PASS-NOT-INDEPENDENT` is `not-checked`. Therefore the task is **not accepted yet**,
even though all six contributor-run checks passed.

## 6. Report

The illustrative package is
[`examples/pap-verifier-evidence/`](examples/pap-verifier-evidence/task.json). It records the
exact task snapshot (SHA-256
`sha256:d08158aeee5b359f30669746e80c97b13d3ef1c99259037e653d8d0429f11036`), the claimed
README-only change, the six passed contributor-run checks plus one `not-run` required
review item, invariant checks, self-reported provenance, and limitations. Key fields:

- `tests.json` `summary`: `passed: 6`, `failed: 0`, `skipped: 0`, `notRun: 1`,
  `requiredChecksPassed: false`. The required `VP-REVIEW` item is `not-run`, not passed.
- `changes.json`: `README.md` `modified`; `scopeDeviations: []`.
- `invariant-checks.json`: `INV-SKIP-NOT-SUCCESS` `pass`;
  `INV-PASS-NOT-INDEPENDENT` `not-checked`.
- `limitations.json`: `LIM-REVIEW` (`not-run-check` → `RESULT-VP-REVIEW`),
  `LIM-AC-INDEX` and `LIM-AC-CHECKS` (`incomplete-acceptance-criterion`),
  `LIM-INV-INDEPENDENCE` (`invariant-not-checked`), and the open question.
- Every document carries `epistemicBoundary: { selfAsserted: true, grantsAuthority: false,
  ... }` and contains no approval, acceptance or trust verdict.
- The result values, timestamps and environment are illustrative, as stated in the entries
  and provenance; they are not claims of an actual `pap-verifier` run.

Structural validation in the control plane:

```bash
bun run validate:contribution docs/contribution-protocol/examples/pap-verifier-evidence
# validate-contribution: docs/contribution-protocol/examples/pap-verifier-evidence OK
```

That exit code validates structure and declared semantics only. It does not make the
package true, does not count as independent verification, and does not approve the change.

## Resolution summary

| Stage | Concrete artifact or command |
| --- | --- |
| `discover` | `AGENTS.md`, `README.md`, `package.json`, `.github/CODEOWNERS`, `docs/governance.md`, `.github/workflows/ci.yml`, `.github/PULL_REQUEST_TEMPLATE.md`, `schemas/` at `4cd1d8d2...` |
| `understand` | Minimum content table above; `pap-verifier` has not yet published `.agent/` (gap) |
| `contract` | `docs/contribution-protocol/examples/pap-verifier-docs-schema-index-example.task.json`; `bun run validate:agent-tasks <path>` |
| `execute` | Edit `README.md` only; stop on any out-of-scope need |
| `verify` | Independent reviewer at head SHA; `git diff --name-only ...`, `bun run typecheck`, `bun run lint`, `bun run format:check`, `bun run test`, manual criterion review; record in `pap-verifier` review channel |
| `report` | `docs/contribution-protocol/examples/pap-verifier-evidence/`; `bun run validate:contribution <path>`; claims only, no verdict |
