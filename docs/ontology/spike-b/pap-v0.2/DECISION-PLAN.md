# Decision plan for PAP-VERIFIER-IMPLEMENT-V0.2

Status: proposal for audit. No code is changed by this document.

Basis: the ratified contract in this directory and the current code of
`pap-verifier@d21ab32` (`src/types.ts`, `src/verify/trust.ts`,
`src/verify/loading.ts`).

The six `unresolvedQuestions` of the task contract are classified as
BLOCKING, CONTRACT-DEFINED, IMPLEMENTATION-DEFINED or OUT-OF-SCOPE.

## Summary

| Question | Category | Separate decision needed |
| --- | --- | --- |
| U1 schema layout | IMPLEMENTATION-DEFINED | no |
| U2 payload limits | IMPLEMENTATION-DEFINED | no |
| U3 diagnostic granularity | CONTRACT-DEFINED | no |
| U4 `relationType` approvals | CONTRACT-DEFINED | no for A5; yes if report output is wanted |
| U5 role of `semanticScope` | CONTRACT-DEFINED | no |
| U6 stale `pap-verifier` pin | OUT-OF-SCOPE | yes, a separate control-plane task |

**BLOCKING: 0.** No question requires choosing new normative semantics: the
contract either answers directly or leaves a decision inside the implementation
that does not change observable contract behaviour.

---

## U1 - Schema layout

**Task text:** "How are v0.2 claim schemas laid out under schemas/ while v0.1
packages must stay valid: parallel v0.2 documents or a single versioned document
per claim kind?"

