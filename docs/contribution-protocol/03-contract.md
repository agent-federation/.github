# Stage 3 — Contract

**Protocol:** `AGENT-FEDERATION-CONTROL-PLANE-002`, slice version `0.1.0`  
**Normative:** yes, for adopters of this slice.  
**Output:** a task contract that records intended work, boundaries, acceptance criteria and
required evidence.

## Purpose and boundary

A **task contract** is a declarative agreement about one bounded contribution: its
objective, permitted and forbidden scope, invariants, declared permissions, acceptance
criteria, verification plan, required evidence, and constraints.

A task contract is not an authorization token, a permission grant, a sandbox, a trust
verdict, or proof that the work was done. Actual access is granted and enforced by the
execution host, CI, or runtime. Publishing or validating a contract does not authorize a
change; the issuing repository's governance owns who may request work and who may accept it.

## Required content

A conformant task contract MUST contain:

| Element | Requirement |
| --- | --- |
| Identity and version | A stable task identifier and contract format version. |
| Objective | A concise statement of the intended result. One task SHOULD cover one bounded concern. |
| Permitted scope | Repository-relative path patterns the contribution may touch, with at least one allowed pattern. |
| Forbidden scope | Explicit path patterns that must not be touched, even when they also match permitted scope. |
| Invariants | Stable invariant IDs that must remain true. Definitions remain in an invariant registry; the contract MUST make clear (for example in constraints or by the issuing repository convention) which registry/repository the IDs resolve in. |
| Permissions | Declared operations and prohibited operations, plus a statement that declared operations describe intent only and are granted/enforced by the host. |
| Acceptance criteria | Finite, unambiguous criteria, each with an ID, description, and verification mode: `machine-checkable` or `human-reviewed`, optionally with a reference to its check or review instruction. |
| Verification plan | Required commands/checks, their expected outcome, and whether each is required. |
| Evidence required | Which evidence the contributor must report. In the reference binding this is expressed by the verification plan and acceptance criteria plus the report package required by [05-report.md](05-report.md). A contract MUST NOT leave the required evidence implicit. |
| Constraints | Explicit limits, non-goals, and the rule that ambiguity or insufficient scope causes a stop rather than expansion. |
| Dependencies and open questions | Known prerequisites and unresolved questions, if any. |
| Optional lifecycle metadata | Expiry or supersession information when used; see below. |

## Scope and glob semantics

These semantics are normative:

1. Paths and patterns are repository-relative POSIX-style strings. Each MUST be non-empty,
   use `/`, not begin with `/`, contain no backslash or NUL, contain no `.` or `..` segment,
   have no drive prefix or URI scheme, and contain no empty segment. Malformed input is
   rejected, not normalized.
2. Supported glob syntax is intentionally limited: `*` matches zero or more Unicode code
   points within one segment; `?` matches exactly one Unicode code point within one segment;
   `**` matches zero or more complete path segments. `**` is valid only as an entire
   segment. Braces, extglob, negation, and other unsupported wildcard forms are rejected,
   not treated literally. Matching covers the entire normalized repository-relative path.
3. **Forbidden wins.** A path is permitted only when it matches at least one allowed
   pattern and no forbidden pattern. A path matching both is forbidden. A path matching
   neither is outside scope.
4. Invalid paths, unsupported patterns, and an empty allowed scope fail closed.
5. A requested change outside scope MUST stop and request authorization. The contributor
   MUST NOT silently widen scope, edit the contract to fit the change, or treat a disclosed
   deviation as authorized.
6. Scope and permissions are declarative boundaries, not sandbox enforcement. A contributor
   MUST NOT rely on the contract alone to prevent an action the host has not permitted.

If a constraint is ambiguous or unsupported, the contributor MUST report the concrete
question and pause the affected work instead of inventing semantics.

## Acceptance criteria and evidence

- A `machine-checkable` criterion MUST name an executable check or a machine-evaluable
  condition with an expected result.
- A `human-reviewed` criterion MUST be assessed by a reviewer. A passing script MUST NOT be
  represented as satisfying a human-reviewed criterion.
- Every verification-plan item marked required MUST actually run and pass for acceptance.
  A skipped, not-run, or failed required check is not successful verification and MUST be
  reported as such.
- The contract MUST identify the evidence required for hand-back, including the exact
  contract used, changed paths, commands and results, invariant checks, provenance
  statements, and limitations or deviations. In the reference binding these are the six
  documents of the Contribution Evidence Package, whose shape is normative in
  [05-report.md](05-report.md).
- The verification plan states expectations only. Actual results belong to the evidence
  package and remain contributor claims until independently checked.

## Authority, expiry and supersession

- Who may issue, amend or accept a task contract is a repository governance decision. This
  slice does not create that authority. A contract signed or published by an agent does not
  expand the agent's granted permissions.
- If a contract declares an expiry or a superseding contract, an expired or superseded
  contract MUST NOT be treated as active. The reference task format accepts optional
  `expiresAt` and `supersedes` metadata but its validator does not enforce time or supersession;
  enforcement belongs to the host or reviewer. Semantics not already fixed by repository
  governance are an [open question](open-questions.md).

## Validation and limits

Schema and semantic validation check document shape, path syntax, invariant-ID
resolution, uniqueness, acceptance modes, and required outcomes. They do not execute
verification commands, compare the contract with an actual diff, enforce permissions, or
prove that any task was performed correctly. A valid contract against a repository's
validator is a statement about the document, not an approval.

## Reference binding in `agent-federation/.github`

- Format: `agent-federation-contributor-task` version `0.1.0`; schema
  [`.agent/tasks/task.schema.json`](../../.agent/tasks/task.schema.json); semantics and
  field documentation in [`.agent/tasks/README.md`](../../.agent/tasks/README.md).
- Reference examples: `.agent/tasks/examples/valid-bounded-change-task.json`,
  `.agent/tasks/examples/valid-readonly-task.json`; invalid rejection fixtures are under
  `.agent/tasks/examples/`.
- Active task documents: `.agent/tasks/PAP-VERIFIER-IMPLEMENT-V0.2.json` and its amendment.
  Invariant IDs in them resolve in [`.agent/invariants.json`](../../.agent/invariants.json).
- Validation commands: `bun run validate:agent-tasks` and `bun run test:agent-tasks`.
- Worked example task:
  [`examples/pap-verifier-docs-schema-index-example.task.json`](examples/pap-verifier-docs-schema-index-example.task.json),
  documented in [worked-example.md](worked-example.md).

Known gap recorded for this binding: the reference contract has no dedicated
"evidence required" field; it is derived from the verification plan, acceptance criteria and
the evidence package. Whether to add an explicit field is an
[open question](open-questions.md).
