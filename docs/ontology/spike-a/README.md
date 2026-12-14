# Spike A: typed relations and evidence semantics

A read-only PoC on top of the Spike 0 inventory. It makes the federation's
knowledge structure more explicit without making the system more confident: a
relation can be observed, declared and recognized, and those records never
substitute for each other.

## Model

| Concept | Meaning |
| --- | --- |
| Relation | One semantic edge: `type`, `subject`, `object`, semantic `qualifiers`. |
| Evidence record | `observation`, `declaration` or `recognition` associated with a relation. |
| Finding | A computed or recorded descriptive result. It is not a ruling. |

Each evidence record carries its own `id`, `producer`, `provenance`,
`recordedAt`, `scope` and `validity`. Records of different kinds are not
normalized into one another.

## Resolved design decisions

1. **Relation identity** is `(type, subject, object)` plus semantic
   qualifiers only. Extraction method, evidence set, scope and validity are
   excluded. This is what lets D6 keep two differently scoped records on one
   relation. The id is `rel:<subject>:<type>:<object>[@<k=v>,...]` with every
   component percent-encoded, so delimiter-bearing values cannot collide. It is
   deliberately not hashed: the readable form is shared with Spike 0 and keeps
   findings traceable. Symmetric types are ordered lexicographically both in
   the id and in the stored relation.
2. **Type vocabulary** is open (`^[a-z][a-z0-9-]*$`) with a registry in
   `relation-types.json`. Unknown types are reported as
   `unregistered-relation-type`, not rejected.
3. **Recognition** is a record with `producer`, `recognizes` (a relation or
   evidence id), `subject` (what the recognition is about, kept apart from
   `recognizes`), `status`, `decisionRef`, `basis`, `scope` and `validity`.
   Attribution is explicit: `producer` may be `null` when the origin is
   genuinely unknown, and no importer may fill it in. A decided recognition
   (`accepted`/`rejected`/`disputed`) must have both a producer and a
   `decisionRef`. Multiple domains may recognize the same relation
   differently; nothing is collapsed into a global verdict.
4. **Time** distinguishes `recordedAt` (when the record was created or
   detected) from `validity {from,to}` (when its content claims to apply).
   Unknown bounds are `null`; no date is invented and no indefinite validity is
   inferred.
5. **Scope** is structured: `{kind: repository|contract|domain|path, id}`.
6. **Conflicts** are not stored as resolutions. Conflicting declarations remain
   side by side and a `conflicting-declarations` finding lists them without a
   winner. Two records are compared only when their scopes are compatible
   (equal or unspecified) and their validity intervals may overlap; provably
   disjoint records are not called conflicting. `conflicting-recognitions`
   compares acceptances only with rejections or disputes from *different*
   producers under the same rule; `unreviewed` is neither. Validity intervals
   are half-open `[from, to)`: touching boundaries do not overlap. Unknown
   bounds are treated as unspecified, never as proof of non-overlap.

## Fixtures are unsealed drafts

Fixture files contain no ids. `sealGraph()` derives relation ids from
`(type, subject, object, qualifiers)` and evidence ids from
`sha256(JCS(body))[:12]`. Identity is therefore tested independently of
evidence order and of hand-written hashes.

## Demonstrations

| Demo | Fixture | Asserts |
| --- | --- | --- |
| D1 | `d1-multiple-evidence` | one relation with several observations and declarations; id stable under reordering and removal |
| D2 | `d2-observation-only` | no declaration is synthesized |
| D3 | `d3-declaration-only` | declaration preserved without an observation |
| D4 | `d4-conflicting-declarations` | both declarations kept, conflict reported, no winner |
| D5 | `d5-independent-recognition` | recognition added, never substituted or promoted to trust |
| D6 | `d6-scope-and-validity` | two records, different scope/validity, one relation |
| D7 | `d7-symmetric-order` | reversing endpoints and evidence order leaves the sealed graph byte-identical |

## Spike 0 integration

`--from-spike0` reads `docs/ontology/inventory.json`, converts every relation
and evidence record into the typed model, remaps finding references to the new
content-addressed ids, and validates the result. Spike 0 responsibilities are
not extended: the import is a consumer of its output.

| Spike 0 | Spike A |
| --- | --- |
| `relation.from/to/qualifiers` | `subject/object/qualifiers` (id recomputed by the registry) |
| `observations[].method/ref` | `observation.method`, `producer = ref.repo`, `provenance = ref` |
| `declarations[].form/ref` | `declaration.form`, `producer = ref.repo`, `provenance = ref` |
| `recognitions[].domain` | `recognition.producer = {kind: domain}`; an absent domain stays `null` (no invented attribution) |
| `recognitions[].subject` | `recognition.subject` (not `recognizes`) |
| `recognitions[].validity` | `recognition.validity` |
| `recognitions[].decisionRef/basis` | same fields |
| `findings` | same fields; `subject` and `evidenceRefs` remapped to the new ids |
| `nodes` | not carried: Spike A treats entities as opaque ids |

No evidence field is dropped or conflated; the import test checks relation and
evidence counts per kind, and compares recognition producer ids against the
source domains.

Evidence ids are relation-scoped: the owning relation is part of the identity
tuple, so identical records under different relations never collide.

## Non-goals

No ontology reasoning, automatic inference, trust scoring, authorization,
conflict adjudication, signature verification, consensus or repository
mutation. Findings describe; they do not rule.

## Commands

```bash
bun run relations:check    # seal + validate all fixtures
bun run relations:report   # the same, with computed findings
bun run relations:spike0   # import and validate the Spike 0 inventory
bun run test:relations     # automated tests for D1-D6 and the import
```