**Contract:** `DELTAS.md` §3 ("A v0.1 claim document keeps
`papClaimsVersion: "0.1"` and its v0.1 schema unchanged"), §1-§2;
`ACCEPTANCE.md` S1-S4.

**Fact:** `schemas/` is not read at runtime. The only mention is a comment in
`scripts/conformance-inputs.ts`; it is a published artifact, not a verifier
input.

**v0.1 parity / public interface:** editing v0.1 files would violate "v0.1
schema unchanged". Adding new files does not.

**Classification: IMPLEMENTATION-DEFINED.** The contract fixes a normative
requirement - v0.1 schema *semantics* remain unchanged and v0.1 packages stay
valid - but it does not mandate a physical layout. `DELTAS.md` deliberately
expresses the existing schemas as exact patches so that v0.1 remains the single
source text and no second copy is introduced; an unchanged v0.1 schema does not
by itself imply parallel full v0.2 documents.

Constraints on the chosen layout:

- v0.1 entry points keep their meaning and their documents stay valid;
- no competing source of truth and no unjustified duplicated schema
  definitions (prefer shared definitions with versioned entry points over
  copy-pasted v0.2 files);
- the rationale is recorded in the implementation, including why the layout is
  not observable to the verifier.

**Decision needed:** no. No contract change.

---

## U2 - Payload limits

**Task text:** "Does `claims.relationEvidence` need its own payload limits, or
does it reuse the existing claim limits?"

**Contract:** no numeric limits are specified; `DELTAS.md` §4 (E1-E12) bounds
structure only. `ACCEPTANCE.md` has no limit cases.

**Fact:** `Limits` in `src/types.ts` already has claim-specific entries
(`claimsFiles: 16`, `provenanceBindings: 100_000`, `relationEntities: 100_000`,
`relationEdges: 1_000_000`), and the shared `totalPayloadBytes` also covers the
new claim.

**v0.1 parity / public interface:** adding a `Limits` field and a
`DEFAULT_LIMITS` value does not change the v0.1 path; limit-exceeded
diagnostics are possible only for v0.2 packages.

**Classification: IMPLEMENTATION-DEFINED.** A conservative binding limit
modelled on the existing claim limits, plus a hostile-input test, is enough.
This is an operational security bound (RFC §10), not relation semantics; the
contract does not depend on it as long as the limit is above every contract
vector.

**Decision needed:** no. Requirement for the implementation: document the
value and fail closed.

---

## U3 - Diagnostic granularity

**Task text:** "Are new cross-document diagnostics limited to
`pap.package.claim-invalid`, or does the verifier need more specific codes and
severities?"

**Contract:** `DELTAS.md` §4 E2/E3 ("claim-level `INVALID`
(`pap.package.claim-invalid`), like a provenance binding naming an undeclared
source"); E5-E8 are cross-field invariants. RFC §4.7.1: a claim cross-field
invariant violation makes the claim `INVALID` and `integrity.package: FAIL`.
`ACCEPTANCE.md` V2, V5-V9, V11-V16, V24, V29d.

**v0.1 parity / public interface:** new codes would be new observable output.
The report schema does not enumerate codes, but the contract does not authorize
them. v0.1 is untouched.

**Classification: CONTRACT-DEFINED.** Use the existing
`pap.package.claim-invalid` (error severity) for all new cross-document
violations. Specific codes or other severities would require a contract change.

**Decision needed:** no.

---

## U4 - `relationType` approvals

**Task text:** "How are `relationType` approvals surfaced, given that they are
informational and never package-level review?"

**Contract:** `DELTAS.md` A5, §2 D3 ("`relationType` is allowed but
informational"); `ACCEPTANCE.md` V29-V29d.

**Fact:** `evaluateHumanReview()` in `src/verify/trust.ts` iterates every
approval today; an approval without package scope sets `anyBindingInvalid` and
can produce `INCOMPLETE`. In v0.2 every approval with a `target` must be
excluded from that loop entirely.

**v0.1 parity / public interface:** the "approval with target does not
participate" filter applies only to a v0.2 reviews claim; v0.1 approvals (no
target) count exactly as before. No new dimension is added.

**Classification: CONTRACT-DEFINED.** A5 says it is never aggregated into
package-level human review, trust or verdict. "Surfacing" beyond ordinary
validation is not defined by the contract, and a new diagnostic or report field
would change the public interface. Therefore: validate the record, exclude it
from human review, output nothing new.

**Decision needed:** no for A5. If explicit report output is wanted, that is a
separate public-interface decision.

---

## U5 - Role of `semanticScope`

**Task text:** "Does `semanticScope` feed any existing dimension, or is it
report-only data in v0.2?"

**Contract:** `DELTAS.md` §2 D2/D3 (optional field), A5 (a target-scoped
approval does not affect package-level review); `ACCEPTANCE.md` V29-V29b, V13.

**Fact:** none of the existing dimensions (`integrity`, `sources`, `checks`,
`signature`, `trust`, `humanReview`) takes a scope as input. The v0.1
`approvals.scope` is used only for human-review binding; `semanticScope` is a
separate field.

**v0.1 parity / public interface:** the field exists only in v0.2 documents;
v0.1 is untouched; no new dimension.

**Classification: CONTRACT-DEFINED.** It is validated record data with shape
`{kind, id}`, not an input to any dimension. A5 forbids using a target-scoped
approval as package-level review regardless of `semanticScope`.

**Decision needed:** no.

---

## U6 - Stale `pap-verifier` pin

**Task text:** "`compat-spec` still pins `pap-verifier` at `03e47a5`; updating
the pin after PR #15 and after this implementation is a separate control-plane
change."

**Contract:** the task text itself calls this a separate control-plane change.
The task scope is `src/**`, `tests/**`, `schemas/**` in `pap-verifier`.

**v0.1 parity / public interface:** updating the pin changes
`compat-spec.json`, `inventory.json`, and requires GATE-1..3; it is not part of
the verifier task.

**Classification: OUT-OF-SCOPE.** Different owning repository, different
change. Proposed follow-up: a separate control-plane task/PR "update the
pap-verifier pin to the implementation merge commit" after this implementation
merges, regenerating the inventory and running the gates.

**Decision needed:** yes, but as a separate task later.

---

## Order of work

Nothing blocks. Proposed order:

1. U2: choose the binding limit and record it in `src/types.ts`.
2. U1: choose and document a v0.2 schema layout consistent with the constraints above, without changing v0.1 schema semantics.
3. U3: use `pap.package.claim-invalid`.
4. U4: exclude target-scoped approvals from `evaluateHumanReview`.
5. U5: validate `semanticScope` without connecting it to dimensions.
6. U6: leave untouched; a separate task follows the merge.
