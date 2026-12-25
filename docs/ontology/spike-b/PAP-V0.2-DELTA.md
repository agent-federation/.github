# PAP v0.2 delta proposal

Status: **RATIFIED by ODR-PAP-011 on 2026-12-25**. The contract text is ratified;
implementation and v0.2 release preparation are authorized under that record. The
delta follows the Spike B mapping study (`docs/ontology/spike-b/MAPPING.md`) and
its CONTINUE decision.

Sources read at the pinned checkouts:

- **`pap-verifier`** at `03e47a588849e8a42b8a1249d63a74911a3cd898` (the
  authoritative verifier): `schemas/*.schema.json`, `src/manifest.ts`,
  `src/verify.ts` and `src/verify/loading.ts` for the version/compatibility
  behaviour;
- **`contract-builder`** at `feafdfd3b41b7b0c67bf1410fadf3ad38f18ef33`: the PAP
  RFC (`docs/architecture/portable-assurance-package-rfc.md`, §4.7-§4.9, §15),
  which defines the format and to which `pap-verifier/AGENTS.md` itself points.

`contract-builder/pap/` is a leftover copy from before the ODR-PAP-010 split. Its
schemas are byte-identical to `pap-verifier/schemas` today, but it is not treated
as authority and should not be cited as the verifier's source.

## 1. Why a delta at all

Spike B established that the Spike A evidence model cannot be expressed losslessly
in PAP v0.1 primitives:

- edges have no instance identity and no qualifiers;
- evidence binds to entities, never to edges;
- approvals are package-scoped and have only `approved` / `rejected`;
- there is no representation for scope or validity intervals.

Reification preserves existence and source but loses exactly the fields that make
evidence attributable. This document proposes the smallest verifier-checkable
delta, not a second engine.

## 2. Compatibility framework this proposal relies on

From RFC §4.9 and §15, as implemented today:

- `papVersion` is `major.minor`; within a major the core schema is frozen and a
  minor may add optional extensions/features, not new required core fields;
- a verifier supporting `0.1` reports `UNSUPPORTED` for `0.2` (`pap.compat.minor-newer`),
  never `PASS`;
- each claim file carries `papClaimsVersion`; an unknown version is
  `UNSUPPORTED` (`pap.claim.unsupported-version`), the dependent check is
  `NOT_EVALUATED`, and package integrity is not failed;
- the core schema is strict: unknown fields are `INVALID`;
- forward compatibility is carried by `extensions` (with `critical`) and
  `requiredFeatures`; a package must not be able to earn a `PASS` from a verifier
  that does not understand a feature it relies on.

## 3. Proposed changes

All changes are additive and optional. Nothing is renamed or removed.

The `target` contract is shared by D2 and D3:

```jsonc
{ "kind": "edge" | "relationType" | "evidence", "id": "<string>" }
```

Resolution is one hop, inside the same package, and never a transitive closure:

- `edge`: `id` matches an edge's `edgeId` (or its canonical id, D1) in
  `claims/relations.json`;
- `relationType`: `id` matches a declared `relations[].name` or an edge's
  `relation`;
- `evidence`: `id` matches a `bindings[].id` in `claims/relation-evidence.json`.

Duplicate ids (two edges with one `edgeId`, two bindings with one `id`) make the
claim `INVALID`. A self-reference (`{kind: "evidence", id: <own id>}`) is
`INVALID`. Longer cycles are structurally allowed but never traversed, because
no closure is defined.

### D1 - Edge identity and qualifiers (`claims/relations.json`)

`edges` items gain:

```jsonc
{
  "relation": "consumes",
  "from": "uia",
  "to": "contract-builder",
  "edgeId": "rel:uia:consumes:contract-builder",   // optional, unique
  "qualifiers": { "phase": "build" }               // optional, string map
}
```

