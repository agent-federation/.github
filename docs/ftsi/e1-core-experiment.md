# E1-core Experiment Task Definition

**Status:** Experiment definition for review. **Not an implementation authorization.** No code, adapter, dependency, or normative-contract change is authorized by this document.

**Tracking:** `agent-federation/.github#39` (FTSI-R2). `Refs #39`. This document does not close #39.

**Inputs:**

- **#39/#40** — `docs/ftsi/relationship-establishment-model.md`: the S-min surface, E1 in the evaluation plan, and the R-A/R-B/R-C analysis.
- **#42** — `docs/ftsi/external-landscape-review.md`: the H1/H2/H3/H4 hypotheses.
- **#43** — `docs/ftsi/relationship-decision-review-input.md` (merged as `ecca117`): D2 chooses S-profile with only the required profiles; D3 puts E1-core first.

**Companion issue text:** Appendix A (draft, not posted).

---

## 0. Invariants

| ID | Invariant |
|---|---|
| **INV-1** | `E1-core PASS ≠ D1 ratification.` A positive result is about the S-min surface. It is not evidence that a Relationship abstraction is necessary, that R-B1 is sufficient, or that R-B2 is a mutual Relationship. |
| **INV-2** | No implementation is authorized by this document. The experiment may be run only after a separate implementation authorization. |
| **INV-3** | Criteria, vectors, thresholds, and the comparison format are registered before implementation. Changes after results are a new experiment version, with the reason recorded. |
| **INV-4** | The fixture corpus must not encode hidden assumptions of either implementation. Independence is declared and audited, not assumed from "different language". |
| **INV-5** | A negative vector asserts both the expected refusal **and** the absence of harmful side effects: no target invocation, no resource-state write, no grant, and no evidence asserting that the requested action occurred. A record documenting the refusal is expected output, not a side effect. |
| **INV-6** | A discrepancy is classified, not auto-blamed. `spec-ambiguity` is a first-class result. |
| **INV-7** | This experiment does not depend on PAP v0.2 and does not import AFP, APS, or FoA semantics. |

---

## 1. Question and hypothesis

**Question:** Can two independently written implementations agree on the observable behaviour of the S-min interoperability surface, without pair-specific glue beyond a pre-registered budget?

**Hypothesis (to test):** S-min is implementable independently and unambiguously enough that **each** implementation matches the frozen corpus oracle **and** the two implementations agree with each other, with no hidden shared assumptions and no side effects on negative vectors.

**What a positive result would establish:** the S-min surface, as specified at the registered revisions, is interoperable for the tested vectors between two independent implementations.

**What it would not establish:**

- that a Relationship abstraction is necessary;
- that R-B1 is sufficient for mutual relationships;
- that the S-min surface is complete for discovery, lifecycle, or authorization;
- that any implementation is secure, trustworthy, or conformant beyond the tested vectors;
- that D1 is ratified.

---

## 2. Scope

### 2.1 In scope: S-min only

S-min is **four grouped responsibilities covering five core I-items**, plus two invariants:

| Group | I-items | What is tested |
|---|---|---|
| Descriptor publication/retrieval | I-01 | A bounded, versioned descriptor can be published, fetched, parsed, and validated; unknown required fields/features are refusable. |
| Compatibility and refusal | I-04 | Deterministic intersection over versions/features/profiles; refusal with a reason; no silent downgrade. |
| Claim/evidence/recognition grammar | I-05, I-06 | Producer/kind/scope/validity/provenance preserved; null producer stays null; recognition and refusal are records; kinds do not substitute. |
| Request binding for execution | I-08 | A decision is bound to the exact request, target, action, resource, versions, expiry, and nonce; reuse for another request is refused. |
| Invariants | I-02, I-11 | The implementation does not require one particular introduction mechanism; preflight output is never accepted as target authorization. These are structural checks, not wire features. |

### 2.2 Out of scope

- I-03 (identity family profile), I-07 (relationship context), I-09 (receipt profile), I-10 (status/lifecycle profile).
- E1-RB, E3, E2, E4.
- H1, H2, H3, H4.
- Real discovery, real networks, real credentials, real funds, or real target agents.
- Any adoption of APS, AFP, or FoA.
- PAP v0.2.
- Any change to UIA, PAP, the Gateway, or Contract Builder.

