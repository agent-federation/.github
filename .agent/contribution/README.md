# Contribution Evidence Package 0.1.0

Format identity: `agent-federation-contribution-evidence`
Format version: `0.1.0`
Serialization: UTF-8 JSON

A Contribution Evidence Package records what a contributor claims to have done, which
checks they claim to have executed, what evidence references they provide, and what
remains unknown or unverified. It is a portable, deterministic, machine-readable document
set.

A package is **not** proof of correctness. It does **not** establish contributor identity,
authorization, trust, independent verification, or approval. Identity is not authority,
provenance is not proof, and a reported PASS is not truth.

## Epistemic boundary (EP-01)

Every result in a package is a contributor-supplied claim unless an independently
identified source establishes otherwise. A structurally valid package is not proof of
correctness or trust.

Each of the six documents therefore carries:

```json
"epistemicBoundary": {
  "selfAsserted": true,
  "grantsAuthority": false,
  "verificationNote": "Contributor claims; not independent verification."
}
```

`selfAsserted` MUST be `true`, `grantsAuthority` MUST be `false`, and
`verificationNote` MUST be a non-empty string. This object states the boundary; it does
not make the package true.

A contributor-produced package MUST NOT contain or imply an approval, assessor
attestation, trust verdict, or merge authorization (EP-10). Keys that assert such a
verdict are rejected by the reference validator. Independent review remains a separate
protocol operation.

## Package layout

A package root contains exactly these documents (additional evidence files may also
live beside them):

```text
contribution/
  task.json
  changes.json
  tests.json
  invariant-checks.json
  provenance.json
  limitations.json
```

All six documents are required. A package missing any of them is invalid. Every document
is a JSON object with this common envelope:

| Field | Type | Meaning |
|---|---|---|
| `format` | string, const `agent-federation-contribution-evidence` | Format identity. |
| `formatVersion` | string, const `0.1.0` | Format version. |
| `document` | string | One of `task`, `changes`, `tests`, `invariant-checks`, `provenance`, `limitations`. |
| `taskId` | string | Task Contract `taskId`; identical in all six documents. |
| `epistemicBoundary` | object | Boundary statement defined above. |

The `document` value MUST match the document's filename. Unknown members are rejected by
the schemas (`additionalProperties: false`).

## task.json (EP-02)

`task.json` MUST contain the exact Task Contract snapshot used for the contribution.

```json
{
  "format": "agent-federation-contribution-evidence",
  "formatVersion": "0.1.0",
  "document": "task",
  "taskId": "DOCS-ADD-TASK-CONTRACT-EXAMPLE",
  "contractVersion": "0.1.0",
  "epistemicBoundary": { "selfAsserted": true, "grantsAuthority": false, "verificationNote": "..." },
  "taskContract": {
    "source": "<exact UTF-8 Task Contract text>",
    "digest": "sha256:<64 lowercase hex characters>",
    "validation": {
      "result": "valid",
      "diagnostics": []
    }
  }
}
```

Requirements:

- `taskId` MUST equal the `taskId` in the embedded contract.
- `contractVersion` MUST equal the `contractVersion` in the embedded contract.
- `taskContract.source` MUST be the exact Task Contract text, including its original
  whitespace and newlines. It is embedded as a JSON string, so JSON escaping is decoded
  before the bytes are interpreted; no other transformation is permitted.
- `taskContract.digest` MUST be the SHA-256 digest of those exact UTF-8 bytes, written as
  `sha256:` followed by 64 lowercase hexadecimal characters. See "Digest semantics".
- `taskContract.validation.result` MUST be `valid` or `invalid`.
- `taskContract.validation.diagnostics` MUST be empty when the result is `valid`, and MUST
  contain at least one non-empty message when the result is `invalid`.

The reference validator independently validates the embedded contract against
`.agent/tasks/task.schema.json` and the Task Contract semantic rules, and rejects the
package when the claimed result disagrees with that independent determination.