- `edgeId` is unique within the relations claim document of a package.
- `qualifiers` absent and `{}` are the same value.
- The canonical instance id is computed exactly as Spike A
  `normalizeRelationId`:
  1. qualifiers are serialized in canonical (JCS) key order; absent = `{}`;
  2. a relation is symmetric when its declaration has `inverse === name`
     (already expressible in PAP v0.1, no new field);
  3. for a symmetric relation the endpoints are ordered lexicographically;
  4. `id = "rel:" + pe(subject) + ":" + pe(type) + ":" + pe(object)` plus an
     optional `"@" + sorted(pe(key) + "=" + pe(value)).join(",")`, where `pe` is
     percent-encoding.
- When `edgeId` is present it MUST equal the canonical id; a mismatch is
  `INVALID`. It exists so other records can address an instance without
  re-deriving the tuple.
- Mapping to Spike A: `edgeId` (or the canonical id when absent) is
  `relation.id`, `relation` is `relation.type`, `from`/`to` are
  `subject`/`object`, `qualifiers` are copied.
- Round-trip acceptance cases: a symmetric relation with reversed endpoints and
  no qualifiers; a qualifier-bearing relation; absent vs empty qualifiers
  produce the same id.

### D2 - Edge-scoped evidence (`claims/relation-evidence.json`, new claim kind)

Manifest: `claims.relationEvidence: {path, digest}`.

```jsonc
{
  "papClaimsVersion": "0.2",
  "bindings": [
    {
      "id": "binding-1",
      "target": { "kind": "edge", "id": "rel:uia:consumes:contract-builder" },
      "evidenceKind": "observation",
      "producer": { "kind": "repository", "id": "uia" },
      "provenanceRef": "prov-binding-1",
      "semanticScope": { "kind": "contract", "id": "UIA-CORE-001@0.3.3" },
      "validity": { "from": "2026-09-01T00:00:00Z", "to": null }
    }
  ]
}
```

Field rules:

- `producer`: `{kind: repository|domain|tool|agent, id}` or `null`. `null` means
  unknown attribution and is preserved; an importer never replaces it. For an
  **inline** decided recognition (`status != unreviewed` and no
  `recognitionRef`) the field MUST be present **and non-null**: a present
  `null` does not satisfy the requirement. It is not required for an
  `unreviewed` record, as in Spike A. A `recognitionRef` binding never carries a
  producer; a decided referenced approval is valid without one.
- `provenanceRef`: the id of a `ProvenanceBinding` in `claims/provenance.json`
  of the same package. It is a reference, not a copy. If present it MUST
  resolve; unresolved is `INVALID`. Absent means unknown provenance, never
  synthesized.
- `semanticScope` and `validity` are optional; validity is half-open
  `[from, to)`.
- `evidenceKind`: `observation | declaration | recognition`.

### D2/D3 - Two recognition records, one meaning

A recognition can appear as a D2 evidence binding and as a D3 review approval.
They are different record types, never substitutes:

- the **approval** is the review act: who decided, with which key, when;
- the **binding** is evidence about an edge: a pointer to that act
  (`recognitionRef`) or an inline external recognition when no review record
  exists.

The status mapping is fixed: `accepted <-> approved`, `rejected <-> rejected`,
`disputed <-> disputed`, `unreviewed <-> unreviewed`.

For `evidenceKind: recognition`, exactly one of:

- `recognitionRef`: an approval id that resolves in `claims/reviews.json` of the
  same package, and the referenced approval's `target` MUST equal this binding's
  `target` (same `kind` and `id`; a `relationType` approval never covers an
  `edge` binding in v0.2). Then `status`, `decisionRef`, `basis` and `producer`
  MUST be absent: the decision is read from the approval, and no second
  producer is recorded. `reviewer.identity` is an opaque attribution label (see
  below). If the referenced
  approval is `unreviewed`, it may have no reviewer (D3); the effective
  attribution is then unknown (`null`), which is valid because an undecided
  recognition requires no attribution. The decided-recognition rule is always
  evaluated against the referenced approval's decision, never against an absent
  binding-level `status`;
- inline `status`: `producer` and `decisionRef` are required when decided,
  `basis` is optional. Here `producer` is the attribution of this external
  recognition record itself.

