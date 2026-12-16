# FTSI-R2 Decision Review Input

**Status:** Decision input for review. **Not a ratification, not a profile, not an implementation authorization.** It records options, evidence, recommendations, rejected/deferred alternatives, unresolved questions, and consequences.

**Tracking:** `agent-federation/.github#39` (FTSI-R2). `Refs #39`. This document does not close #39.

**Inputs:**

- **#39/#40** — `docs/ftsi/relationship-establishment-model.md` (merged as #40): the relationship lifecycle, R-A/R-B/R-C analysis, transition matrix, and evaluation plan.
- **#42** — `docs/ftsi/external-landscape-review.md` (merged as #42): the independent audit of APS, FoA and AFP, the invariant crosswalk, and the H1–H4 interoperability hypotheses.
- **#41** remains the research task that produced #42; it is not decided here.

**How to read this:** each decision states its options, the evidence, a recommendation, what is rejected or deferred, what is unresolved, and what the choice changes for the next decision. The four decisions are ordered, not independent.

---

## 0. Dependency order

```
D1 model (R-A | R-B1 | R-B2 | R-C)
        │
        ▼
D2 interoperability surface required by that model
        │
        ▼
D3 experiments that test the riskiest assumption of D1+D2
        │
        ▼
D4 status of #39 (consequence, not an independent choice)
```

| Decision | Gates | Is gated by |
|---|---|---|
| **D1** Relationship model | D2, D3, D4 | Nothing (it is the first choice) |
| **D2** Minimum interoperability surface | D3 | D1 |
| **D3** Experiment order | D4 | D1, D2 |
| **D4** Status of #39 | Nothing | D1, D2, D3 |

A change to D1 reopens D2–D4. D4 cannot be decided to "close #39" while D1–D3 are unresolved; that would make the status a substitute for the model.

IDs `D1`–`D4` are local to this input. They are not the `D-01`–`D-15` entries of the #39 decision register.

---

## 1. D1 — Relationship model

### 1.1 Question

What is the federation's model for a durable, scoped state between participants, beyond a one-sided association?

### 1.2 Options

| ID | Option | What it means | What it would require |
|---|---|---|---|
| **R-A** | Association only | Each side keeps its own scoped record (recognition, evidence, status). No shared context. "Relationship" is shorthand for a history of interactions. | Nothing new beyond existing UIA/PAP/Gateway primitives and local policy. |
| **R-B1** | Bilateral context profile | Each side keeps local state; a content-addressed context document holds terms; each side accepts the digest independently. There is no shared authoritative object. | A context document convention, per-side acceptance references, and a status exchange (local or profile). |
| **R-B2** | Mutual Relationship reading of R-B1 | The additional claim that R-B1 *constitutes* a mutual relationship, not merely a bilateral profile. | Evidence that a shared context digest plus two acceptances is sufficient for the scenarios, and that no further object is needed. |
| **R-C** | First-class portable bilateral relationship record | One normative record (or ledger entry) with both signatures, lifecycle, and third-party verifiability. | Shared record identity, lifecycle and conflict semantics, ownership rules, and partition handling. |

R-B1 and R-B2 are deliberately split. R-B1 is a technical shape; R-B2 is a semantic claim about that shape. The review must not adopt R-B2 as a premise while investigating it. #39 names the candidate `R-B`; `R-B1`/`R-B2` are this document's refinement of that single candidate.

### 1.2.1 What each option is *not*

| Option | Not |
|---|---|
| R-A | Not a relationship model; it cannot represent a counterpart's acceptance. |
| R-B1 | Not automatically a mutual Relationship; not a shared object or authority. |
| R-B2 | Not a ratified claim; it is the question "does R-B1 earn the name relationship?" |
| R-C | Not a trust score or a global registry; it is a portable record. It still would not authorize action. |

### 1.3 Evidence