---

## 3. Independent implementations

### 3.1 Requirements

Two implementations, `IMPL-A` and `IMPL-B`:

- written by different authors (different people or agent instances with no shared implementation work);
- in different languages and runtimes;
- no shared code except language standard libraries and the registered fixture corpus;
- neither is a port, translation, or line-by-line copy of the other;
- each can run the full corpus from a clean checkout without network access.

### 3.2 Independence declaration (required, before results)

Each implementation records:

- authors and organizations;
- language/runtime and versions;
- dependencies (must be empty or declared);
- declared extension namespaces with their complete allowed-code lists (frozen; §4.3);
- shared data, generators, or tools used to build the corpus;
- prior exposure to the other implementation's code or results;
- any shared upstream specification text (unavoidable) and any shared interpretation notes (must be none beyond the frozen corpus).

A shared fixture *generator* is allowed only if it is registered and its output is reviewed by both sides; a shared fixture *interpreter* is not allowed.

Extension declarations are part of the frozen record, not a free-form note:

- each namespace and its complete allowed-code list are fixed before implementation;
- core and extension namespaces are disjoint: an extension namespace must not contain or shadow a core code;
- classification is deterministic (§5.4);
- adding a namespace or code after implementation starts is a new experiment version with a recorded reason, and it cannot be used to reclassify a diagnostic already observed.

### 3.3 Why "different language" is not enough

Two implementations can be independent in syntax and dependent in assumptions. The corpus design in §4 and the declaration in §3.2 are what make the independence claim checkable.

---

## 4. Fixture corpus and hidden assumptions

### 4.1 Corpus properties

- Every vector has: id, family, input bytes, spec reference, a short rationale, and the four oracle fields below. The manifest schema is versioned and frozen with the corpus.
  - `expected_outcome` — one value of the §5.2 `outcome` vocabulary.
  - `expected_refusal_class` — an explicit value when §5.2 requires one (`refused` or `unsupported`), and explicitly absent otherwise.
  - `expected_core_diagnostics` — the expected **core** diagnostic set, normalized exactly as in §5.3 (closed-table codes, sorted, duplicates removed). Extension-namespace diagnostics are never part of it.
  - `expected_side_effects` — entries under the §5.2 side-effect vocabulary, for the measured attempt.
  - These four fields MUST equal the fields of the canonical projection defined in §5.4; a vector whose oracle cannot be expressed in that projection is malformed.
- Inputs are canonical JSON (or a declared byte form) with fixed bytes; no timestamps or random values.
- Expected values are authored from the specification, not from either implementation's output.
- The corpus has a manifest with SHA-256 per file and one aggregate digest.

### 4.2 Avoiding hidden assumptions

- The corpus curator is not an implementation author, or if unavoidable, the other author reviews and signs off on every vector before implementation.
- Any vector whose expectation is not derivable from the spec text alone is marked `ambiguous` and excluded from the pass/fail comparison until resolved; it is still reported.
- Each author records assumptions made while reading the spec. Assumptions that differ are a `spec-ambiguity` finding, even if both implementations pass.
- No expected value is copied from an implementation's actual output during the freeze.

### 4.3 Freeze

Before implementation starts, record:

- corpus aggregate SHA-256;
- spec revisions inspected;
- this task document's commit SHA;
- thresholds from §6;
- canonical result schema version from §5;
- the extension declaration manifest (namespaces, allowed codes, owning implementation) and its aggregate SHA-256.

---

## 5. Canonical result format and normalization

### 5.1 Per-vector result

Each implementation emits one JSON object per vector:

```json
{
  "vector_id": "I08-NEG-003",
  "outcome": "refused",
  "refusal_class": "binding_mismatch",
  "diagnostics": [
    { "code": "E_BINDING_TARGET_MISMATCH", "severity": "error", "pointer": "/request/target" }
  ],
  "side_effects": [],
  "canonical_digest": "sha256:<64 hex>"
}
```

### 5.2 Closed vocabularies

| Field | Allowed values |
|---|---|
| `outcome` | `accepted`, `refused`, `invalid`, `unsupported`, `error` |
| `refusal_class` | `incompatible`, `unknown_required_feature`, `policy_refused`, `identity_unresolved`, `malformed`, `stale`, `binding_mismatch`, `replayed`, `unsupported`, `other` |
| `severity` | `error`, `warning`, `info` |
| `side_effects[].kind` | `target_invocation`, `resource_state_write`, `grant_issued`, `action_evidence_emitted` |

