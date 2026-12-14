# Spike A closeout: capability, limits and the PAP question

Status: Spike A merged (`agent-federation/.github` PR #20, reviewed at `697e0a1`,
merged as `b7ed32d`). This document records what the model now supports, what it
still cannot express, and whether PAP v0.1 already has the primitives for the
next layer. It does not start Spike B.

## 1. What the model now supports

- One semantic relation with any number of independent evidence records:
  observations (`measured` / `inferred`), declarations (`machine` / `prose`) and
  recognitions (scoped decisions).
- Relation identity is semantic (`type`, endpoints, qualifiers), injectively
  encoded, symmetric-canonical and independent of the extraction method or the
  evidence set.
- Evidence identity is content-addressed and relation-scoped, so identical
  records under different relations cannot collide.
- Every record carries `producer`, `provenance`, `recordedAt`, `scope` and
  `validity`; missing values stay explicitly `null`.
- Scope and validity are record properties, not identity: two records may
  disagree about the same relation without creating two relations.
- Validity is half-open `[from, to)`; unknown bounds are not treated as proof of
  non-overlap.
- Conflicting declarations and recognitions are represented side by side and
  reported as computed findings with no winner.
- Recognition is a record, never a replacement for declarations or
  observations, and never a trust verdict.
- The Spike 0 inventory imports without losing relations, evidence or field
  distinctions; finding references are remapped to the new evidence ids.

## 2. Conformance with the Spike A RFC acceptance criteria

| # | Criterion | Status |
| --- | --- | --- |
| 1 | Versioned schema for entities, relations, evidence, findings | Met with one deviation: entities are opaque ids, not a first-class record (see L1) |
| 2 | Relation references multiple independent evidence records | Met |
| 3 | Observation, declaration and recognition stay distinct | Met |
| 4 | Conflicting records coexist without resolution | Met |
| 5 | Identity stable when evidence is added, removed or reordered | Met |
| 6 | Scope and validity representable without guessing | Met |
| 7 | Provenance to source artifact and pinned revision | Met for git sources; external URI provenance is absent (L5) |
| 8 | All six demonstrations have automated tests | Met (D1-D6, plus D7 for symmetry) |
| 9 | Canonical output deterministic | Met |
| 10 | No trust, authorization, validity or adjudication decision | Met |
| 11 | Spike 0 behaviour and invariants intact | Met |

## 3. Remaining limitations

Ordered by impact on the federation.

- **L1 - object version is not modeled.** A relation endpoint is a repository id.
  `uia` consumes the contract-builder *engine* at commit `d44f...`, while the
  contract-builder repository pin is `feafdfd...`. The engine commit survives only
  inside a provenance locator (`/commit`), not as a structured endpoint version.
- **L2 - qualifiers are unused.** `phase` (build vs runtime) is not represented,
  even though it changes what a dependency means.
- **L3 - `asserts` is opaque.** Conflicting declarations are detected by exact
  string inequality; two differently worded statements of the same value are
  reported as conflicting.
- **L4 - entity identity is external.** Spike A does not define or validate
  entities; they are strings owned by Spike 0 nodes and compat-spec keys.
- **L5 - provenance is git-only.** `{repo, sha, path, locator}` cannot describe an
  externally hosted recognition, an issue, or a signed statement.
- **L6 - source-derived time is not imported.** `recordedAt` is populated in
  fixtures only; the canonical Spike 0 inventory carries no time by design.
- **L7 - recognition is a record, not a process.** There is no signature, key,
  review workflow or decision timestamp beyond optional fields.
- **L8 - no traversal or aggregation.** The model is validated data, not a query
  engine; transitive closure and cross-relation views do not exist.
- **L9 - schema is structural.** Kind-specific requirements (method, form,
  decision refs) are enforced by runtime validation, with JSON Schema handling
  only the conditional recognition rules.
- **L10 - evidence is relation-scoped.** A fact that witnesses two relations is
  stored twice. This is a deliberate identity decision, not an accident.

## 4. Does PAP v0.1 have the primitives?

Grounded in the PAP schemas at the pinned contract-builder checkout
(`pap/schemas/*.schema.json`), not in memory.

| Spike A need | PAP v0.1 | Verdict |
| --- | --- | --- |
| Entities and typed binary relations | `claims-relations`: `entities {id, kind}`, `relations {name, from, to, inverse}`, `edges {relation, from, to}` | Direct for structure |
| Evidence attached to a relation | Nothing: `edges` carry no evidence; `claims-provenance` bindings attach to `entityId`, not to an edge | Reification only, lossy |
| Observation vs declaration | No such distinction; `claims-producer-report` has check claims (`checkId`, `claimedOutcome`, `checker`, `checkedAt`) at package level | Not expressible |
| Producer attribution for a record | Checker identity exists for check claims; provenance has `sourceId` | Partial |
| Scope and validity on relations | Absent; only `trust-policy.issuedAt/expiresAt` and approval `decidedAt` | Not expressible |
| Recognition with target and status | `claims-reviews`: approvals scoped to `packageId`/`artifacts`/`packageIdentity`, decision `approved`/`rejected`, reviewer identity, `decidedAt` | Partial: package-scoped only, no `disputed`/`unreviewed`, no per-relation target |
| Conflicting records | No conflict concept; two edges or two approvals simply coexist | Representable as data, not as a diagnostic |
| Byte-accurate source evidence | `claims-provenance` has byte-range locator plus quote digest | Stronger than Spike A for entities |

Reification (evidence as entities plus `supports`/`declares`/`recognizes` edges)
can recover *some* of the missing structure: that a record exists, its kind, and
its source through provenance bindings. It cannot recover relation-scoped
scope/validity, a recognition target other than the package, or a status such as
`disputed`, because PAP entities have only `id` and `kind`, and approvals have a
fixed package scope.

**Verdict for the Spike B stop condition:** PAP v0.1 primitives are **not
sufficient for a lossless mapping**. The delta is narrow and lives in
`claims-relations` (edge-scoped evidence, scope/validity) and `claims-reviews`
(recognition target and status). That is a candidate for a minimal PAP minor
extension or a documented profile, not for a second ontology engine.

## 5. Recommended next step

Spike B should be a mapping study, not an implementation:

1. Take the Spike A evidence model and the PAP claim documents as they are.
2. Produce a field-by-field mapping table with one verdict per row: direct,
   reified, or not expressible.
3. Decide the stop condition explicitly: if a naming/reification profile closes
   the gap, no contract change; if not, propose the smallest PAP delta (one
   edge-evidence binding plus optional scope/validity fields, and a recognition
   target/status extension).
4. Do not implement a parallel engine while doing so.