Producer semantics are therefore unambiguous: with `recognitionRef` attribution
is exclusively the approval's reviewer; with inline status it is exclusively the
binding's producer. There is no inheritance and no implicit matching between
them.

Reviewer identity is opaque. `approvals.reviewer.identity` is an arbitrary
string and is never parsed, split or normalized into Spike A's structured
`producer {kind, id}`: `domain:assurance` does NOT become
`{kind: "domain", id: "assurance"}`. The deterministic mapping is:

- PAP approval -> Spike A producer: `null` (unknown structured attribution),
  while the raw identity string remains preserved in the PAP record;
- Spike A producer -> PAP: no existing field carries it losslessly. It needs an
  adapter or a future structured `reviewer.producer` field, which is not part of
  this delta.

This is an explicit, documented loss, not a silent conversion.

Both records may exist independently: an approval without a binding is a
decision not used as edge evidence; a binding with inline status is an external
recognition with no PAP review record.

### D3 - Recognition target and status (`claims/reviews.json`)

Existing `approvals.scope` keeps its v0.1 meaning
`{packageId, artifacts, packageIdentity}`. The new semantic scope is a separate
field and never redefines it.

Approvals gain:

```jsonc
{
  "id": "approval-1",
  "reviewer": { "identity": "domain:assurance", "keyId": "..." },
  "decision": "approved",                 // approved | rejected | disputed | unreviewed
  "decidedAt": "2026-11-05T00:00:00Z",
  "target": { "kind": "edge", "id": "rel:uia:consumes:contract-builder" },
  "semanticScope": { "kind": "contract", "id": "PAP@0.1" },  // optional
  "validity": { "from": null, "to": null },                   // optional
  "evidence": { "path": "...", "digest": "..." }
}
```

- `target` uses the shared contract above; for approvals, `edge` and `evidence`
  targets resolve as in D2, and `relationType` is allowed but informational.
- `decision` adds `disputed` and `unreviewed`.
- `reviewer` and `decidedAt` are required except for `unreviewed`, which is an
  explicit record that a recognition exists with no decision. Absence of an
  approval is still not the same as an `unreviewed` record.
- `semanticScope` and `validity` are optional and use the same shapes as D2.

## 4. Versioning and compatibility strategy

- `manifest.papVersion` becomes `"0.2"` only when a v0.2 feature is used. A
  package that uses no new field stays `"0.1"` and verifies exactly as today.
- Changed claim documents use `papClaimsVersion: "0.2"`; unchanged ones may stay
  `"0.1"` in the same package.
- `requiredFeatures` entries make partial support impossible to mistake for a
  `PASS`: `pap.relations.edge-identity`, `pap.claims.relation-evidence`,
  `pap.claims.reviews.recognition-target`.
- A v0.1 verifier must never return `PASS` for a v0.2 package. Historical
  measurement on `pap-verifier@03e47a5`: `papVersion: "0.2"` was recorded as
  `pap.compat.minor-newer`, but decoding continued; a manifest declaring
  `claims.relationEvidence` hit a structural unknown
  (`pap.package.unknown-field`), so `integrity.package = FAIL` and the verdict
  was `FAIL` before `UNSUPPORTED`. The guarantee is therefore **never `PASS`**.
- RFC §4.9 requires an `UNSUPPORTED` verdict for an unsupported version. The
  ordering prerequisite is completed by `pap-verifier` PR #15 (merge
  `d21ab32f427fdaaec6fc695424aadc107fb924c4`): classify by version before strict
  claim decoding, while version-independent violations still `FAIL`.
- The `extensions` route is documented as rejected for this use: extension data
  is opaque to a v0.1 verifier, is not claim-integrity checked as a claim file,
  and would force the evidence binding into inline manifest data instead of a
  digested document.
- No removal, no rename, no default change; v0.1 documents remain valid.

## 5. Acceptance tests (to be written after ratification)

1. **Round trip**: seal a Spike A graph, map to PAP v0.2 claims, map back, assert
   byte-identical relation ids including a qualifier-bearing case and a symmetric
   relation with reversed endpoints.
