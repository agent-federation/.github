# PAP v0.2 schema text: deltas

Status: **RATIFIED by ODR-PAP-011 on 2026-12-25**. The schema text is the normative
v0.2 delta; implementation and release preparation are authorized under that record.

Base version: PAP v0.1 schemas in `pap-verifier` at
`03e47a588849e8a42b8a1249d63a74911a3cd898` (`schemas/*.schema.json`).
Format definition: PAP RFC in `contract-builder` at
`feafdfd3b41b7b0c67bf1410fadf3ad38f18ef33`.

`relation-evidence.schema.json` in this directory is the full schema for the new
claim kind. The two existing schemas are given as exact patches rather than
full copies, so the v0.1 text remains the single source and no second copy is
introduced.

## 1. `claims-relations.schema.json` -> v0.2

`papClaimsVersion` becomes `"0.2"` when a new field is used.

In `properties.edges.items.properties`, add:

```jsonc
"edgeId": {
  "type": "string",
  "minLength": 1
  // no maxLength: the id is derived and can legitimately exceed 256
},
"qualifiers": {
  "type": "object",
  "maxProperties": 16,
  "propertyNames": { "pattern": "^[A-Za-z][A-Za-z0-9._-]{0,63}$" },
  "additionalProperties": { "type": "string", "maxLength": 256 }
}
```

A fixed `maxLength: 256` on `edgeId` was wrong: percent-encoding can expand bounded
inputs well past it. The id length is bounded by its constituents (endpoints
256, type 128, at most 16 qualifier entries) and is not capped separately.

`required` stays `["relation", "from", "to"]`.

### Normative invariants

- **R1.** `edgeId` is unique among edges of one relations claim.
- **R2.** Canonical id:
  `rel:` + `pe(from)` + `:` + `pe(relation)` + `:` + `pe(to)` plus
  `@` + sorted `pe(key)=pe(value)` joined by `,` when qualifiers are non-empty;
  absent qualifiers equal `{}`. `pe(value)` is defined exactly: encode the UTF-8
  bytes of the string; leave only RFC 3986 unreserved characters
  (`A-Z a-z 0-9 - . _ ~`) as-is; write every other byte as `%XX` with uppercase
  hex. No Unicode normalization (NFC/NFD) is applied: strings are encoded as
  given. Qualifier keys are sorted by Unicode code point order of the raw key
  before encoding (the key pattern is ASCII, so this is plain byte order).
- **R3.** A relation is symmetric when its declaration has
  `inverse === name`; then endpoints are ordered lexicographically for R2.
- **R4.** If `edgeId` is present it MUST equal the R2 id of its own edge.
- **R5.** Edge instance identity is `edgeId` when present, otherwise the R2 id.
  Two edges MUST NOT share an identity, whether it is explicit or computed.

## 2. `claims-reviews.schema.json` -> v0.2

`papClaimsVersion` becomes `"0.2"` when a new field is used.

In `properties.approvals.items.properties`:

```jsonc
"decision": { "enum": ["approved", "rejected", "disputed", "unreviewed"] },
"target": {
  "type": "object",
  "additionalProperties": false,
  "required": ["kind", "id"],
  "properties": {
    "kind": { "enum": ["edge", "relationType", "evidence"] },
    // no independent maxLength: an edge target must be able to carry the
    // full canonical id from R2, which has no 256-character cap
    "id": { "type": "string", "minLength": 1 }
  }
},
"semanticScope": {
  "type": "object",
  "additionalProperties": false,
  "required": ["kind", "id"],
  "properties": {
    "kind": { "enum": ["repository", "contract", "domain", "path"] },
    "id": { "type": "string", "minLength": 1, "maxLength": 512 }
  }
},
"validity": {
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "from": { "type": "string", "format": "date-time" },
    "to": { "type": "string", "format": "date-time" }
  }
}
```

`approvals.scope` is unchanged: it keeps `{packageId, artifacts,
packageIdentity}`. `semanticScope` is a different field with a different
meaning.

`reviewer` and `decidedAt` are removed from the unconditional
`required` array of the v0.1 approval item. It becomes:

```jsonc
"required": ["id", "decision", "target"]
```

`target` is required in a `papClaimsVersion: "0.2"` reviews document. A
package-level approval, which has no relation to target, stays in a v0.1 reviews
document (mixed claim versions are allowed, section 3).

At the item level add:

```jsonc
"if": {
  "properties": { "decision": { "const": "unreviewed" } },
  "required": ["decision"]
},
"else": { "required": ["reviewer", "decidedAt"] }
```

### Normative invariants

- **A1.** `reviewer` and `decidedAt` are required unless `decision` is
  `unreviewed`.
- **A2.** An `unreviewed` approval is an explicit record that a recognition
  exists without a decision. Absence of an approval is not that record.
- **A3.** `validity`, when present, is half-open `[from, to)` and MUST satisfy
  `from < to` when both are present; equal or reversed bounds are `INVALID`.
  One-sided intervals (only `from`, only `to`) are allowed. The same rule
  applies to `relation-evidence.validity` (E11). Bounds are compared as
  **absolute instants**: each RFC 3339 `date-time` is interpreted with its UTC
  offset applied, never compared as a string. Two timestamps that denote the
  same instant with different offsets are the same instant.
- **A4.** `reviewer.identity` is opaque. It MUST NOT be parsed or normalized into
  a structured producer.
- **A5.** A v0.2 approval carrying `target` is target-scoped: its *decision* is
  never aggregated into package-level human review (`dimensions.humanReview`),
  trust or verdict. It is still subject to normal claim, schema and
  cross-document validation: a malformed approval or an unresolved target can
  still make package integrity `FAIL`. Package-level human review stays in a
  v0.1 reviews claim.

