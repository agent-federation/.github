# PAP v0.2 delta proposal

Status: **proposal for ratification**. No implementation is authorized by this
document. It follows the Spike B mapping study (`docs/ontology/spike-b/MAPPING.md`)
and its CONTINUE decision.

Sources read at the pinned checkouts:

- **`pap-verifier`** (the authoritative verifier): `schemas/*.schema.json`,
  `src/manifest.ts`, `src/verify.ts` and `src/verify/loading.ts` for the
  version/compatibility behaviour;
- **`contract-builder`**: the PAP RFC
  (`docs/architecture/portable-assurance-package-rfc.md`, §4.7-§4.9, §15), which
  defines the format and to which `pap-verifier/AGENTS.md` itself points.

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

Identity rule: an edge is identified by `edgeId` when present, otherwise by the
tuple `(relation, from, to, canonical(qualifiers))`. `edgeId` is an instance
reference, never a relation type. `relation` stays the declared type name.

`papClaimsVersion` of this claim document becomes `"0.2"` when either field is
used.

### D2 - Edge-scoped evidence (`claims/relation-evidence.json`, new claim kind)

A new claim document, declared in the manifest as
`claims.relationEvidence: {path, digest}`:

```jsonc
{
  "papClaimsVersion": "0.2",
  "bindings": [
    {
      "id": "binding-1",
      "target": { "kind": "edge", "edgeId": "rel:uia:consumes:contract-builder" },
      "evidenceKind": "observation",        // observation | declaration | recognition
      "producer": { "kind": "repository", "id": "uia" },
      "provenanceRef": "binding-1-source",  // refers to a provenance binding
      "scope": { "kind": "contract", "id": "UIA-CORE-001@0.3.3" },  // optional
      "validity": { "from": "2026-09-01T00:00:00Z", "to": null },   // optional
      "status": null,                      // recognition only
      "decisionRef": null,                 // recognition only
      "basis": null                        // recognition only
    }
  ]
}
```

Target is discriminated, so type and instance can never be confused:

- `{kind: "edge", edgeId}` - about one relation instance;
- `{kind: "relationType", relation}` - about the type, not an instance;
- `{kind: "evidence", evidenceId}` - about another binding.

Cross-field invariants (claim `INVALID` when broken, like the existing
"provenance binding names an undeclared source" rule):

- every `edgeId` / `evidenceId` resolves within the same package;
- a `recognition` binding carries `status`, and a decided status also carries
  `producer` and `decisionRef`;
- `validity.from` and `validity.to` are RFC 3339 UTC and `from < to` when both
  are present; intervals are half-open `[from, to)`.

Why a separate document rather than an `evidence` array on edges: bindings have
their own ids, provenance and optional temporal fields, and they grow faster than
the edge set. Separate claim files are the existing PAP pattern (provenance,
reviews, producer report are already separate).

### D3 - Recognition target and status (`claims/reviews.json`)

Approvals gain:

```jsonc
{
  "id": "approval-1",
  "reviewer": { "identity": "domain:assurance", "keyId": "..." },
  "decision": "approved",                    // approved | rejected | disputed | unreviewed
  "decidedAt": "2026-11-05T00:00:00Z",
  "target": { "kind": "edge", "id": "rel:uia:consumes:contract-builder" },
  "scope": { "kind": "contract", "id": "PAP@0.1" },     // optional
  "validity": { "from": null, "to": null },              // optional
  "evidence": { "path": "...", "digest": "..." }
}
```

- `target` names what is recognized; a separate `subject` field is not
  introduced here, and `target` is never conflated with the package scope.
- `decision` adds `disputed` and `unreviewed`.
- `reviewer` and `decidedAt` are required except for `unreviewed`, which is an
  explicit record that a recognition exists with no decision. Absence of an
  approval is still not the same as an `unreviewed` record.
- `scope` and `validity` are optional and use the same shapes as D2.

## 4. Versioning and compatibility strategy

- `manifest.papVersion` becomes `"0.2"` only when a v0.2 feature is used. A
  package that uses no new field stays `"0.1"` and verifies exactly as today.
- Changed claim documents use `papClaimsVersion: "0.2"`; unchanged ones may stay
  `"0.1"` in the same package.
- `requiredFeatures` entries make partial support impossible to mistake for a
  `PASS`: `pap.relations.edge-identity`, `pap.claims.relation-evidence`,
  `pap.claims.reviews.recognition-target`.
- A v0.1 verifier seeing `papVersion: "0.2"` reports `UNSUPPORTED`
  (`pap.compat.minor-newer`), never `PASS` (RFC §4.9).
- The strict core schema stays strict: no unknown fields are tolerated; the new
  fields are known to a v0.2 verifier and a version error precedes schema
  interpretation for a v0.1 verifier.
- The `extensions` route is documented as rejected for this use: extension data
  is opaque to the verifier, so scope/validity/recognition semantics would not be
  checked at all.
- No removal, no rename, no default change; v0.1 documents remain valid.

## 5. Acceptance tests (to be written after ratification)

1. **Round trip**: seal a Spike A graph, map to PAP v0.2 claims, map back, assert
   byte-identical relation ids including a qualifier-bearing case.
2. **Edge evidence**: a binding with a resolvable `edgeId` verifies; an
   unresolvable `edgeId` makes the claim `INVALID`.
3. **Target discrimination**: `{kind: relationType}` is not accepted as edge
   evidence; `{kind: edge}` requires `edgeId`.
4. **Unreviewed vs absent**: an explicit `unreviewed` approval validates without
   `reviewer`/`decidedAt`; an `approved` approval without `reviewer` is
   `INVALID`; a package with no approval at all is distinguishable from a package
   with an `unreviewed` record.
5. **Disputed preserved**: `disputed` survives verification and is neither
   dropped nor converted into `rejected`.
6. **Validity**: half-open boundary cases; unknown bounds stay optional.
7. **v0.1 regression**: all existing PAP v0.1 fixtures produce the same verdicts.
8. **Forward refusal**: a v0.2 package on a v0.1 verifier is `UNSUPPORTED`,
   never `PASS`.
9. **Strictness**: an unknown field is still `INVALID`.
10. **No trust fields**: the verification report gains no `trusted` or
    `authorized` boolean.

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