An invalid contract MUST NOT be represented as a normally accepted execution contract. A
package whose embedded contract is invalid is rejected unless
`taskContract.alternativeProcess` is present with:

```json
"alternativeProcess": {
  "authorizedBy": "<who authorized the alternative process>",
  "reference": "<evidence reference to the authorization>"
}
```

Even with an authorized alternative process, the claimed validation result MUST be
`invalid`, the diagnostics MUST be non-empty, and the package still records only
contributor claims. `alternativeProcess` MUST be absent when the contract is valid.

## changes.json (EP-03)

`changes.json` MUST enumerate changed repository-relative paths and operation types.

```json
{
  "format": "agent-federation-contribution-evidence",
  "formatVersion": "0.1.0",
  "document": "changes",
  "taskId": "DOCS-ADD-TASK-CONTRACT-EXAMPLE",
  "epistemicBoundary": { "selfAsserted": true, "grantsAuthority": false, "verificationNote": "..." },
  "changes": [
    {
      "path": ".agent/tasks/README.md",
      "operation": "modified",
      "description": "Explain the required-check rule.",
      "evidence": ["repo:.agent/tasks/README.md"]
    }
  ],
  "scopeDeviations": []
}
```

- Supported operations: `added`, `modified`, `deleted`, `renamed`.
- `path` MUST be a valid repository-relative path.
- Touched paths MUST be unique within the document: a path may not appear twice in
  any role, and `path` and `previousPath` share one uniqueness space. This rejects
  duplicate destinations, duplicate rename sources, a rename source colliding with
  another change's destination, and a rename destination colliding with another
  change's source.
- `previousPath` is REQUIRED for `renamed` and MUST be absent for every other operation.
  It is also validated as a repository-relative path. For scope disclosure, both `path`
  and `previousPath` are treated as touched paths.
- `description` SHOULD be a concise summary. `evidence` is an optional array of evidence
  references.
- `scopeDeviations` is REQUIRED (it may be empty). A deviation has `path`,
  `description`, optional `reason`, and optional `evidence`. Each deviation path MUST
  identify a path that appears in `changes`.
- When the embedded Task Contract is valid, every changed path that is outside the task's
  `scope.allowedPaths` or matches `scope.forbiddenPaths` MUST be disclosed in
  `scopeDeviations`. Disclosure does not make the change authorized; it only makes the
  deviation explicit.
- The validator does not compare this inventory with an actual repository diff. The
  inventory is a claim.

## tests.json (EP-04)

`tests.json` MUST distinguish `passed`, `failed`, `skipped`, and `not-run`.

```json
{
  "format": "agent-federation-contribution-evidence",
  "formatVersion": "0.1.0",
  "document": "tests",
  "taskId": "DOCS-ADD-TASK-CONTRACT-EXAMPLE",
  "epistemicBoundary": { "selfAsserted": true, "grantsAuthority": false, "verificationNote": "..." },
  "results": [
    {
      "id": "RESULT-1",
      "verificationItemId": "VP-TASKS",
      "acceptanceCriterionIds": ["AC-TEXT"],
      "required": true,
      "status": "passed",
      "commandOrCheck": "bun run validate:agent-tasks",
      "exitCode": 0,
      "startedAt": "2026-12-13T18:00:00Z",
      "finishedAt": "2026-12-13T18:00:05Z",
      "environment": { "platform": "linux", "runtime": "bun 1.4.2" },
      "stdout": "validate-agent-tasks: OK",
      "evidence": ["https://ci.example.test/runs/1"]
    }
  ],
  "summary": {
    "passed": 1,
    "failed": 0,
    "skipped": 0,
    "notRun": 0,
    "requiredChecksPassed": true
  }
}
```

- `id` MUST be unique. `required` MUST be a boolean. `status` MUST be one of the four
  values.