## 3. `manifest.schema.json` -> v0.2

In `properties.claims.properties`, add:

```jsonc
"relationEvidence": { "$ref": "#/$defs/claimRef" }
```

`papVersion` is `"0.2"` when a v0.2 feature is used.

## 3. Claim version transitions

- A v0.1 claim document keeps `papClaimsVersion: "0.1"` and its v0.1 schema
  unchanged.
- A v0.2 document of a changed kind replaces the base `const: "0.1"` with
  `const: "0.2"`.
- New fields (`edgeId`, `qualifiers`, `target`, `semanticScope`, `validity`,
  `decision: disputed/unreviewed`, `claims.relationEvidence`) are valid **only**
  in a v0.2 document. In a v0.1 document they are unknown fields and `INVALID`.
- `manifest.papVersion` MUST be `"0.2"` when any claim document is v0.2 or
  `claims.relationEvidence` is declared. A v0.2 claim document in a package
  whose manifest says `"0.1"` is `INVALID` (inconsistent declaration).
- A v0.1 claim document inside a `"0.2"` package is allowed and keeps v0.1
  semantics; for example package-level approvals stay in a v0.1 reviews claim.
- An unknown `papClaimsVersion` keeps the RFC behaviour: `UNSUPPORTED`
  (`pap.claim.unsupported-version`), dependent check `NOT_EVALUATED`, package
  integrity not failed. `requiredFeatures` MUST
include the features the package relies on:

- `pap.relations.edge-identity`
- `pap.claims.relation-evidence`
- `pap.claims.reviews.recognition-target`

## 4. Cross-document invariants (`relation-evidence`)

- **E1.** `bindings[].id` is unique within the document.
- **E2.** Target resolution, one hop, same package:
  - `{kind: "edge"}` -> an edge identity (R5) in `claims/relations.json`;
  - `{kind: "relationType"}` -> a `relations[].name` or an edge's `relation`;
  - `{kind: "evidence"}` -> a `bindings[].id` in the same document.
- **E3.** A target that does not resolve is a claim-level `INVALID`
  (`pap.package.claim-invalid`), like a provenance binding naming an undeclared
  source. It is not a check limitation.
- **E4.** A binding MUST NOT target itself (`{kind: "evidence", id: <own id>}`).
  Longer cycles are allowed structurally but are never traversed; no closure is
  defined.
- **E5.** If `provenanceRef` is present it MUST resolve to a `bindings[].id` in
  `claims/provenance.json` of the same package. Absent means unknown provenance
  and is never synthesized.
- **E6.** `producer` is `{kind, id}` or `null`. `null` is unknown attribution and
  is preserved. For an inline decided recognition (`status` in
  `accepted`/`rejected`/`disputed`, no `recognitionRef`) it MUST be a non-null
  object. A `recognitionRef` binding MUST NOT carry `producer`.
- **E7.** For `evidenceKind: recognition`, exactly one of:
  - `recognitionRef`, which resolves to an approval in `claims/reviews.json`
    whose `target` equals this binding's `target` (same `kind` and `id`), with
    `status`, `decisionRef`, `basis` and `producer` absent; or
  - inline `status`, with `decisionRef` and (when decided) `producer` required.
- **E8.** With `recognitionRef`, the effective decision is the approval's
  `decision` (`approved`, `rejected`, `disputed` or `unreviewed`). The
  decided-recognition requirement is evaluated against it, never against the
  absent binding-level `status`.
- **E9.** Status mapping: `accepted <-> approved`, `rejected <-> rejected`,
  `disputed <-> disputed`, `unreviewed <-> unreviewed`.
- **E10.** An approval without a binding and a binding with inline status and no
  approval are both valid and stay distinguishable.
- **E11.** `relation-evidence.validity` follows A3 exactly: half-open
  `[from, to)`, `from < to` when both are present, one-sided intervals allowed.
  Unknown bounds are never proof of non-overlap.
- **E12.** Normative overlap predicate for `[fromA, toA)` and `[fromB, toB)`,
  with an absent bound read as unbounded on that side and every bound read as
  an absolute instant (A3):
  `overlaps = max(instant(fromA), instant(fromB)) < min(instant(toA), instant(toB))`.
  `[a, b)` and `[b, c)` do not overlap; `[a, c)` and `[b, d)` with
  `a < b < c < d` do. v0.2 introduces no conflict diagnostic; if one is added
  later it MUST use this predicate and MUST NOT select a winner.

## 5. Compatibility

- v0.1 packages unchanged; v0.1 claim documents may coexist with v0.2 ones.
- A v0.1 verifier must never return `PASS` for a v0.2 package. Historical
  measurement on `pap-verifier@03e47a5` (before PR #15): a manifest declaring
  `claims.relationEvidence` was a structural unknown, so
  `integrity.package = FAIL` and the verdict was `FAIL` before `UNSUPPORTED`.
  RFC §4.9 requires `UNSUPPORTED`.
- The ordering prerequisite is completed by `pap-verifier` PR #15, merge commit
  `d21ab32f427fdaaec6fc695424aadc107fb924c4`: an unsupported minor is classified
  as `UNSUPPORTED` (`pap.compat.minor-newer`) before the v0.1 schema is applied,
  while version-independent structural violations (manifest self-reference,
  duplicate or invalid declared paths) still `FAIL`.
- Strict core schema stays strict: unknown fields are `INVALID`.
- The verification report schema is unchanged. `producerClaims.trusted` stays
  present and `const: false`; no new trust or authorization assertion is added
  for v0.2, and that field is never evidence of trust or authorization.
