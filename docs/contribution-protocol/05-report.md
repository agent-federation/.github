# Stage 6 — Report

**Protocol:** `AGENT-FEDERATION-CONTROL-PLANE-002`, slice version `0.1.0`  
**Normative:** yes, for adopters of this slice.  
**Output:** a Contribution Evidence Package recording the contributor's claims, evidence
references, provenance, and limitations.

## Purpose and epistemic boundary

A **Contribution Evidence Package** records what a contributor claims to have done, which
checks it claims to have run, what evidence it references, and what remains unknown,
unverified, skipped, or incomplete. It is an input to independent review, not a result of
review.

Every document in the package MUST state the boundary explicitly:

```json
"epistemicBoundary": {
  "selfAsserted": true,
  "grantsAuthority": false,
  "verificationNote": "Contributor claims only; not independent verification, trust, or approval."
}
```

`selfAsserted` MUST be `true`, `grantsAuthority` MUST be `false`, and `verificationNote`
MUST be a non-empty string. The object states the boundary; it does not make the claims
true.

## Package shape

A package is a related set of six documents. A repository MAY choose the storage or
attachment convention; the reference format requires all six and rejects unknown fields:

| Document | Normative content |
| --- | --- |
| `task.json` | Exact task contract snapshot (source text, SHA-256 digest, and validation result), plus matching `taskId` and `contractVersion`. Binds the package to the exact contract used. |
| `changes.json` | Every touched repository-relative path with operation (`added`, `modified`, `deleted`, `renamed`), optional description and evidence, and required `scopeDeviations` disclosure. For renames, `previousPath` is required; both paths count as touched. |
| `tests.json` | Verification results with unique `id`, optional `verificationItemId` and `acceptanceCriterionIds`, `required`, `status`, `commandOrCheck`, `exitCode` rules, optional timestamps/environment/output/evidence, and summary counts. |
| `invariant-checks.json` | One check per invariant, with invariant ID from the registry, status (`pass`, `fail`, `not-checked`, `unknown`), method for passes, and optional evidence. Every invariant named by the contract MUST be covered. |
| `provenance.json` | At least one entry describing the origin of a claim, with assurance label (`self-reported`, `host-recorded`, `authenticated`), statement, optional reference, and authentication details only where claimed. |
| `limitations.json` | Explicit disclosure of skipped/not-run/failed checks, incomplete acceptance criteria, scope deviations, non-passing or unknown invariant checks, known risks, unresolved issues, unavailable evidence, and unknown claims. |

All six documents share the format identity, version, and `taskId`; their `document` field
MUST match the file name. The reference binding uses format identity
`agent-federation-contribution-evidence` version `0.1.0`.

## Normative evidence rules

- Results MUST distinguish `passed`, `failed`, `skipped`, and `not-run`. A skipped,
  not-run, or failed required check MUST NOT be represented as successful verification. It
  may appear only as its actual status, counted as not passed, and disclosed in
  `limitations.json`.
- `passed` results carry `exitCode` `0` when an exit code is present; `failed` carries a
  non-zero exit code; `skipped` and `not-run` carry no exit code. Retries belong in evidence,
  not as duplicate results for the same verification-plan item.
- Every required verification-plan item MUST have exactly one result. A required item
  without a passing result makes the summary claim `requiredChecksPassed: false`.
- Every changed path outside the contract scope or matching a forbidden path MUST be
  disclosed in `scopeDeviations`. Disclosure does not authorize the change.
- Every acceptance criterion not covered by a passing result MUST be disclosed as an
  incomplete-acceptance-criterion limitation. A machine-checkable pass does not cover a
  human-reviewed criterion.
- Invariant checks MUST reference IDs that exist in the applicable registry. A `pass`
  MUST state its method and is a claim about that check, not proof of global invariant
  compliance.
- Provenance assurance labels MUST describe origin only. `host-recorded` requires the
  host in `recordedBy`; `authenticated` requires both an authentication mechanism and a
  verifiable reference. No label implies correctness, trust, or authorization.