| Source | Evidence | What it supports |
|---|---|---|
| #39/#40 §2.1, §3.1, §6.3-6.5 | Association (unilateral) is defined separately from relationship (two acceptances of a context digest); R-A cannot represent a mutual context; R-B is the smallest candidate; R-C risks becoming an authority/ledger. | R-A baseline; R-B as research; R-C deferred. |
| #39/#40 §6.2 | UIA/PAP/Spike A cover the unilateral half well (identity, acceptance, evidence, validity, lifecycle) and are weak on mutuality and shared identity. | A new ontology engine is not needed; a convention may be. |
| #42 §5.3-5.4 (AFP) | AFP has bilateral agreements, bilateral sessions, a provisional agreement via an introduction profile, and per-interaction open federation. | Bilateral context is technically realizable. It does not prove our R-B is sufficient or that AFP's model is portable. |
| #42 §8.1 (H1) | AFP agreement → R-B context is a *paper experiment*, limited to integrity/expiry/KEL staleness until OQ-02 resolves. | H1 can inform R-B, but is not evidence that R-B is needed. |
| #42 §8.2 (H2) | APS receipt → PAP evidence is a separate PAP-boundary experiment. | Not a D1 input except as an example of profile-level interoperability. |

### 1.4 Recommendation

**Adopt R-A as the baseline for unilateral association. Research R-B1 as a profile. Do not ratify R-B2's "mutual Relationship" reading yet. Defer R-C.**

Reasons:

- R-A is the only option with no new semantics, and it is sufficient for one-way service use and short-lived interactions.
- R-B1 is the smallest shape that can represent two-sided acceptance without introducing a shared authority. Whether it deserves the name "Relationship" is exactly what an experiment should decide.
- R-C's extra object would need to solve identity, lifecycle, conflict, and partition problems that no current repository solves. The external review found no project that supplies a portable global relationship record; AFP's agreement is bilateral and private, not a federation-wide object.
- The preliminary position circulated for this review (R-A baseline, R-B researched but not ratified, R-C deferred) is consistent with the evidence; this document sharpens it by splitting R-B into R-B1 (shape) and R-B2 (the semantic claim that the shape is a mutual Relationship).

### 1.5 Rejected / deferred

| Variant | Disposition | Why |
|---|---|---|
| R-C now | **Deferred** | No concrete portability need; authority/ordering risks. Triggers remain Q-06. |
| R-B2 as a premise | **Rejected as a premise** | It would assume the conclusion of the review. It may be revisited as a finding. |
| R-A only, permanently | **Deferred, not rejected** | It remains correct if S4/S5/S7 turn out not to matter in practice. |
| A global Relationship object or registry | **Rejected** | Contradicts per-side authority and partition reality. |

### 1.6 Unresolved

- Is a shared context digest plus two acceptances enough to call it mutual (Q-01)?
- Does R-B need counterpart acceptance to be mandatory, or is a status exchange enough (Q-03)?
- What is the minimal relationship scope vocabulary (Q-02)?
- Do we need a receipt profile, or are local audit records enough (I-09)?

### 1.7 Consequences

- **If R-A:** D2 is the minimal execution surface (descriptor/retrieval, compatibility/refusal, evidence grammar, request binding), with no context or status profile. D3 tests execution binding and evidence.
- **If R-B1:** D2 adds a context reference, per-side acceptance, and an optional status profile. D3 must test two independent implementations of context exchange and stale-status handling.
- **If R-B2 is ratified later:** no new object is implied; the name is a semantic decision backed by R-B1 evidence.
- **If R-C:** D2 needs a shared record identity and lifecycle; D3 must test conflict and partition cases; the risk of becoming an authority must be answered explicitly.

---

## 2. D2 — Minimum interoperability surface

### 2.1 Question

Given D1, which responsibilities must be normatively interoperable, which are optional profiles that are normative only when claimed, and which stay local?

### 2.2 Options

| ID | Option | Content |
|---|---|---|
| **S-none** | Add nothing | Reuse UIA acceptance/lifecycle, PAP evidence, and Gateway local policy as they are. |
| **S-min** | Four grouped responsibilities covering five core I-items, plus two invariants | (1) Descriptor publication/retrieval (I-01); (2) compatibility and refusal (I-04); (3) claim/evidence/recognition grammar (I-05 + I-06); (4) request binding for execution (I-08). Invariants: no mandatory introduction mechanism/provider (I-02); the authorization boundary is local (I-11). |
| **S-profile** | S-min plus optional profiles | Identity family; relationship context; lifecycle/status; receipts. Each is optional for adoption but normative inside the profile when claimed. |
| **S-extended** | The external report's seven contracts as normative | Principal/key binding, descriptor, introduction/retrieval, compatibility, evidence, interaction authorization, lifecycle/outcomes. |