- `verificationItemId`, when present, MUST name an item in the embedded Task Contract
  `verificationPlan`, and `required` MUST equal that item's `required` value.
- Exactly one result may reference a given `verificationPlan` item. Multiple results for
  the same item are rejected; there is no implicit "any passed" rule. Retry logs belong
  in evidence, not as duplicate plan-bound results.
- Every required `verificationPlan` item MUST have exactly one result.
- `acceptanceCriterionIds`, when present, MUST name acceptance criteria in the embedded
  contract. A criterion is covered only by a result with status `passed`.
- `exitCode` rules prevent a non-success from being represented as success:
  - `passed`: `exitCode`, when present, MUST be `0`. When absent, the result MUST carry
    `note`, `stdout`, or `evidence`.
  - `failed`: `exitCode` MUST be present and MUST NOT be `0`.
  - `skipped` and `not-run`: `exitCode` MUST be absent.
- `startedAt` and `finishedAt`, when present, MUST be RFC 3339 timestamps; when both are
  present, `finishedAt` MUST NOT precede `startedAt`. Timestamps are validated strictly:
  impossible calendar dates (for example February 29 in a non-leap year), out-of-range
  days, hours, minutes, seconds, and offsets are rejected rather than normalized. A `:60`
  second is accepted only when the offset-normalized UTC date appears in the validator's
  explicit table of announced leap-second dates (sourced from IERS Bulletin C via IANA
  tzdata). Future leap seconds are rejected until that table is deliberately updated;
  the validator does not predict or independently attest astronomical time.
- `environment` is an optional object with optional string members `platform`, `runtime`,
  `workingDirectory`, `commit`, and `host`.
- `stdout` and `stderr` are optional inline text. `evidence` is an optional array of
  evidence references for logs or CI artifacts.
- `summary` counts MUST equal the actual result counts by status (`notRun` counts
  `not-run`).
- `summary.requiredChecksPassed` MUST be `true` only when every required verification
  plan item has exactly one result and that result is `passed`. A duplicate plan-bound
  result makes it `false` because there is no unambiguous final result. Without a valid
  embedded contract it is `true` only when every required result is `passed`.
- A required check with a `skipped` or `not-run` result is not successful verification.
  It is permitted only when it is represented as such, is counted as not passed, and is
  disclosed in `limitations.json`.

## invariant-checks.json (EP-05)

`invariant-checks.json` MUST reference invariant IDs from the applicable repository
invariant registry (`.agent/invariants.json` in this repository).

```json
{
  "format": "agent-federation-contribution-evidence",
  "formatVersion": "0.1.0",
  "document": "invariant-checks",
  "taskId": "DOCS-ADD-TASK-CONTRACT-EXAMPLE",
  "epistemicBoundary": { "selfAsserted": true, "grantsAuthority": false, "verificationNote": "..." },
  "checks": [
    {
      "invariantId": "INV-SKIP-NOT-SUCCESS",
      "status": "pass",
      "method": "Ran bun run verify:all and inspected the exit code.",
      "evidence": ["repo:scripts/verify-federation.ts"]
    }
  ]
}
```

- Supported statuses: `pass`, `fail`, `not-checked`, `unknown`.
- Invariant IDs MUST exist in the registry and MUST be unique within the document.
- Every invariant listed by the embedded Task Contract MUST have a check entry. Checks
  for additional known invariants are allowed.
- A `pass` MUST identify its method with a non-empty `method` string. A `pass` is a claim
  about that particular check, not proof of global invariant compliance.
- `evidence` is an optional array of evidence references.

## provenance.json (EP-06)

`provenance.json` MUST distinguish contributor/tool claims from host-recorded or
independently authenticated information. `entries` MUST contain at least one entry.

