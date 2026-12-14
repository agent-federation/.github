# Agent Contributor Task Contract

This directory defines version `0.1.0` of the `agent-federation-contributor-task` format. A task is a declarative description of a bounded contribution: objective, repository path scope, relevant invariant IDs, declared operations, acceptance criteria, verification plan, and constraints. A contract is not an authorization token and a valid contract does not establish trust.

## Fields

`taskId` identifies the task; `contractVersion` selects this format version. `objective` states the intended result. `scope.allowedPaths` lists paths a consumer may consider in scope and must contain at least one pattern. `scope.forbiddenPaths` lists explicit exclusions. `invariants` references stable IDs in `.agent/invariants.json`; definitions remain canonical there. Invariant references must be unique within a task: repeated identical invariant IDs are rejected. `permissions.declaredOperations` records intended operations. `acceptanceCriteria` states what the deliverable must satisfy. Each criterion has an ID, description, and `machine-checkable` or `human-reviewed` mode; `reference` can point to its check or review instruction. A passing script does not automatically satisfy a human-reviewed criterion. `verificationPlan` lists checks and expected outcomes; required checks must actually run and pass, and a skipped or unrun required check is not successful verification. This plan specifies expectations only; results belong in a separate
[Contribution Evidence Package](../contribution/README.md), which records contributor
claims rather than establishing correctness or trust. `constraints` records task limits. Optional fields are `dependencies`, `unresolvedQuestions`, `expiresAt`, and `supersedes`.

Declared permissions are descriptive data only. The execution host, CI, or runtime is responsible for granting and enforcing actual permissions; this format and validator do not grant access, enforce a sandbox, authenticate a contributor, or establish trust.

## Path and glob semantics

Paths and patterns are repository-relative POSIX-style strings. Each must be non-empty, use `/`, not begin with `/`, contain no backslash or NUL, contain no `.` or `..` segment, have no drive prefix or URI scheme, and contain no empty segment. Malformed input is rejected rather than normalized.

The supported glob syntax is deliberately limited: `*` matches zero or more Unicode code points within one segment; `?` matches exactly one Unicode code point within one segment; and `**` matches zero or more complete path segments. These wildcards also match line terminators within a segment. `**` is valid only as an entire segment. Braces, extglob, negation, and other unsupported wildcard forms are rejected, not treated literally. Matching covers the entire normalized repository-relative path.

Forbidden patterns always take precedence. A path is permitted only when it matches at least one allowed pattern and no forbidden pattern. A path matching both is forbidden; matching neither means it is outside scope. Invalid paths, unsupported patterns, and an empty allowed scope fail closed. These rules give consumers deterministic interpretation; they do not prevent a contributor from changing files.

## Validation and limitations

Run `bun run validate:agent-tasks`. With no arguments it validates the two valid reference examples; a path argument validates the named task document. Invalid examples under `examples/` are rejection fixtures and are not passed as valid tasks by default. Schema shape validation is performed by the repository's `validate-specs.ts` profile, which supports the keywords documented in that file and is not full Draft 2020-12 JSON Schema validation. Task-specific semantic checks separately validate the contract version, path syntax, invariant references, local ID uniqueness, acceptance modes, and required expected outcomes. The reference validator checks contract documents only: it does not execute verification commands, evaluate actual contribution diffs, enforce scope or permissions, or prove that any task was performed correctly.