### 2.3 Evidence

| Source | Evidence | What it supports |
|---|---|---|
| #39/#40 §7.1-7.3 | I-01/I-04/I-05/I-06/I-08 are core; I-03/I-07/I-09/I-10 are optional profiles with normative internal semantics; I-02 and I-11 are invariants; authorization is not a shared contract. | S-profile, not S-extended. |
| #39/#40 §3.2, §3.6 | Request binding and target enforcement are execution-scoped, not establishment requirements. | I-08 stays core **for execution**, not for context existence. |
| #42 §7.3 | "Seven contracts" is a checklist of responsibilities, not seven normative contracts. | S-extended is rejected as a packaging. |
| #42 §6, §7.1 | APS is authority-centric, AFP is bilateral-private, FoA has no identity/trust model. | No external project supplies a ready-made universal surface. |

### 2.4 Recommendation

**Choose S-profile, but include only the profiles that D1 requires.**

- For **R-A**: S-min. No context, no status profile; identity and receipts only if a concrete use case needs them.
- For **R-B1**: S-min plus the relationship-context profile, with per-side acceptance. Add the status profile only if durable status across restarts/partitions is claimed. Keep identity as a profile and receipts optional.
- For **R-C**: S-profile plus a shared-record profile; this is where the cost explodes and should be justified by D1 evidence.

In every case: no shared authorization contract, no mandatory registry or introduction mechanism, and no universal descriptor/ontology.

### 2.5 Rejected / deferred

