# Spike B: mapping study

Scope: can the Spike A evidence model be expressed with existing primitives?
Three systems are compared at their pinned sources:

- **Spike A** (`docs/ontology/spike-a/`): relation-scoped evidence, conflict
  diagnostics, no lifecycle.
- **PAP v0.1** (`pap/schemas/*.schema.json` at contract-builder `feafdfd`):
  package claims, review approvals, entity-bound provenance.
- **UIA-CORE-001** (`uia/src/core/*.ts` at `ffe2e91`): assessments, local
  acceptance, lifecycle, contested assurance.

Verdict vocabulary: **direct** (a primitive exists), **reified** (only by
encoding meaning in names/ids or extra entities, with loss), **not expressible**
(no primitive and no lossless encoding).

This document decides nothing by itself. It ends with a proposed stop/continue
decision for review.

## 1. Spike A <-> PAP v0.1

PAP claim documents: `claims-relations` (entities, relation types, edges),
`claims-provenance` (entity-bound source bindings), `claims-reviews`
(package-scoped approvals), `claims-producer-report` (check claims), plus the
`manifest` and `trust-policy`.

| Spike A field | PAP v0.1 primitive | Verdict |
| --- | --- | --- |
| Entity (opaque id) | `claims-relations.entities {id, kind}` | Direct (Spike A carries no kind) |
| Relation type, endpoints | `relations {name, from, to, inverse}` | Direct |
| Relation instance | `edges {relation, from, to}` | Direct |
| Relation identity (escape, symmetry) | Ids are opaque strings; no identity rule | Reified by convention: use the Spike A id as the edge strings |
| `qualifiers` | No field; only inside relation `name` or entity ids | Reified, lossy |
| Observation on a relation (`method`) | No evidence on edges; reify as entity + `supports` edge | Reified, lossy |
| Declaration on a relation (`form`, `asserts`) | Same reification; `form`/`asserts` only in ids | Reified, lossy |
| Recognition on a relation (`status`, `recognizes`, `subject`) | `claims-reviews.approvals` are package-scoped, `approved`/`rejected` only | Not expressible per relation |
| `producer` | `provenance.sourceId` for entities; `approvals.reviewer.identity`; `producerReport.checker` | Partial (no producer on edges) |
| `provenance {repo, sha, path, locator}` | `bindings {entityId, sourceId, locator(byte-range), quote.digest}` | Direct for entities, **not** for relations |
| `recordedAt` | `approvals.decidedAt`, `producerReport.checkedAt` | Partial (no time on observations/declarations) |
| `scope` | `approvals.scope {packageId, artifacts, packageIdentity}` only | Not expressible generally |
| `validity {from, to}` | Only `trust-policy.issuedAt/expiresAt` | Not expressible |
| Recognition `status` (`unreviewed`, `accepted`, `rejected`, `disputed`) | `approvals.decision` is `approved`/`rejected` | Partial: two of four |
| `decisionRef` | No explicit field; approval `id` is the decision | Reified |
| `basis` | `approvals.evidence {path, digest}` | Partial |
| Conflict diagnostic | No conflict concept; records simply coexist | Not expressible as a diagnostic |
| Finding record | No findings document; `producerReport` claims are check outcomes | Not expressible directly |

Key distinction to preserve: `claims-provenance` binds evidence to an **entity**.
That is not evidence on a **relation/edge**. Reification can recover "a record
exists and has a source", but not relation-scoped status, scope or validity.

## 2. Recognition <-> UIA local acceptance

UIA `LocalAcceptanceRecord`: `acceptance_id`, `subject_version_id`,
`accepting_domain`, `context_scope`, `grounding_assessments`,
`decision (ACCEPTED|REJECTED)`, `policy_rule_ref`, `decided_by_principal`,
`decided_at`; lifecycle events are separate immutable records.
`ContinuityAssessment` carries `verified_claims`, `unverified_claims`,
`evidence_refs`, `assessed_by`, `assessed_at`; `AssuranceResult` is
`SATISFIED | UNSATISFIED | CONTESTED`.

| Spike A recognition | UIA | Verdict |
| --- | --- | --- |
| `status: accepted/rejected` | `decision: ACCEPTED/REJECTED` | Direct |
| `producer` | `accepting_domain` / `decided_by_principal` | Direct |
| `scope` | `context_scope` | Direct (both opaque strings) |
| `recognizes` (relation or evidence) | `subject_version_id`, `grounding_assessments` | Partial: UIA targets identity versions and assessments, not arbitrary relations |
| `decisionRef` | `acceptance_id`, `policy_rule_ref` | Direct |
| `basis` | `grounding_assessments`, `evidence_refs` | Partial |
| `recordedAt` | `decided_at`, `assessed_at` | Direct |
| `validity {from, to}` | Lifecycle event `effective_at` + temporal context | Partial: point events, not an interval |
| `status: disputed` | `AssuranceResult: CONTESTED` | Comparable, but at assurance level, not acceptance |
| `status: unreviewed` | No record (absence) | Representable as absence, not as a status |

Notable asymmetries: UIA has lifecycle (`ACTIVE`, `SUSPENDED`, `REINSTATED`,
`REVOKED`, `EXPIRED`) and an explicit `CONTESTED` assurance result that Spike A
lacks; Spike A has four-valued recognition and conflict diagnostics that UIA
expresses only inside assurance.

## 3. Shared invariants, where each system stands

| Invariant | Spike A | PAP | UIA |
| --- | --- | --- | --- |
| Evidence is not recognition | Enforced by record kinds | Claims vs approvals separated | Assessments vs acceptance separated |
| Recognition is domain-scoped | Yes (`scope`, `producer`) | Package scope only | Yes (`accepting_domain`, `context_scope`) |
| Conflicts stay unresolved | Computed findings, no winner | No concept | `CONTESTED`, plus caller `conflictPredicate` |
| No trust from traversal | No traversal at all | No | No (assurance is explicit) |

## 4. Proposed stop/continue decision

Per the agreed stop condition, Spike B closes without a contract change only if
the mapping is fully expressible in existing PAP primitives. It is not: the
relation-scoped evidence, scope/validity and recognition target/status have no
lossless PAP representation, and reification loses exactly the fields that make
evidence attributable.

Proposed decision: **CONTINUE, but only to a minimal-delta proposal for PAP
v0.2**, with no implementation until the federation ratifies it. The smallest
delta that closes the mapping:

1. **Edge-scoped evidence binding** in `claims-relations` (or one additional
   claim document): `{ edgeOrRelationId, evidenceId, kind, producer,
   provenanceRef, scope?, validity? }`. This is the load-bearing change.
2. **Recognition target and status** in `claims-reviews`: allow `target`
   (relation or evidence id) and `disputed` alongside `approved`/`rejected`.
3. **Optional `scope` and `validity`** on the evidence binding, with half-open
   interval semantics.

Alternative to reject explicitly: a profile that reifies everything. It would
keep PAP unchanged but lose scope, validity and recognition status, which is
worse than an explicit small extension.

Not in scope: a second ontology engine. UIA's `CONTESTED` and lifecycle model
should be reused as prior art when the delta is specified.
