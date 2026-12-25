# PAP v0.2 acceptance contract

Status: **RATIFIED by ODR-PAP-011 on 2026-12-25**. These cases define v0.2
acceptance. Verifier cases are executable in `pap-verifier`; producer/mapping
cases remain outside this repository. Every case names its level:

- **V** - verifier behaviour (package verdict, claim status, diagnostics);
- **M** - producer/mapping behaviour between Spike A and PAP;
- **S** - JSON Schema validity of one document.

The exact diagnostic codes below are part of the contract. V26 is the
historical pre-PR #15 measurement; V26b-V26e pin the current expectation on the
compatibility-fixed verifier (merge commit `d21ab32`).

## V - verifier behaviour

| ID | Given | Then |
| --- | --- | --- |
| V1 | A package with a `relation-evidence` binding whose `edge` target matches an edge identity | Claim valid; `integrity.package` is not `FAIL` because of it |
| V2 | Same, with a `target: {kind: "edge", id}` that matches no edge | `pap.package.claim-invalid`, `integrity.package: FAIL` |
| V3 | Same, with `target: {kind: "relationType", id}` naming a declared relation | Claim valid |
| V4 | An edge-evidence binding that uses `{kind: "relationType"}` | Claim valid as type-level evidence, but it never counts as edge evidence |
| V5 | Two edges with the same explicit `edgeId` | `pap.package.claim-invalid`, `integrity.package: FAIL` |
| V5b | Two edges with identical `relation`, `from`, `to` and `qualifiers`, neither carrying `edgeId` | `pap.package.claim-invalid` (duplicate computed identity, R5) |
| V6 | Two bindings with the same `id` | `pap.package.claim-invalid`, `integrity.package: FAIL` |
| V7 | A binding targeting itself by `{kind: "evidence", id: <own id>}` | `pap.package.claim-invalid` |
| V8 | Two bindings targeting each other by `{kind: "evidence"}` | Valid; no closure is computed and no cycle is reported as an error |
| V9 | `provenanceRef` that matches no provenance binding | `pap.package.claim-invalid` |
| V10 | No `provenanceRef` | Valid; provenance is not synthesized |
| V11 | Inline decided recognition (`accepted`) with `producer: null` | `pap.package.claim-invalid` |
| V12 | Inline decided recognition with no `producer` key | `pap.package.claim-invalid` |
| V13 | Inline recognition `unreviewed` with no `producer` | Valid |
| V14 | `recognitionRef` to an approval whose `target` differs from the binding's target | `pap.package.claim-invalid` |
| V15 | `recognitionRef` to a `relationType` approval from an `edge` binding | `pap.package.claim-invalid` |
| V16 | `recognitionRef` plus a binding-level `producer` | `pap.package.claim-invalid` |
| V17 | `recognitionRef` to an `unreviewed` approval with no `reviewer` | Valid; structured attribution is unknown |
| V18 | `recognitionRef` to an `approved` approval | Valid; no binding-level producer is required |
| V19 | An `approved` approval with no `reviewer` | `pap.package.claim-invalid` |
| V20 | An `unreviewed` approval with no `reviewer` and no `decidedAt` | Valid |
| V21 | A package with no approvals | Valid; it stays distinguishable from one containing an `unreviewed` approval (the latter is a record) |
| V22 | `validity: {from: X, to: X}` or `from > to`, in `relation-evidence` or `claims-reviews` | `pap.package.claim-invalid` (A3/E11) |
| V23 | `validity: [a, b)` and `[b, c)` | Normative overlap predicate (E12) is false; both records stay valid |
| V23b | `validity: [a, c)` and `[b, d)` with `a < b < c < d` | Predicate is true; both records stay valid and no winner is selected. v0.2 defines no new conflict diagnostic |
| V23c | `validity: {from: X}` or `{to: Y}` only | Valid one-sided interval; an absent bound is unbounded for E12 |
| V23d | `from: 2026-01-01T10:00:00+02:00` (= 08:00Z), `to: 2026-01-01T09:00:00Z` | **Valid**: 08:00Z < 09:00Z as instants, although the strings compare in the opposite order |
| V23e | `from: 2026-01-01T09:00:00Z`, `to: 2026-01-01T10:00:00+02:00` (= 08:00Z) | `INVALID`: 09:00Z > 08:00Z as instants, although the strings compare in the accepted order |
| V23f | Intervals `[07:00Z, 10:00+02:00)` and `[10:00+02:00, 09:00Z)` | E12 is false: the bounds denote the same instant (08:00Z), so they touch, not overlap |
| V23g | Intervals `[07:00Z, 08:30Z)` and `[10:00+02:00, 09:00Z)` | E12 is true: `[08:00Z, 08:30Z)` |
| V24 | An unknown field in `relation-evidence` | `pap.package.claim-invalid` |
| V24b | An `approved` approval without `target` in a v0.2 reviews claim | `pap.package.claim-invalid` |
| V24c | A v0.2 claim document in a package whose manifest says `papVersion: "0.1"` | `pap.package.claim-invalid` |
| V24d | A v0.1 reviews claim (package-level approval, no `target`) inside a `"0.2"` package | Valid; v0.1 semantics preserved |
| V25 | All existing PAP v0.1 fixtures | Unchanged verdicts |
| V26 | A `papVersion: "0.2"` package on `pap-verifier@03e47a5` with `claims.relationEvidence` (historical, before PR #15) | Never `PASS`. Measured: `FAIL` (structural unknown) |
| V26b | The same package on `d21ab32` (PR #15 merge) | `UNSUPPORTED` with `pap.compat.minor-newer`; never `PASS` |
| V26c | On `d21ab32`: a v0.2 manifest whose field shape the v0.1 schema rejects | Not misreported as `FAIL`: `UNSUPPORTED`, schema mismatch not counted as an integrity failure |
| V26d | On `d21ab32`: v0.2 with artifact path `assurance-package.json` | `FAIL` with `pap.package.manifest-self-reference` |
| V26e | On `d21ab32`: v0.2 with duplicate or invalid declared paths | `FAIL` (`pap.package.path-duplicate` / `pap.package.path-invalid`) |
| V27 | A `papVersion: "0.2"` package using only v0.1 claim kinds on `d21ab32` | `UNSUPPORTED` (`pap.compat.minor-newer`); never `PASS` |
| V28 | The verification report of any v0.2 package | The v0.1 report schema is unchanged: `producerClaims.trusted` is still present and `false`, and no new trust/authorization field appears. The field is not interpreted as evidence of trust or authorization |
| V28b | A report generated for a v0.2 package | Validates against the unchanged v0.1 `verification-report` schema |
| V29 | A valid v0.2 approval with `target` and decision `approved` | Its decision is target-scoped: `dimensions.humanReview` is unaffected, and no package-level trust or verdict changes |
| V29b | A valid v0.2 approval with `target` and decision `rejected` | Same: target-scoped evidence, not a package-level rejection |
| V29c | A malformed v0.2 target-scoped approval | Claim validation still applies: package integrity may `FAIL`; target scoping excuses nothing |
| V29d | A v0.2 approval targeting an unresolved edge | `pap.package.claim-invalid`, `integrity.package: FAIL` |
| V30 | A v0.1 package-level approval in `claims/reviews.json` | It keeps the previous package-level human-review behaviour |

## M - mapping between Spike A and PAP

| ID | Given | Then |
| --- | --- | --- |
| M1 | A sealed Spike A graph, mapped to PAP and back | Byte-identical relation ids |
| M2 | A qualifier-bearing relation | Qualifiers survive the round trip and participate in the id |
| M3 | A symmetric relation with reversed endpoints | Same canonical id and same PAP edge identity |
| M4 | Absent qualifiers vs `{}` | Same canonical id |
| M5 | `edgeId` present but unequal to the canonical id | `pap.package.claim-invalid` |
| M6 | `reviewer.identity = "domain:assurance"` | Structured Spike A producer is `null`; the string is preserved in PAP and never parsed into `{kind: "domain", id: "assurance"}` |

## S - schema validity

| ID | Given | Then |
| --- | --- | --- |
| S1 | `examples/valid-binding.json` | Valid against `relation-evidence.schema.json` |
| S2 | `examples/invalid-recognition-ref-with-status.json` | Invalid |
| S3 | `examples/invalid-decided-without-producer.json` | Invalid |
| S5 | `examples/unreviewed-without-decision.json` | Invalid: every inline recognition requires `decisionRef` (E7) |
| S6 | `examples/unreviewed-with-decision.json` | Valid: `unreviewed` needs `decisionRef` but not a producer |
| S4 | An edge with a canonical `edgeId` longer than 256 characters but within the derived bound | Valid; no 256-character limit exists |
| V25b | A `relation-evidence` binding targeting an edge whose canonical id is longer than 256 characters | Target resolves; claim valid |
| V25c | A v0.2 approval targeting the same long edge id, referenced by a binding through `recognitionRef` | Approval target resolves and equals the binding target exactly; claim valid |

## Notes

- V2, V5-V9, V11-V16 and V24 are claim cross-field invariants: they fail package
  integrity, not a check outcome.
- V26 is the historical measurement on `03e47a5`. V26b-V26e are the current
  expectations on `d21ab32`; the ordering prerequisite is no longer pending.
- No case in this contract makes a trust, authorization or conformance decision.