- Evidence references MUST use one of `repo:<repository-relative-path>`,
  `package:<package-relative-path>`, or `https://<absolute-uri>`. Bare paths, non-HTTPS
  schemes, credentials in URLs, and ambiguous references are rejected. Validation does not
  fetch external references or verify their content.
- Local paths MUST follow deterministic repository/package path semantics (no absolute
  paths, `.`/`..` segments, empty segments, control characters, percent-encoded `.`, `/`
  or `\`, or unpaired surrogates). They are rejected, not normalized.

## Deterministic representation and binding

A package SHOULD be serialized deterministically so identical data produces identical
bytes: UTF-8 without BOM, LF line endings, valid RFC 8259 JSON with no duplicate member
names, object members sorted by Unicode code point, array order preserved, two-space
indentation, and exactly one trailing LF. The reference validator exports this canonical
serializer and accepts conforming JSON that follows the encoding rules.

The task snapshot digest is `sha256(UTF-8 bytes of the decoded taskContract.source string)`
written as `sha256:` plus 64 lowercase hexadecimal characters. No BOM, trailing newline,
newline normalization, Unicode normalization, or parse/re-serialize step is applied. The
source MUST be the exact contract text used.

## Explicit rule: claims are not a verdict or self-approval

A contributor's self-reported claims are evidence input. They are **not** a trust verdict,
an attestation, an independent verification result, an approval, or a merge authorization.
This slice introduces no self-approval path:

- A package MUST NOT contain or imply approval, assessor attestation, trust or acceptance
  verdicts, merge authorization, or a claim of independent verification. Keys asserting
  such verdicts are rejected by the reference validator.
- A contributor MUST NOT approve, accept, or merge its own contribution, enable auto-merge
  for it, set an approval label on it, or declare the task accepted. Those decisions belong
  to the repository's independent review and merge governance.
- A structurally valid package, a green schema validator, or a passing contributor test is
  not acceptance. Acceptance requires independent verification recorded outside the
  package, as described in [04-execute-and-verify.md](04-execute-and-verify.md).
- Provenance assurance—including `authenticated` or `host-recorded` labels—establishes
  origin only, never correctness, trust, or authority. Independent review must still
  inspect the actual work.

## Contributor reporting procedure

1. Assemble the package for the exact task contract snapshot and reviewed revision.
2. List every changed path and operation, including renames and deviations.
3. Record each required verification result with its real status, exit code, and output or
   evidence reference; record failures and skips rather than omitting them.
4. Check every contract invariant and record its status; mark what was not checked or is
   unknown and disclose it in limitations.
5. Label provenance honestly and disclose all limitations, unresolved risks, and missing
   evidence.
6. Run the repository's evidence validator if available and report the result as structural
   validation only.
7. Hand the package and revision to an independent reviewer through the repository's
   review channel.

## Reference binding in `agent-federation/.github`

- Format documentation: [`.agent/contribution/README.md`](../../.agent/contribution/README.md).
- Schemas: `.agent/contribution/schemas/` (`task`, `changes`, `tests`, `invariant-checks`,
  `provenance`, `limitations`, version `0.1.0`).
- Valid examples: `.agent/contribution/examples/valid-minimal/` and
  `.agent/contribution/examples/valid-full/`; negative fixtures under
  `.agent/contribution/examples/invalid/`.
- Validation commands: `bun run validate:contribution`, `bun run test:contribution`.
- Alignment with the gateway: [`specs/CP-002.4.0-protocol-alignment.md`](../../specs/CP-002.4.0-protocol-alignment.md)
  is a protocol-alignment document only; it does not deliver PAP packaging or verifier
  integration and does not change the boundary above.

The reference validator checks structure, cross-document consistency, the task snapshot
digest, required-check/status rules, invariant references, evidence-reference syntax,
provenance labels, and explicit disclosures. It does not authenticate contributors, prove
command execution, verify external logs, compare changed paths with the actual diff,
establish correctness or safety, or issue trust or approval verdicts.