`refusal_class` is present only when `outcome` is `refused` or `unsupported`; otherwise it is absent. `other` requires a free-text note in the non-canonical report, never in the canonical object. A side-effect entry is `{kind, target, count}`: `target` is a stable logical identifier from the vector (never a path or a credential), and `count` is a positive integer. `resource_state_write` means a mutation of the resource, authorization, or delegation state that could change what a future request may do; audit-log and replay-cache appends are not counted. `action_evidence_emitted` means evidence asserting that the requested action succeeded or that a grant was created; a refusal record is not counted.

### 5.3 Normalization rules

- Diagnostic `code` values come from a closed table registered with the corpus. Message text, prose, and localization are excluded from comparison. Only core diagnostics appear in the canonical object; extension-namespace diagnostics are excluded from it, from the normalized set, and from the digest (§5.4).
- `pointer` is an RFC 6901 pointer into the input document, or the empty string.
- Diagnostics are sorted by `(code, severity, pointer)`; duplicates are removed.
- `side_effects` are sorted by `(kind, target)` and aggregated by count.
- The canonical object contains no timestamps, durations, paths, hostnames, implementation names, stack traces, or environment data.
- **Measured attempt only.** A vector may define a setup phase (for example, one accepted request) and a measured phase (for example, the replay). Canonical `side_effects` counts only the measured phase. Setup effects are logged separately in the non-canonical run log and are not part of the pass/fail comparison. The manifest states the expected setup and the measured attempt, so "no second invocation" is never confused with "the first invocation did not happen".
- `canonical_digest = sha256(JCS(canonical object without canonical_digest))`.

### 5.4 Comparison rules

Two comparisons are made, in this order, for every vector:

1. **Oracle conformance (per implementation).** IMPL-A's canonical core projection is compared with the frozen manifest's expected `outcome`, `refusal_class`, core diagnostic set, and `side_effects`; the same is done for IMPL-B. A mismatch is a failure of that implementation against the oracle.
2. **Cross-implementation agreement.** Only after both oracle comparisons, IMPL-A's and IMPL-B's canonical core projections are compared with each other.

PASS requires both levels. Two implementations that agree with each other but both miss a required diagnostic fail oracle conformance: agreement is not correctness.

- **Required fields for both comparisons:** `outcome`, `refusal_class` (when present), the normalized core diagnostic set, and `side_effects`.
- **Not a mismatch:** differences in human-readable message text, ordering after normalization, extension-namespace diagnostics (excluded from the canonical result), or non-canonical logs.
- **Diagnostic classification (deterministic and frozen):** a code is `core` iff it appears in the registered core table; `extension` iff it matches exactly one declared extension namespace prefix *and* appears in that namespace's frozen allowed-code list; otherwise `unknown`. No code is reclassified after results; a new declaration is a new experiment version (§3.2). Extension namespaces are disjoint from the core namespace.
- **Unknown code:** an unregistered diagnostic code is never a PASS.
  - If the specification does not determine the expected behaviour, the case is `spec-ambiguity`; the code is recorded as an unregistered diagnostic and does not satisfy any required diagnostic.
  - If the specification does determine it, the unknown code is a closed-vocabulary violation, classified as `implementation-bug` (or `unsupported` if the implementation declares the feature outside its subset).
- **Extension code:** an `extension` code is excluded from the canonical result, the normalized diagnostic set, and `canonical_digest`. It is preserved in the non-canonical run log with its namespace, and in the frozen extension declaration. Extension differences are informational, never blocking, and an extension code never satisfies a required core diagnostic.
- **Core projection:** computed before extensions are considered. An implementation that emits only an extension code where a core diagnostic is required has a missing core diagnostic: that is a FAIL, not an ambiguity.
- **Missing vs negative evidence:** an implementation that omits a required diagnostic and one that emits a different code are both mismatches, but they are classified separately.

---

## 6. Pre-registration and pair-specific glue

### 6.1 Registered thresholds