2. **Qualifier equivalence**: absent and `{}` qualifiers produce the same edge id.
3. **Edge evidence**: a binding with a resolvable `edgeId` verifies; an
   unresolvable `edgeId` makes the claim `INVALID`.
4. **Target discrimination**: `{kind: relationType}` is not accepted as edge
   evidence; `{kind: edge}` requires an `edgeId`; `{kind: evidence}` resolves
   `bindings[].id` in the same document.
5. **Target integrity**: duplicate `edgeId`/binding ids are `INVALID`; a
   self-reference is `INVALID`; a two-binding cycle is accepted but never
   traversed.
6. **Attribution**: a `null` producer stays `null`; an **inline** decided
   recognition with an absent producer **or `producer: null`** is `INVALID`; an
   `unreviewed` record may be unattributed.
7. **Provenance ref**: an unresolvable `provenanceRef` is `INVALID`; an absent one
   is not synthesized.
8. **Unreviewed vs absent**: an explicit `unreviewed` approval validates without
   `reviewer`/`decidedAt`; an `approved` approval without `reviewer` is
   `INVALID`; a package with no approval is distinguishable from one with an
   `unreviewed` record.
9. **Recognition records**: `recognitionRef` and inline status are mutually
   exclusive; the four mappings hold; an approval without a binding and a binding
   without an approval are both valid and remain distinguishable.
10. **Recognition target correspondence**: a binding targeting edge A that
    references an approval targeting edge B is `INVALID`; a `relationType`
    approval does not cover an `edge` binding.
11. **Recognition attribution**: with `recognitionRef`, a binding carrying its
    own `producer` is `INVALID`; a reference to an `unreviewed` approval without
    a reviewer is valid and leaves attribution unknown; a reference to a decided
    approval is valid without a binding-level producer, and its structured
    attribution stays unknown (the identity string `domain:assurance` maps to
    `null`, never to `{kind: domain, id: assurance}`, and stays preserved in
    PAP); with inline status, a decided recognition with `producer: null` is
    `INVALID`, and the binding producer is independent and never compared with a
    reviewer.
12. **Disputed preserved**: `disputed` survives verification and is neither
    dropped nor converted into `rejected`.
13. **Scope separation**: `approvals.scope` keeps its v0.1 package/artifact shape
    while `semanticScope` carries the new meaning.
14. **Validity**: half-open boundary cases; unknown bounds stay optional.
15. **v0.1 regression**: all existing PAP v0.1 fixtures produce the same verdicts.
16. **Forward refusal**: a v0.2 package on a v0.1 verifier is never `PASS`.
    Historical: on `pap-verifier@03e47a5` a manifest with
    `claims.relationEvidence` measured `FAIL`. Current: on `d21ab32` it must be
    `UNSUPPORTED`, while manifest self-reference and duplicate/invalid paths
    still `FAIL`.
17. **Strictness**: an unknown field is still `INVALID`.
18. **No new trust fields**: the existing v0.1 verification-report schema
    remains unchanged; `producerClaims.trusted` remains present and `false`; no
    new trust/authorization fields or assertions are introduced, and the
    existing field is not evidence of trust or authorization.

## 6. Security considerations

- Targets are resolved inside the same package; no path or URL is followed.
- A binding is a producer claim, not a verification result, exactly like the
  existing provenance claim (RFC §4.7.2).
- The delta adds no code execution, no network access and no new parser surface
  beyond additional validated fields.
- Conflicts remain unresolved: two approvals with opposite decisions coexist;
  the verifier reports them, it does not adjudicate.

## 7. Non-goals

No trust scoring, authorization, conflict adjudication, ontology reasoning,
signature scheme, temporal graph engine, or UIA lifecycle import. UIA's
`CONTESTED` and lifecycle stay prior art for later discussion.

## 8. Decision requested

Choose one:

- **Ratify**: authorize writing the v0.2 schema text and acceptance tests as a
  contract proposal (still no implementation);
- **Revise**: change the delta items or their shapes;
- **Reject**: keep PAP v0.1 and adopt an all-reification profile, accepting the
  documented losses (scope, validity, recognition status).
