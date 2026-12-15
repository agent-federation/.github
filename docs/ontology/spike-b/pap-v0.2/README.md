# PAP v0.2 contract package

Status: **contract proposal**. The direction is ratified by the PAP v0.2 delta
proposal (`docs/ontology/spike-b/PAP-V0.2-DELTA.md`), but the contract itself is
not yet accepted by the owning repositories, and **no implementation is
authorized**. A separate decision is required after this contract is reviewed.

## What is here

| File | Role |
| --- | --- |
| `relation-evidence.schema.json` | Full schema for the new claim kind |
| `DELTAS.md` | Exact patches for `claims-relations` and `claims-reviews`, the manifest addition, and every cross-document invariant |
| `ACCEPTANCE.md` | Verifier, mapping and schema acceptance cases with expected diagnostics |
| `examples/` | Schema vectors for the new claim kind |

The two existing PAP schemas are given as patches, not as full copies, so PAP
v0.1 remains the single source text and this package does not create a second
copy that could drift.

## Sources

- PAP v0.1 schemas: `pap-verifier` at
  `03e47a588849e8a42b8a1249d63a74911a3cd898`.
- Format definition (RFC): `contract-builder` at
  `feafdfd3b41b7b0c67bf1410fadf3ad38f18ef33`.

## Boundaries

- The three delta items are unchanged: edge identity and qualifiers,
  edge-scoped evidence, recognition target and status.
- `approvals.scope` keeps its v0.1 meaning; the new semantic scope is
  `semanticScope`.
- Evidence bindings are claims, never verification results. Nothing here
  decides trust, authorization, conformance or acceptance.
- `reviewer.identity` is opaque and is never parsed into a structured producer;
  the structured mapping is documented as `null` with an explicit loss.
- A v0.1 verifier must never return `PASS` for a v0.2 package. Historically
  (`pap-verifier@03e47a5`) a manifest declaring `claims.relationEvidence` measured
  `FAIL`; RFC §4.9 requires `UNSUPPORTED`. The ordering prerequisite is completed
  by `pap-verifier` PR #15 (merge `d21ab32`), which now classifies an unsupported
  minor as `UNSUPPORTED` while keeping version-independent violations `FAIL`.

## What this package does not do

No schema is installed, no verifier code is changed, no check is added, and no
package is released. The examples are schema vectors, not complete PAP
packages. The schemas are proposal text and are not validated by the
control-plane subset validator.
