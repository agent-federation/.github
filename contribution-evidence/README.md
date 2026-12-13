# Agent Federation Contribution Evidence v0.1

**Format:** `agent-federation-contribution-evidence`  
**Version:** `0.1.0`  
**Serialization:** UTF-8 JSON

This specification defines a portable package of contributor claims about a contribution. A package has exactly these six documents:

```text
contribution/
  task.json
  changes.json
  tests.json
  invariant-checks.json
  provenance.json
  limitations.json
```

Schemas are in `schemas/`; examples are in `examples/`; negative fixtures are in `fixtures/invalid/`. Each document is a JSON object with `format` equal to `agent-federation-contribution-evidence` and `version` equal to `0.1.0`. Documents use UTF-8, no byte-order mark, and one LF (`0A`) after the final JSON value. JSON values are serialized using RFC 8785 JSON Canonicalization Scheme (JCS), then encoded as UTF-8 and terminated by that LF. Duplicate object member names, invalid Unicode, non-finite numbers, and numbers not exactly representable in the interoperable JSON number model are invalid. Arrays retain their specified order; producers sort set-like arrays by their documented key using Unicode code point order.

The LF terminator is part of each document's serialized file bytes. It is not part of a Task Contract digest. The Task Contract digest is SHA-256 over the exact UTF-8 source bytes of the contract as originally supplied, before parsing or normalization. `task.json` preserves those bytes in `taskContract.sourceBase64` (RFC 4648 standard alphabet, required padding, no whitespace); decode the field and hash the resulting bytes. The paired `sha256` is 64 lowercase hexadecimal characters. Never hash a parsed object or its JSON reserialization. A source containing a UTF-8 BOM is invalid. The contract snapshot is source text, not the package's task metadata.

## Normative semantics

The key words MUST, MUST NOT, REQUIRED, SHOULD, and MAY are normative.

### EP-01 — Claim separation

Every result is a contributor-supplied claim unless `provenance.json` identifies a host-recorded or independently authenticated source for that specific information. Structural validity is not proof of correctness, identity, authorization, trust, independent verification, or approval. Assurance labels describe the stated source only and imply none of those properties.

### EP-02 — Exact task binding

`task.json` contains the exact Task Contract source snapshot, task ID, contract version, source digest, validation status, and diagnostics. Validation status is `valid` or `invalid`. For an invalid contract, execution disposition MUST be `stopped` unless an explicitly authorized alternative process is identified with its authority reference and description; an invalid contract MUST NOT be presented as a normally accepted execution contract. Diagnostics are claims unless separately sourced.

### EP-03 — Change inventory

`changes.json` enumerates repository-relative paths and operation types `added`, `modified`, `deleted`, or `renamed`. A rename has distinct `fromPath` and `path`. Change IDs and paths are unique within the inventory. Scope deviations are explicitly listed, including an empty list when none are reported. This inventory is not proof of the repository diff.

### EP-04 — Verification results

`tests.json` records required checks and their results using `passed`, `failed`, `skipped`, or `not-run`. Every required check MUST have a result. A required check is successful only when its result is `passed`; skipped, not-run, absent, or failed is not successful verification. An empty `result` is permitted only for an explicitly optional check. Commands, exit codes, timestamps, environment, and output references are claims. Start and end timestamps, when present, are RFC 3339 UTC timestamps; end MUST NOT precede start.

### EP-05 — Invariant checks

`invariant-checks.json` records invariant IDs from the applicable repository invariant registry, identified by repository and registry reference. Status is `pass`, `fail`, `not-checked`, or `unknown`. A `pass` is a claim about that check only, not global invariant compliance. IDs MUST be unique within the document; the registry's authority and membership are not established by this format.

### EP-06 — Provenance

`provenance.json` labels each asserted information item `self-reported`, `host-recorded`, or `authenticated`. The label describes claimed origin and does not imply correctness, trust, or authorization. An `authenticated` item MUST name its authentication mechanism and include a verifiable evidence reference. Host-recorded means the package claims a host produced the record; this format does not validate that claim.

### EP-07 — Limitations

`limitations.json` explicitly lists skipped and not-run checks, incomplete acceptance criteria, scope deviations, known risks, unresolved issues, unavailable evidence artifacts, and unknown or unverified claims. Each category is present, even when its list is empty. Empty lists mean no limitations were reported, not that none exist. Entries should reference related check, change, or evidence IDs where available.

### EP-08 — Evidence references

Evidence references are either local or external. Local references are package-relative paths beginning with a package member (for example `changes.json`) or repository-relative paths beginning with a normal path component. They use `/` separators, UTF-8 NFC, and no empty, `.` or `..` segments, leading slash, backslash, drive prefix, URI scheme, query, fragment, percent-encoded separator, or control character. Paths are case-sensitive and are not resolved through symlinks by this specification. External references MUST be absolute HTTPS URIs with a host and without userinfo; fragments are permitted. Structural validation MUST NOT fetch any URI. Availability, authenticity, and content verification are separate responsibilities.

### EP-09 — Deterministic representation

All six files use the deterministic serialization rules above. JCS canonicalization sorts object members and uses its prescribed string and number representation. Set-like arrays are sorted by ID, path, or category as applicable; diagnostics, command arguments, and source text preserve their semantic order. Producers MUST emit the specified ordering. Identical semantic input data and identical source bytes MUST produce byte-identical output. A verifier may reject noncanonical serialization as outside the supported profile.

### EP-10 — No self-approval

The package MUST NOT contain approval, assessor attestation, trust verdict, merge authorization, or equivalent decision fields or claims. Independent review is a separate protocol operation. The schemas reject unknown fields in the supported profile; prose in descriptions and limitation text also MUST NOT be used to assert such a decision.

## Validation boundary

A future reference validator checks document presence and JSON syntax, supported schema profile, required fields and enums, task ID/version consistency, snapshot digest, unique IDs and paths, required-check/result consistency, invariant references against a supplied registry, evidence-reference syntax, provenance consistency, limitation categories, and forbidden decision fields. It performs no network access. It does not authenticate contributors, prove execution, verify external logs, establish that inventory matches a repository diff, establish correctness or safety, or issue trust or approval verdicts. PR1 defines the format only; it provides no validator.

## Package rules

All six documents are REQUIRED, including when a collection is empty. Cross-document `taskId` and `contractVersion` values MUST match `task.json`. Every evidence reference MUST pass EP-08. IDs are nonempty, stable strings unique in their declared collection. Producers MUST include `reportedScopeDeviations` in `changes.json` and corresponding limitation entries for deviations. `limitations.json` MUST contain all seven categories named in EP-07. This format does not assign identity or authority to the contributor or to any referenced source.