| ID | Metric | Threshold | Counting rule |
|---|---|---|---|
| **PSG-F** | Pair-specific wire fields | **0** | Any field, member, or protocol element that exists only to accommodate the other implementation's quirk. |
| **PSG-C** | Pair-specific semantic conditions | **≤ 10** | Each branch, field rename, special-case default, or workaround keyed to the other implementation. |
| **PSG-L** | Pair-specific glue lines | **≤ 120** | Non-blank, non-comment lines in adapter/configuration code that exist only because of the other implementation; excludes tests, fixtures, generated code, and generic parser/serializer code. |
| **SHARED** | Shared runtime dependencies | **0** | Except language standard libraries and the frozen corpus. |

Counts are made by two reviewers independently. A disagreement is resolved before results are unblinded. These numbers are a pre-registered hypothesis, not a measurement; changing them after results is a new experiment version.

### 6.2 What counts as glue

Counts include compatibility shims for the peer's encoding quirks, renamed fields, default-value fixups, retry workarounds for the peer, and conditional behaviour that would not exist if both sides followed the frozen profile. Counts exclude generic JSON parsing, canonicalization required by the spec, test harnesses, and the vector runner.

---

## 7. Test vector families

The corpus manifest enumerates the exact vectors at freeze. The families below are mandatory. Each negative vector asserts `side_effects: []` for the measured attempt, under the vocabulary of §5.2.

Status-route presence or freshness is an I-10 profile concern and is not tested here, even if a descriptor profile later names a status route.

| Family | Positive | Negative (must refuse, no side effects) |
|---|---|---|
| I-01 descriptor | Minimal valid descriptor; optional unknown non-required field ignored. | Unknown required field/feature; malformed signature; oversized; duplicate id; missing identity-profile reference; digest mismatch. |
| I-04 compatibility | Matching versions/features/profile. | No intersection; unknown required feature; downgrade attempt; semantic-profile mismatch; malformed refusal. |
| I-05 evidence grammar | Claim, observation, assessment, recognition as distinct records; null producer preserved; scope/validity present; conflicting records preserved side by side. | Kind substitution; filled-in null producer; missing scope; evidence without producer; a conflict silently resolved into one record. |
| I-06 recognition exchange | Acceptance record with producer/scope/decision; refusal record. | Recognition presented as authorization; counterpart record synthesized; scope mismatch; contested record treated as accepted. |
| I-08 request binding | Exact request accepted once. | Changed payload, target, action, resource, versions, principal, expiry, or nonce; replayed request; reused decision for a second request. |
| Structural | Single locator works (no mandatory introduction mechanism); preflight output is not a target grant. | Implementation requires a specific catalog/route; preflight field is accepted as authorization; authorization is issued by the requester. |

The I-08 negatives are the most important: they must show no target invocation and no resource-state write, not merely a different error message. For a replay vector the setup is one accepted request; the measured attempt is the replay. The assertion is **no additional** target invocation or resource-state write, not zero total effects in the harness. A refusal record and replay-cache bookkeeping are allowed and are not counted as side effects.

---

## 8. Success, falsification, and inconclusive

### 8.1 PASS

All of:

- every implementation matches the corpus oracle for every vector, and the two implementations agree with each other (§5.4);
- every negative vector has `side_effects: []`;
- PSG-F = 0, PSG-C ≤ 10, PSG-L ≤ 120, SHARED = 0;
- both independence declarations are complete and no undisclosed shared assumption is found;
- extension-namespace differences, if any, are reported as informational and do not change the core comparison;
- no vector marked `ambiguous` is silently counted as pass.

### 8.2 FAIL

Any of:

- a required-field mismatch (outcome, refusal class, normalized diagnostics, side effects);
- any implementation disagreeing with the corpus oracle, **even when the two implementations agree with each other**;
- any side effect on a negative vector;
- a PSG threshold exceeded;
- an independence violation (shared implementation code, hidden fixture assumption, copied output);
- a vector whose expectation was changed after results without a new version;
- a post-hoc extension declaration or reclassification (a namespace or code added after results without a new version).

### 8.3 INCONCLUSIVE

- A `spec-ambiguity` finding changes the interpretation of one or more vectors.
- The corpus is found to encode an implementation assumption.
- An implementation cannot run in the registered environment.
- The adjudicator cannot resolve a disagreement about expected behaviour from the spec text.

An INCONCLUSIVE result is useful: it reports that S-min is not yet precise enough. It does not count as an implementation failure by itself.