| Variant | Disposition | Why |
|---|---|---|
| S-extended (seven contracts as normative) | **Rejected** | Mixes contracts, profiles, and a local boundary decision (#42 §7.3). |
| Shared authorization contract | **Rejected** | Authorization is local by invariant; only the boundary is shared. |
| Mandatory registry/catalog/transport | **Rejected** | Violates plural infrastructure. |
| Universal descriptor/ontology | **Rejected** | Semantic validity is not established by shared labels. |
| Status profile | **Deferred** to D1's R-B choice | Optional for adoption, normative if claimed. |
| Receipt profile | **Deferred** | Only needed if outcomes are exchanged across implementations. |

### 2.6 Unresolved

- Is status publication required for R-B, or can it stay a local record until a counterpart needs it (I-10)?
- Which identity profile, if any, is in scope (I-03)?
- Is a receipt profile needed, or is PAP the evidence channel (I-09)?

### 2.7 Consequences

D2 fixes what D3 must implement twice. If D2 is S-min, E1-core is small (five I-items). If D2 includes the context and status profiles, E1-RB must additionally exercise acceptance, staleness, and conflicting status. If D2 is S-none, there is nothing to implement and D4 would most likely be T-R-A (a consequence, not a pre-judgement).

---

## 3. D3 — Experiment order

### 3.1 Question

Which experiment should run first, given D1 and D2?

### 3.2 H1/H2 and the E-series are different things

| Item | Source | Question | What it tests | Relationship |
|---|---|---|---|---|
| **E1-core** | #39/#40 §10.2 | Can two independent implementations agree on S-min (I-01, I-04, I-05, I-06, I-08)? | The core surface's minimality and clarity | Broader than H1/H2. |
| **E1-RB** | #39/#40 §10.2 + §7.1 | Can E1-core be extended with the relationship-context profile (I-07, and I-10 only if status is claimed)? | R-B1's extra surface | Only when D1 = R-B1. H1 is one test case inside it, not a substitute. |
| **E2** | #39/#40 §10.2 | Discovery recall/precision under adversarial entries | Introduction routes | No H mapping. H4 (FoA adapter) was rejected; it is not a discovery benchmark. |
| **E3** | #39/#40 §10.2 | Partition, churn, rotation, revocation schedule | Lifecycle under stale state | H1 covers a slice (KEL/status staleness), not agreement-level revocation (OQ-02). |
| **E4** | #39/#40 §10.2 | Adversarial interaction suite | Security of the model | No H mapping. |
| **H1** | #42 §8.1 | AFP agreement → R-B context: verify full signatures, then project terms | One test case for the I-07 context profile | Not a replacement for E1-core, E1-RB, or E3. It supplies neither two independent implementations nor full lifecycle coverage. |
| **H2** | #42 §8.2 | APS receipt → PAP-carried evidence without semantic promotion | PAP boundary behavior | Not an #39 relationship experiment. Track it as a PAP-side experiment if pursued. |

The mapping is by *tested surface*, not by name. E1 is split so that the always-on core and the R-B extension are not conflated. H1 is a test case for the I-07 profile, not an E-series substitute; H2 does not validate #39.

H3 (KERI identity → UIA profile) is blocked and H4 (FoA VCV adapter) is rejected in #42; neither is an E-series experiment in this input.

### 3.3 Options

| ID | Option | Order |
|---|---|---|
| **X-E1** | Surface first | E1-core, then E1-RB if D1=R-B1, then E3 if R-B, then E2/E4. H1 joins E1-RB/E3 as one test case. H2 stays separate. |
| **X-E3** | Risk first | E3 (partition/rotation/revocation), then E1-core/E1-RB. |
| **X-H** | External interop first | H1/H2 before E1-core. |
| **X-E2** | Discovery first | E2 before a model is chosen. |
| **X-none** | No experiments until D1 is ratified | Status quo. |

### 3.4 Recommendation

**X-E1 for a chosen model.** Run E1-core first because the core surface's minimality is the riskiest shared assumption of R-B and R-C. If D1 is R-B1, run E1-RB next (I-07; add I-10 only if status is claimed). Follow with E3 if D1 is R-B (stale status and rotation are the scenarios that distinguish R-A from R-B). H1 runs inside E1-RB/E3 as one test case once D1 and D2 make it a genuine R-B case; it is not a stand-alone substitute. Track H2 separately as a PAP experiment; it does not count as evidence for #39. Run E2 only after a model is chosen; run E4 when there is an implementation to attack.

If resources are too small for E1-core, run the single H1-style slice (verify-then-project, full signatures, expiry, no agreement-level revocation) as a *precursor*, and label it as a precursor, not as E1-core or E1-RB.

### 3.5 Rejected / deferred

| Variant | Disposition | Why |
|---|---|---|
| H1/H2 as validation of #39 | **Rejected** | They are narrower and test different surfaces. |
| E2 before D1 | **Deferred** | Discovery quality does not decide whether a relationship model exists. |
| E4 before an implementation | **Deferred** | Nothing to attack yet. |
| All experiments in parallel | **Rejected** | Resources and interpretability; each result should inform the next. |

### 3.6 Unresolved

- Who provides the second independent implementation for E1-core?
- Which fixtures and SHAs are the E1-core corpus?
- Is the time budget for E3 available?

### 3.7 Consequences

E1-core/E1-RB results feed D4: a passing E1-RB supports keeping #39 open toward a profile; a failing E1-core or E1-RB means D2 must change or D1 must fall back to R-A.

---

## 4. D4 — Status of #39

### 4.1 Question

After D1–D3, what is #39?

### 4.2 Options

| ID | Option | Meaning |
|---|---|---|
| **T-research** | Keep #39 open as a research issue | Pending E1-core/E1-RB/E3 evidence. |
| **T-profile** | Convert to a profile proposal | Only if D1=R-B1 and E1-RB supports the surface. |
| **T-R-A** | Close with R-A as the answer | Only if the scenarios show no mutual need. |
| **T-defer** | Keep open without experiments | Only if resources are unavailable; state that explicitly. |

### 4.3 Recommendation

**T-research.** Keep #39 open until E1-core (and E1-RB/E3 if R-B) is reported. Do not convert to a profile proposal before evidence; do not close with R-A before testing S4/S5/S7.

D4 is a consequence of D1–D3. It is not a separate architectural vote, and this document cannot close #39.

### 4.4 Rejected / deferred

| Variant | Disposition | Why |
|---|---|---|
| T-profile now | **Deferred** | Depends on R-B1 and a passing E1-RB. |
| T-R-A now | **Deferred** | S4/S5/S7 have not been tested. |
| T-done (close as completed) | **Rejected** | No model has been validated; closing would substitute status for evidence. |

### 4.5 Unresolved

- Are the resources for E1-core/E1-RB/E3 available?
- Who reviews the E1 result before D4 is revisited?

### 4.6 Consequences

- T-research keeps the question open at no normative cost.
- T-profile would start a real profile design and should be a separate decision with its own review.
- T-R-A would record that the federation answers mutual needs with unilateral association and per-request policy; that is a legitimate outcome if the scenarios support it.
- T-defer must state its reason and a revisit trigger; otherwise it is a silent closure.

---

## 5. Decision sheet

| ID | Recommendation | Confidence | Reopens when |
|---|---|---|---|
| D1 | R-A baseline; research R-B1; do not ratify R-B2; defer R-C | Medium-high | E1-core/E1-RB/E3 evidence |
| D2 | S-profile, only the profiles D1 requires; no shared authorization contract | Medium-high | D1 changes |
| D3 | E1-core first; E1-RB if R-B; E3 for R-B; H1 as one R-B test case; H2 separate PAP experiment | Medium | E1 result |
| D4 | Keep #39 open as research until E1-core/E1-RB/E3 | High | Evidence or resource decision |

---

## 6. What these decisions do NOT authorize

This section is deliberately explicit. A research decision is not an implementation authorization.

- **No implementation.** No adapter, consumer, verifier, gateway change, or code of any kind.
- **No dependency.** APS, AFP, and FoA remain external subjects; nothing depends on them.
- **No PAP v0.2.** The PAP v0.2 delta is an unratified proposal; no decision here assumes it. PAP v0.1 remains the operative format.
- **No change to normative contracts.** UIA, PAP/pap-verifier, the Gateway, and Contract Builder are unchanged.
- **No adoption, merge, or rename.** No project is merged into Agent Federation, and no naming decision is made beyond the #42 recommendation to clarify descriptions.
- **No ratification of FTSI-R2.** #39 is not decided by this document.
- **No trust score, global registry, or mandatory intermediary.**
- **No closing of #39 or #41.** Status changes are separate maintainer decisions.

A later PR that implements something must cite a separate authorization. This document cannot be cited as one.

---

## 7. Open questions carried forward

| ID | Question | Blocks |
|---|---|---|
| Q-01 | Is R-B1 sufficient for durable mutual relationships? | D1, D4 |
| Q-02 | What is the minimal relationship-scope vocabulary? | D2 |
| Q-03 | Is counterpart acceptance mandatory? | D2 |
| Q-04 | How to bind preflight to a request transport-neutrally? | D2, D3 |
| Q-05 | How fresh must status be per operation class? | D2 |
| Q-06 | What triggers R-C? | D1 |
| Q-07 | How to resolve conflicting status without a global winner? | D1, D3 |
| Q-09 | How to measure independence of introduction routes? | D3, E2 |
| Q-14 | Is PAP v0.2 ratified? | D2, H2 |
| OQ-02 | AFP agreement-level withdrawal/revocation | H1 |
| OQ-07 | KERI/CESR migration | H3 |
| OQ-12 | PAP v0.2 ratification | H2 |

---

## 8. Evidence register

| Ref | Document | Revision | Used for |
|---|---|---|---|
| #39/#40 | `docs/ftsi/relationship-establishment-model.md` | `d4e185a` | Relationship definitions, R-A/R-B/R-C, lifecycle, evaluation plan |
| #42 | `docs/ftsi/external-landscape-review.md` | `4402985` | Independent audits, crosswalk, H1-H4, naming |
| #41 | External landscape research task | Open | Origin of #42; not decided here |

Both reports are research inputs. Their statements are evidence at the level recorded there (FACT / PROJECT CLAIM / INFERENCE / UNKNOWN), not ratification.