```json
{
  "format": "agent-federation-contribution-evidence",
  "formatVersion": "0.1.0",
  "document": "provenance",
  "taskId": "DOCS-ADD-TASK-CONTRACT-EXAMPLE",
  "epistemicBoundary": { "selfAsserted": true, "grantsAuthority": false, "verificationNote": "..." },
  "entries": [
    {
      "id": "PROV-1",
      "subject": "Contributor identity",
      "assurance": "self-reported",
      "statement": "The contributor states that they are the author of this package."
    }
  ]
}
```

Initial assurance labels:

- `self-reported` — asserted by the contributor or a contributor-controlled tool.
- `host-recorded` — recorded by an execution host. `recordedBy` MUST identify the host.
- `authenticated` — asserted to be authenticated. `authentication.mechanism` MUST name the
  mechanism and `authentication.reference` MUST be a verifiable evidence reference. A
  package MUST NOT claim authenticated provenance without both.

An assurance label MUST NOT imply correctness, trust, or authorization. It describes
where information came from, not whether it is true. `authentication` is rejected on
entries whose assurance is not `authenticated`. `reference`, when present, MUST be a valid
evidence reference.

## limitations.json (EP-07)

`limitations.json` MUST explicitly record:

- skipped and not-run checks;
- incomplete acceptance criteria;
- scope deviations;
- known risks and unresolved issues;
- unavailable evidence artifacts;
- unknown or unverified claims.

```json
{
  "format": "agent-federation-contribution-evidence",
  "formatVersion": "0.1.0",
  "document": "limitations",
  "taskId": "DOCS-ADD-TASK-CONTRACT-EXAMPLE",
  "epistemicBoundary": { "selfAsserted": true, "grantsAuthority": false, "verificationNote": "..." },
  "limitations": [
    {
      "id": "LIM-1",
      "kind": "incomplete-acceptance-criterion",
      "description": "The human-reviewed acceptance criterion has not been reviewed.",
      "reference": "AC-REPORT",
      "status": "open"
    }
  ]
}
```

Supported `kind` values and their required references:

| Kind | Required when | `reference` |
|---|---|---|
| `skipped-check` | a test result is `skipped` | that result `id` |
| `not-run-check` | a test result is `not-run` | that result `id` |
| `failed-check` | a test result is `failed` | that result `id` |
| `incomplete-acceptance-criterion` | a contract criterion is not covered by a passing result | criterion `id` |
| `scope-deviation` | a change deviation is declared | deviation `path` |
| `invariant-fail` | an invariant check is `fail` | invariant `id` |
| `invariant-not-checked` | an invariant check is `not-checked` | invariant `id` |
| `invariant-unknown` | an invariant check is `unknown` | invariant `id` |
| `known-risk` | contributor-declared risk | free-form |
| `unresolved-issue` | contributor-declared issue | free-form |
| `unavailable-evidence` | referenced evidence is unavailable | free-form |
| `unknown-claim` | a claim remains unknown or unverified | free-form |

- `id` MUST be unique. `description` MUST be non-empty.
- `status` is optional and is `open` or `resolved`.
- The cross-referenced kinds MUST have the exact reference shown above; the validator
  rejects both missing and dangling disclosures.
- An empty limitations list is valid but does not establish that no limitations exist.

## Evidence references (EP-08)

An evidence reference is a string in exactly one of these forms:

```text
repo:<repository-relative-path>
package:<package-relative-path>
https://<absolute HTTPS URI>
```

- Local references MUST be repository-relative (`repo:`) or package-relative
  (`package:`) paths with deterministic path semantics.
- External references MUST be HTTPS URIs. `http:`, `file:`, and other schemes are
  rejected. HTTPS references MUST NOT contain userinfo (a username or password
  component) and MUST NOT contain raw whitespace, control characters, or backslashes.
- A bare path with no prefix is ambiguous and is rejected.
- Structural validation MUST NOT fetch arbitrary external URLs. Availability,
  authenticity, and content verification are separate responsibilities, and the
  validator does not perform them.

## Path semantics

Paths are POSIX-style strings, interpreted relative to their declared root
(repository or package). A path:

- MUST be non-empty and MUST NOT start or end with `/`;
- MUST use `/` separators and MUST NOT contain `\`;
- MUST NOT contain empty segments;
- MUST NOT contain `.` or `..` segments (therefore no parent traversal);
- MUST NOT be absolute and MUST NOT have a drive prefix or URI scheme;
- MUST NOT contain NUL or other control characters;
- MUST NOT contain percent-encoded `.`, `/`, or `\` sequences;
- MUST be well-formed Unicode (no unpaired surrogates);
- MUST be Unicode NFC.

Paths are rejected, not normalized. A path is never resolved against the filesystem by
structural validation.

## Deterministic representation (EP-09)

Package documents:

- MUST be UTF-8 without a byte-order mark;
- MUST use LF (`\n`) line endings and MUST NOT contain CR;
- MUST be valid RFC 8259 JSON with no trailing content;
- MUST NOT contain duplicate object member names.

Canonical serialization is defined so that identical input data produces byte-identical
output:

1. Recursively sort object members by Unicode code point of the member name.
2. Preserve array order.
3. Serialize with two-space indentation, `": "` between a name and value, and a comma
   followed by LF between members.
4. Use ECMAScript `JSON.stringify` string and number encoding.
5. End the document with exactly one LF.

The reference validator exports this serializer. Producers SHOULD emit canonical output;
the validator accepts any conforming JSON that satisfies the encoding rules above.

## Digest semantics (EP-02, EP-09)

The Task Contract snapshot digest is:

```text
sha256(UTF-8 bytes of the decoded taskContract.source string)
```

Input boundaries:

- The input is exactly the string value of `taskContract.source` after JSON decoding.
- `taskContract.source` MUST be well-formed Unicode; unpaired surrogates are rejected
  because they have no exact UTF-8 encoding.
- No byte-order mark is added.
- No trailing newline is added or removed.
- Newlines are not normalized (CRLF stays CRLF).
- No Unicode normalization is applied.
- The contract is not parsed and re-serialized. An implementation-defined JSON
  reserialization MUST NOT be used to compute the digest.

The digest is written as `sha256:` plus the lowercase hexadecimal SHA-256 value.

## Cross-document consistency

- All six documents MUST share the same `format`, `formatVersion`, and `taskId`.
- Each document's `document` value MUST match its filename.
- The task ID and contract version in `task.json` MUST match the embedded contract.
- Test results that reference verification plan or acceptance criteria IDs MUST use IDs
  from the embedded contract.
- Invariant checks MUST use registered invariant IDs.
- Limitations MUST disclose every cross-referenced skipped, not-run, or failed check,
  every uncovered acceptance criterion, every scope deviation, and every non-pass or
  unknown invariant check.

## Validation boundaries

The reference validator checks:

- document structure and supported schema profile;
- required fields and enum values;
- cross-document task ID and version consistency;
- task snapshot digest;
- unique IDs and path validity;
- required-check/status consistency;
- invariant references;
- evidence reference syntax;
- provenance assurance consistency;
- explicit disclosure of limitations and deviations.

It does **not**:

- authenticate contributors;
- prove command execution;
- verify external logs;
- prove that changed paths match the actual repository diff;
- establish correctness or safety;
- issue trust or approval verdicts.

## Reference validator

From the repository root:

```bash
bun run validate:contribution
bun run validate:contribution .agent/contribution/examples/valid-minimal
bun run test:contribution
```

With no arguments the validator checks the valid example packages. Invalid packages under
`examples/invalid/` are rejection fixtures and are exercised by the test suite, not
accepted by default.

The validator requires Bun and the repository's Task Contract schema and invariant
registry. It performs no network access.

## Versioning

The format identity and version are stable: `agent-federation-contribution-evidence`
version `0.1.0`. A breaking change to document shape or semantics requires a new
`formatVersion`; all six documents carry the version so a mixed package is rejected.