### 8.4 Explicit non-conclusion

No PASS, FAIL, or INCONCLUSIVE result ratifies D1. The result is evidence about S-min only (INV-1).

---

## 9. Discrepancy classification and process

| Class | Meaning | Resolution |
|---|---|---|
| `spec-ambiguity` | The spec does not determine the expected behaviour. | Record both readings; propose a spec clarification; a new corpus version is required before the experiment is re-run. |
| `implementation-bug` | The spec determines it and one implementation is wrong. | The author fixes it; the other author reproduces; re-run the affected vectors. |
| `fixture-bug` | The vector's expected value is wrong or under-specified. | The curator fixes it with a new manifest digest; affected results are void. |
| `unsupported` | A feature is legitimately outside one implementation's claimed subset. | It is recorded as unsupported, not as a pass or a failure of the experiment unless the subset was required. |
| `independence-violation` | Shared code, generator, or assumption. | Stop; re-establish independence or declare the experiment invalid. |

If both implementations agree with each other but disagree with the oracle, the case is **not** a pass, and mutual agreement does not determine its class. The adjudicator decides from the specification text:

- oracle confirmed by the spec and both implementations independently wrong in the same way → `implementation-bug` (one record per implementation);
- oracle wrong → `fixture-bug`;
- spec does not determine the expected behaviour → `spec-ambiguity`.

The oracle is not overridden by mutual agreement, and agreement is not evidence for any of the three classes.

Process: report → reproduce by the other side → classify → resolve → re-run. No implementation author adjudicates a discrepancy about its own output alone. The adjudicator is named before results.

---

## 10. Deliverables and roles

**Deliverables:**

1. Pre-registration record (criteria, corpus digest, thresholds, SHAs).
2. Vector corpus + manifest.
3. Two implementations (after separate authorization; they may live in their own repositories).
4. Canonical result files per implementation.
5. Discrepancy report.
6. E1-core verdict with the evidence for PASS/FAIL/INCONCLUSIVE.

**Roles:** experiment owner; two implementation authors; corpus curator; independent reviewer; adjudicator. One person may not hold both an implementation and the adjudicator role for the same discrepancy. If roles come from the same organization, that is declared.

---

## 11. Authorization boundary

This task definition:

- does **not** authorize implementation, code, adapters, schemas, or dependencies;
- does **not** change UIA, PAP/pap-verifier, the Gateway, or Contract Builder;
- does **not** ratify D1, R-B1, R-B2, or R-C;
- does **not** assume PAP v0.2;
- does **not** open E1-RB, E3, H1, or H2;
- does **not** make any external project a dependency;
- does **not** close #39 or #41.

A later implementation PR must cite a separate authorization. This document cannot be cited as one.

---

## Appendix A. Issue text (draft, NOT posted)

**Title:** E1-core: independent implementations of the S-min interoperability surface

**Body:**

> Test whether two independent implementations **each match the frozen corpus oracle** and **agree with each other** on the S-min surface (I-01 descriptor/retrieval, I-04 compatibility/refusal, I-05/I-06 evidence/recognition grammar, I-08 request binding for execution), without pair-specific glue beyond a pre-registered budget.
>
> Task definition: `docs/ftsi/e1-core-experiment.md`.
>
> **Invariant:** `E1-core PASS ≠ D1 ratification`. A positive result does not show that a Relationship abstraction is necessary or that R-B1 is sufficient.
>
> **Deliverables:** pre-registration record, frozen vector corpus with manifest, two independent implementations (after separate authorization), canonical result files, discrepancy report, and a PASS/FAIL/INCONCLUSIVE verdict.
>
> **Pre-registered thresholds:** pair-specific wire fields 0; pair-specific semantic conditions ≤ 10; pair-specific glue lines ≤ 120; shared runtime dependencies 0. Extension declarations are frozen with the corpus and are excluded from the canonical comparison.
>
> **Out of scope:** E1-RB, E3, E2, E4, H1-H4, real networks, real credentials, PAP v0.2, and any change to UIA/PAP/Gateway/Contract Builder.
>
> **Authorization:** this issue defines an experiment. It does not authorize implementation. No adapter or dependency is created.
>
> Refs #39.

---

*This appendix is a draft. The issue has not been created.*
