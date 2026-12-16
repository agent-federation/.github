# FTSI External Landscape Review: APS, FoA and AFP.dev

**Status:** Research report, draft for review. **Not an adoption decision, not an architecture ratification, and not input that closes FTSI-R2.** No project here is merged, adopted, made a dependency, or renamed around.

**Tracking:** `agent-federation/.github#41` (this task), parent `agent-federation/.github#39` (FTSI-R2). `Refs #41`, `Refs #39`.

**Deliverable:** `docs/ftsi/external-landscape-review.md` in `agent-federation/.github`.

**Contents:** [1. Executive summary](#1-executive-summary) · [2. Method and evidence basis](#2-method-and-evidence-basis) ·
[3. APS](#3-aps--agent-passport-system) · [4. FoA](#4-foa--federation-of-agents) ·
[5. AFP](#5-afp--agent-federation-protocol) · [6. Comparative matrix](#6-comparative-matrix) ·
[7. Crosswalk](#7-crosswalk-against-agent-federation-invariants-and-components) ·
[8. Interoperability](#8-interoperability-opportunities) · [9. Naming](#9-naming-and-discoverability) ·
[10. Source register](#10-source-register) · [11. Unknowns](#11-unknowns-and-follow-up-questions) ·
[12. Decision register](#12-decision-register)

---

## 1. Executive summary

Three projects were audited independently. They are **not** three instances of one architecture, and the comparison below does not merge them.

| Subject | What it actually is | Material relevance to FTSI-R2 |
|---|---|---|
| **APS** — Agent Passport System | An authority-and-evidence protocol for AI agents: cryptographic identity, monotone delegation, approval/admission/execution separation, receipts, and an authority lifecycle. It is an Individual Internet-Draft (`draft-pidlisnyi-aps-06`, Informational, 11 Dec 2026) with a large multi-language reference implementation. | **High for the authority/evidence half.** Its seven distinctions (identity ≠ authority, crypto validity ≠ signer authority, authority ≠ approval, approval ≠ admission, admission ≠ execution, observed outcome ≠ external effect, evidence of a claim ≠ its truth) are directly usable as a crosswalk. It does **not** define discovery, introduction, or a bilateral relationship object. |
| **FoA** — Federation of Agents | A research orchestration framework (CERN) for semantic capability routing: Versioned Capability Vectors, sharded HNSW, MQTT, dynamic task decomposition, clustering. Evaluated on HealthBench Hard. | **Low for federation semantics.** It addresses *who can do what, at what cost* inside one orchestrator, not *who is this peer and what may it do to me*. It has no cryptographic identity, no recognition, no authority model, no revocation. Its semantic-routing ideas are relevant only as candidate generation. |
| **AFP** — Agent Federation Protocol | A privacy-preserving bilateral federation specification between tenants: KERI-based identity continuity, operator blindness, mixnet metadata privacy, bilateral sessions, agreements, an optional introduction tier, and ZK-attested open federation. The `afp.dev` domain is currently expired; the specification and site source are in `pyramidal-io/AFP` at `cc6fbe9`. | **High, and closest in shape.** It defines tenant-to-tenant relationships, a stranger-introduction path, provisional agreements, session lifecycle, and it explicitly leaves discovery/rendezvous open because a queryable directory would leak the coordination graph. It is also the strongest naming collision. |

**What is materially relevant to FTSI-R2:**

1. **APS supplies the authority lifecycle vocabulary** that our relationship model currently underspecifies: activation conditions, suspension vs revocation vs expiry vs key rotation (APS L8–L10), reauthorization, succession, status-source freshness, and authority epochs/fencing. It also supplies a strong receipt proof boundary.
2. **AFP supplies a concrete bilateral relationship and introduction model** built around a different objective (metadata privacy rather than evidence portability). Its agreement/session split and its willingness-to-federate directory are directly comparable to our R-B context and introduction route.
3. **Both APS and AFP confirm the hard gap we found:** discovery/rendezvous is where every model either delegates to out-of-band contact or risks creating the graph it wants to hide. Neither offers a free solution.
4. **FoA is not a source for federation semantics.** Only its "semantic matching is candidate generation" posture is relevant, and it does not itself separate ranking from trust.

**What is not relevant:**

- FoA's VCV/HNSW/clustering machinery as a federation contract.
- APS's commerce, payment, and reputation modules for FTSI-R2.
- AFP's ZKA/ZKC/KDC cryptographic stack as something we could adopt without a major dependency decision.
- Any suggestion that the three projects should be merged, or that their shared vocabulary implies shared semantics.

**Interoperability:** three narrow hypotheses are assessed in §8. Two are plausible as *profile-level adapters with explicit losses* (AFP agreement → our R-B context; APS receipt → PAP evidence). One (AFP KERI identity → UIA identity profile) is blocked today by AFP's non-CESR encoding and by UIA's domain-sovereign binding model; it needs a concrete subject-binding profile before it is more than a research question. FoA offers no safe interoperability surface. No adapter is implemented.

**Naming:** `Agent Federation Protocol` (AFP, Pyramidal Inc.) and our organization `agent-federation` share two generic words. There is no evidence of trademark conflict, priority, or confusion in either repository. The proportionate action is clarification of descriptions and a naming note, not a rename (§9).

---

## 2. Method and evidence basis

### 2.1 Evidence classes

Every material statement carries one of:

| Label | Meaning |
|---|---|
| **FACT** | Read directly from a primary source at the recorded revision (source, schema, specification text, conformance vector). |
| **PROJECT CLAIM** | The project says it about itself (README, paper claim, status page). Not independently verified. |
| **INFERENCE** | This review's analysis from facts and claims. Falsifiable. |
| **UNKNOWN** | Not established by available material. Never silently promoted to a default. |
| **EXTERNAL** | A statement from another secondary study, used only as context. Not used as a primary source here. |

### 2.2 Inspected revisions

| Source | Revision / version | Date | Notes |
|---|---|---|---|
| APS repository `agent-passport-system/agent-passport-system` | `9d654e11f3baf1a61fe6fe66203b0dc766af5ec9` | 2026-12-15 | Release line 9.0.6. Tracked tree inspected. |
| APS draft `draft-pidlisnyi-aps-06` | Individual Internet-Draft, `-06` | 2026-12-11 (expires 2027-06-14) | From the IETF archive. SHA-256 `c0d415bb…68f22`. The repository also contains an older `-02` XML (`papers/draft-pidlisnyi-aps-02.xml`, dated 2026-07-04); it is superseded and was not used as the main APS source. |
| FoA paper | `arXiv:2509.20175v1 [cs.AI]` | 2025-09-24 | CERN authors. PDF inspected and converted to text. |
| AFP repository `pyramidal-io/AFP` | `cc6fbe9d1697c516d259406347c295d31c0bc42c` (tag `rc/0.3.14-draft.1`) | 2026-11-24 | Apache-2.0 public snapshot; specification plus Python reference. |
| AFP web presence `afp.dev` | expired domain | observed 2026-12-16 | HTTPS handshake failed from this environment; HTTP returns a Porkbun "expired domain" page. Wayback has a 2026-10-08 snapshot of `/`, but none of `/spec/`. The repository is therefore the primary source. |
| Agent Federation control plane | `d4e185a09b91d192d03394d3493fabe33245eaf1aa43731c0ca3f8ff1b10fd76` | current `main` | Includes the merged FTSI relationship model (`docs/ftsi/relationship-establishment-model.md`). Pins unchanged from `compat-spec.json`. |

### 2.3 Primary-source rules applied

- Each subject is audited on its own terms; no shared template forces a concept where the project has none.
- Normative specification text is separated from implementation, examples, roadmap, marketing, and experimental work.
- Exact section references are given for long specifications; file and line references for repository files.
- A project's self-description is labelled PROJECT CLAIM even when it is in a normative-looking document.
- The inspection is read-only: no project's tests were executed, no project was installed, and no dependency was added.

### 2.4 Scope limits

- APS's implementation status is largely author-produced; the draft itself says this (`draft-pidlisnyi-aps-06` Appendix A). No independent reproduction was performed here.
- FoA has no discoverable public code repository in the paper; implementation maturity is therefore UNKNOWN, not "poor".
- AFP's cryptographic dependencies (ZKA, ZKC, ZKM, KERI, KDC) are separate specifications. This review reads AFP's use of them, not their cryptographic soundness.
- `afp.dev` was inaccessible over HTTPS and its `/spec/` path is absent from the Wayback index; the GitHub snapshot is used instead, and that provenance difference is recorded.

---

## 3. APS — Agent Passport System

**Subject:** `agent-passport-system/agent-passport-system` @ `9d654e1` (2026-12-15), plus
`draft-pidlisnyi-aps-06` (Individual Internet-Draft, Informational, 2026-12-11).
**Independence:** this audit stands alone; its conclusions do not depend on FoA or AFP.

### 3.1 Purpose and scope

**FACT.** APS "lets a person or company give an AI agent limited authority to act on its
behalf, and produces verifiable proof of what the agent does with it" (`APS repo @9d654e1
README.md:5`). It answers four questions about an agent action: who is the agent, who
authorized it, what is it allowed to do, and what evidence exists afterwards
(`README.md:19-24`). Authority may pass from agent to agent but only narrow
(`README.md:26`).

**FACT.** The protocol's named actors are principal, agent, gateway (the enforcement point),
verifier, issuer, and attacker (`THREAT_MODEL.md:24-48`). The gateway is "both judge and
executor" on the actions it mediates (`README.md:26`, `THREAT_MODEL.md:24-48`).

**FACT (deployment assumptions).** Everything rests on the **mediation assumption**: privileged
effects are routed through the enforcement boundary. The draft states this explicitly, and
warns that where a target accepts a credential that never passes the boundary, the records
describe only the governed path (`draft-pidlisnyi-aps-06 §2.5`, `:19.1`). The verifier needs
live state for revocation, cumulative spend, and whether an approval was consumed; a signed
record cannot contain it (`§19.1`).

**FACT (non-goals).** The draft's known limits are: no external truth, the mediation
assumption, live state is not in a signed record, unsupported profile semantics, and no proof
of absence (`draft-pidlisnyi-aps-06 §19.1`). The legacy v1.1 extension also excludes legal
liability, payment processing, and smart contracts (`APS repo @9d654e1 docs/SPEC-v1.1.md` §4.4).

**FACT (standards status).** `draft-pidlisnyi-aps-06` is an **Active Internet-Draft**
(individual), intended status Informational, stream none (`datatracker.ietf.org/doc/draft-pidlisnyi-aps/`,
observed 2026-12-16). It is **not an RFC and not an IETF standard**. The repository README
still names `draft-pidlisnyi-aps-03` (`APS repo @9d654e1 README.md:269`), which is stale
relative to the `-06` published draft. The `-02` XML in the repository
(`papers/draft-pidlisnyi-aps-02.xml`, dated 2026-07-04) is older still and was not used as the
main source.

### 3.2 Participant and identity model

**FACT.** An Agent Passport is a self-signed record. Checking its signature establishes that
the holder controlled the key at signing time, not that the agent holds authority
(`draft-pidlisnyi-aps-06 §2.2`). Authority comes from a delegation chain and a principal
binding scoped to named audiences and authority profiles (`§3.3`).

**FACT (implementation behavior).** The TypeScript reference implementation's README states
that APS supports its native `did:aps` identifiers and also accepts external identity material
(`did:key`, `did:web`, SPIFFE SVIDs, OAuth tokens) (`APS repo @9d654e1 README.md:61`). This is a
statement about the shipped implementation and its adapters. The draft sections inspected do
not establish these as normative protocol-level identity methods; that normative status is
UNKNOWN and is not claimed here.

**FACT (continuity and rotation).** A retired signing key is eligible only for artifacts whose
signing time falls in the key's validity interval; the resolver selects the key authorized at
`issued_at`, not the current key (`draft-pidlisnyi-aps-06 §3.4`). The artifact timestamp is an
issuer claim, and without a trusted timestamp/transparency source the result is
`KEY_AMBIGUOUS`, not "key not found" or "bad signature" (`§3.4`, `§3.5`).

**FACT (what identity does not establish).** Identity continuity does not imply authority
continuity (`§8.2.2`, L2). A passport that resolves and a signature that checks leave the
authority question untouched (`§2.2`).

### 3.3 Relationship and lifecycle model

| Stage | APS status | Evidence |
|---|---|---|
| Introduction / bootstrap | **Not specified / delegated.** No introduction protocol; identifiers are resolved through their DID method, and a principal binding supplies the root. | `draft-pidlisnyi-aps-06 §3.1-§3.3`; `APS repo @9d654e1` has no discovery module |
| Discovery | **Not specified.** Related work mentions the IETF DAWN working group, but APS defines no agent discovery. | `draft-pidlisnyi-aps-06 §14` |
| Descriptor acquisition | **Partial.** Passport, principal binding, and delegation records are the descriptors; capability-token and MCP profiles add narrower surfaces. No general federation descriptor. | `§3`, `§4`, `§6`; `docs/CAPABILITY-TOKEN-SPEC-DRAFT.md` |
| Identity binding / recognition | **Specified locally.** DID/key resolution plus a verifier's own trust anchors; A2A/MCP bindings. No peer-to-peer recognition record. | `§3.4-§3.5`, `docs/verification-boundary.md` |
| Capability / interface negotiation | **Partial.** Profile and binding mechanism, conformance classes; no general capability negotiation. | `§6`, `§13.1` |
| Local authorization | **Specified.** Delegation chain, single-use approval, admission, enforcement boundary. | `§4`, `§5`, `§8` |
| Interaction / enforcement | **Specified (class-dependent).** Two-phase execution; the boundary consumes the approval and rechecks. | `§2.2`, `§5.3`, `§8` |
| Outcome / receipt / evidence | **Specified.** Intent, policy-decision, and action-result receipts; separate axes for integrity, signer authority, artifact resolution, policy semantics, external truth. | `§7`; `docs/governance/proof-boundary.md` |
| Renewal / change | **Partial.** Key rotation, reauthorization, succession, handover. | `§8.2.3`, `§8.3.7`, `§10` |
| Suspension / revocation / withdrawal / expiry | **Specified as distinct lifecycle states**, with explicit rules L8 (suspension ≠ revocation), L9 (key rotation ≠ delegation revocation), L10 (expiry ≠ revocation), L11 (no silent resurrection). Status sources have freshness and coverage rules. | `§8.2.7-§8.2.11`, `§8.3.5-§8.3.6` |

**INFERENCE.** APS is an authority-and-evidence protocol, not a peer relationship protocol.
It has no object representing "A and B have a relationship with terms X"; its closest
concept is a principal-anchored delegation tree plus a verifier's local trust configuration.
The stages it covers best are exactly the ones after a relationship and a grant exist.

### 3.4 Authority and policy

**FACT.** The model is principal-rooted and monotone: a delegation can only narrow across
scope, spend, depth, time, reputation, values floor, and reversibility
(`draft-pidlisnyi-aps-06 §4.1`). Authority is not approval: an approval is one decision about
one action, bound to its `action_ref`, single-use and time-bounded (`§2.2`). Approval is not
admission: the enforcement boundary consumes the approval, rechecks the chain, and reserves
spend in one step (`§2.2`, `§5.3`). Admission is not execution (`§2.2`).

**FACT.** The agent cannot self-permit: the policy decision is signed by a separate evaluator
key, and the enforcement boundary is the point that admits. The verifier's trust anchors are
its own policy (`THREAT_MODEL.md:24-48`, `docs/verification-boundary.md`).

**FACT.** Request binding is strong: `action_ref` computation, decision references, single-use
approval, replay window, and admission accounting (`§5.1`, `§5.3`, `§7.3.2`, `§7.4`).

**INFERENCE.** Consent is modelled as a principal's approval of a specific action, not as a
bilateral agreement between two peers. There is no counterparty consent record. For FTSI-R2
this means APS is a rich source for *authority binding and enforcement* but not for
*mutuality*.

### 3.5 Evidence and verification

**FACT.** Receipts are signed declarations about mechanical facts. A receipt that verifies
asserts at most: which key/DID signed which claim, that the signed body is unchanged, the
observation basis (`capture_mode`), the delegation chain where applicable, and witness facts
(which witnesses signed, whether they conflict, whether they are independent of the claim's
key/DID graph) (`docs/governance/proof-boundary.md`, "What an APS receipt proves").

**FACT.** A receipt does **not** prove an off-protocol side effect, agent understanding,
business correctness, legal identity, absence of a bypass path, or that self-attested
evidence is observed evidence (`proof-boundary.md`, "What an APS receipt does not prove").
Assurance is **verifier-derived, never issuer-asserted** (`proof-boundary.md`, "Assurance is
verifier-derived").

**FACT.** A verifier must run both the crypto layer and the context layer: claim type,
`receipt_id` recomputation, signature; then current delegation state, budget, principal,
policy version, and replay window (`THREAT_MODEL.md:68-79`).

**INFERENCE.** This is the closest match in the three projects to our own
"provenance ≠ proof, PASS ≠ truth" commitments, and it goes further by making
`scope_of_claim` a machine-readable part of every receipt.

### 3.6 Transport and interoperability

**FACT.** APS is self-contained around Ed25519, RFC 8785 JCS canonicalization, JSON, and
DID-based identity. It specifies an MCP binding, A2A and OAuth adapters, and conformance
classes (`draft-pidlisnyi-aps-06 §11`, `§13.1`). It defines no transport for federation
discovery or peer rendezvous.

**FACT.** Implementations exist in TypeScript (reference), Python, Go, and Rust, with a
separate conformance suite (`APS repo @9d654e1 README.md:232-241`). The MCP server exposes
154 tools by default (`README.md`, "MCP Server").

**INFERENCE.** The versioning model is per-profile and per-interface, not a federation-wide
negotiation. Two APS implementations agree by claiming the same conformance classes and
profiles, which is a stronger form of version negotiation than a bare protocol string but
still local to the APS surface.

### 3.7 Security and failure model

**FACT (what APS prevents).** Forgery; silent scope escalation; self-permitting; authority
outliving its grant; replay *when the verifier tracks it*; claim laundering. **What it does
not prevent:** off-protocol outcomes, key compromise, a correctly scoped but unwise action,
bad policy, dishonest self-attested evidence, a compromised or lazy verifier
(`THREAT_MODEL.md:50-67`).

| Required threat | APS position |
|---|---|
| Key compromise | Blast radius limited to the key's scope and made auditable; compromise itself is not prevented (`THREAT_MODEL.md:59-67`). |
| Malicious / compromised peer | Scope-bounded and auditable; no claim of detecting dishonesty. |
| Replay | Rejected only with verifier-tracked `receipt_id` window (`THREAT_MODEL.md:50-58`). |
| Equivocation | Status-source conflicts and authority epochs; no global view. |
| Metadata leakage | Privacy Considerations exist in the draft; not audited here (UNKNOWN depth). |
| Partition | "Unknown revocation state is not active" (L7); freshness and bounded validity. |
| Stale revocation | Status sources with freshness/coverage; verifier must resolve. |
| Verifier compromise | Explicitly out of scope (`THREAT_MODEL.md:59-67`). |
| Denial of service | Resource limits in package parsing; not a federation-level answer. |

**INFERENCE.** APS's failure model is strong where a boundary exists and a verifier runs both
layers, and silent where no boundary exists (the mediation assumption). That is exactly the
limit it documents.

### 3.8 Implementation maturity

**FACT.** The repository at `9d654e1` is release line 9.0.6 (README badge and CHANGELOG; the
latest merge is `release/9.0.6`). It has 1,632 tracked files, four language implementations,
a separate conformance suite, CI, fuzzing harnesses, benchmarks, and an MCP server
(`APS repo @9d654e1 README.md`; `THREAT_MODEL.md:80-130`).

**FACT.** The draft's Appendix A reports implementation status as of 8 December 2026 and
states explicitly: the rows are author-produced evidence, it claims **no independent
reproduction** for any row, and **no deployment verification** (`draft-pidlisnyi-aps-06
Appendix A`).

**FACT.** Governance is founder-held on canonical surfaces: canonical protocol meaning,
project identity, standards representation, and status-conferral require explicit founder
approval (`APS repo @9d654e1 GOVERNANCE_SURFACES.md:1-45`).

**INFERENCE.** This is a serious, engineered project with an unusually honest draft. Its
maturity is undermined by two facts it states itself: the evidence is author-produced, and
the latest specification is an individual draft with no independent implementation
reproduction established. Adoption is not demonstrated in the material inspected.

### 3.9 Limitations and unresolved questions

- **No discovery or introduction.** APS starts from a known identifier or principal.
- **No bilateral relationship object.** Its authority is principal-rooted and one-directional.
- **Live state is required** for the strong guarantees; offline verifiers get "not established".
- **The mediation assumption is load-bearing** and not self-checking.
- **Profiles can disagree**: two implementations with different profiles may both conform and reach different results (`§19.1`).
- **No proof of absence.**
- **Author-produced implementation evidence; no independent reproduction claimed.**

**Strongest counterargument to APS's own design** (INFERENCE): a rich authority lifecycle can
create an impression of end-to-end governance while the only path it governs is the mediated
one. If the target accepts a credential outside the boundary, the model's completeness claim
is false in exactly the case that matters. APS says this; a deployment that reads only the
receipts may not. The second counterargument is complexity: the number of distinct findings
(identity, authority, approval, admission, execution, effect, truth) is correct, but the
specification's size makes it hard for any verifier to implement all classes, and partial
conformance is the normal case.

---

## 4. FoA — Federation of Agents

**Subject:** `Federation of Agents: A Semantics-Aware Communication Fabric for Large-Scale
Agentic AI`, `arXiv:2509.20175v1 [cs.AI]`, 2025-09-24, CERN.
**Independence:** this audit stands alone; its conclusions do not depend on APS or AFP.

### 4.1 Purpose and scope

**FACT.** FoA is a distributed orchestration framework for multi-agent systems, published as an
arXiv preprint (`arXiv:2509.20175v1`). Its problem is
static, topic-based coordination and the absence of searchable capability profiles; its answer
is Versioned Capability Vectors (VCVs), semantic routing over sharded HNSW indices,
cost-biased assignment, dynamic task decomposition into a consensus DAG, and clustering for
k-round refinement (`paper §1`, `§3`).

**FACT.** The paper uses "federation" for **runtime orchestration across heterogeneous agents
and transports**, explicitly distinguishing it from federated learning (`paper §3`). It does
not define a federation between independent principals.

**FACT (participants).** Orchestrator `Agent-0`, worker agents `Agent-1`, clusters of workers,
tools and data stores that advertise VCVs (`paper §3`, Figure 1).

**FACT (deployment assumptions).** MQTT publish/subscribe for messaging, an embedding model
for capability/spec vectors, a sharded HNSW index, and pre-aligned small language models
(≤ 20B parameters) for workers (`paper §3-§4`). The system is evaluated as a research
prototype, not a deployed standard.

**FACT (non-goals).** No cryptographic identity, no authorization protocol, no inter-tenant
federation, no revocation, no portable evidence. The paper's conclusion frames trust and
security as future work (`paper §6`).

### 4.2 Participant and identity model

**FACT.** An agent is described by a VCV:
`VCV_ai = (c_ai, s_ai, r_ai, p_ai, e_ai, v_ai)` — capability embedding, Bloom filter over
discrete skills, resource/QoS vector, policy-compliance flags, specification embedding, and a
version counter (`paper §3`, Eq. 1). Each capability update increments the version and
rebroadcasts the VCV (`paper §3`).

**INFERENCE.** This is a *descriptive, versioned profile*, not an identity. There is no key,
no principal binding, no signature, no continuity, no rotation, and no statement of what the
profile does not establish. A VCV is self-asserted by the agent (or the orchestrator) and is
accepted at face value by the index. The paper's own "who can do what" is answered by
embedding similarity plus declared fields, not by authenticated identity.

### 4.3 Relationship and lifecycle model

| Stage | FoA status | Evidence |
|---|---|---|
| Introduction / bootstrap | **Absent.** Agents advertise to the orchestrator's index; no route or peer introduction. | `paper §3` |
| Discovery | **Experimental.** Semantic routing over VCV embeddings and sharded HNSW; cost-biased selection. | `paper §3`, `§4` |
| Descriptor exchange | **Experimental.** VCV broadcast over MQTT retained topics and delta gossip. | `paper §3` |
| Identity binding / recognition | **Absent.** No identity binding and no acceptance record. | `paper §3` |
| Capability / interface negotiation | **Partial.** The score function intersects policy flags and compares embeddings/resources; there is no version/feature negotiation or refusal record. | `paper §3`, Eq. 2 |
| Local authorization | **Partial / self-asserted.** The policy indicator `I[p_s ⊆ p_a]` checks a subtask's required permissions against an agent's declared authorization set. Who authorizes the set, and how it is enforced, is not specified. | `paper §3`, Eq. 2 |
| Interaction / enforcement | **Centralized.** The orchestrator assigns and dispatches; workers execute on the DAG. The orchestrator, not the target, is the coordinator. | `paper §4` |
| Outcome / receipt / evidence | **Absent as evidence.** Reputations are updated from grading feedback; no signed receipt or verifier. | `paper §3-§4` |
| Renewal / change | **Version counter only.** No key or term renewal. | `paper §3` |
| Suspension / revocation / withdrawal / expiry | **Absent.** No status, revocation, or expiry model. | `paper §3-§6` |

### 4.4 Authority and policy

**FACT.** Assignment maximizes a score combining semantic similarity, a policy-subset
indicator, a resource-gap penalty, and specification similarity (`paper §3`, Eq. 2-3), subject
to capacity and team-size constraints.

**INFERENCE.** "Policy" here is a boolean gate inside a ranking function, not an authority
model. There is no delegation, attenuation, consent, request binding, or enforcement point at
the target. A compromised or lying agent can declare any policy flags or capabilities it
likes; the orchestrator has no independent evidence to check them. The paper's reputation
update is a score based on grader feedback, which is precisely the kind of aggregate trust
number our federation forbids (`AUD-GW-08`).

### 4.5 Evidence and verification

**FACT.** No receipts, attestations, signatures, or verifier are defined. Agents propagate
provenance metadata with messages (`paper §4`), and reputations are updated by the orchestrator
from grading feedback (`paper §3`). The evaluation evidence is benchmark scores on HealthBench
Hard (`paper §5`).

**INFERENCE.** There is nothing to verify cryptographically. The benchmark result is evidence
about task accuracy in one setting, not about identity, authorization, or security.

### 4.6 Transport and interoperability

**FACT.** MQTT topics (`foa/meta`, `foa/retain`, `foa/clusters/{cluster_id}/channel`,
`foa/result`), MQTT brokers, embedding models, and HNSW indices (`paper §3-§4`, Appendix B).
No wire-format specification, schema, version negotiation, or conformance suite is given.

**UNKNOWN.** No public code repository is referenced by the paper; implementation and
reproducibility beyond the described prototype are UNKNOWN.

### 4.7 Security and failure model

**FACT.** The paper's limitation section states: reputation and policy enforcement provide
security against **honest-but-curious adversaries**; sophisticated attacks such as
**coordinated Sybil networks** or **adversarial capability misrepresentation** remain open and
could be mitigated by sandbox execution (`paper §6`). Future work proposes ZK proofs and TEEs
for verifiable capability attestations (`paper §6`).

| Required threat | FoA position |
|---|---|
| Key compromise | **Not addressed** (no key or identity model). |
| Malicious / compromised peer | **Open** per the paper (adversarial capability misrepresentation). |
| Replay | **Not addressed** (no request identity or binding). |
| Equivocation | **Not addressed** (no signed records). |
| Metadata leakage | **Not addressed**; MQTT topics and cluster channels expose coordination structure to the broker. |
| Partition | **Not addressed** (no partition semantics in the DAG execution). |
| Stale revocation | **Not applicable / absent** (no revocation concept). |
| Verifier compromise | **Not applicable** (no independent verifier). |
| Denial of service | **Not addressed**; cluster communication is quadratic and capped at 3-5 agents (`paper §6`). |

### 4.8 Implementation maturity

**FACT.** arXiv preprint, v1, one benchmark (HealthBench Hard), 1,000
multi-turn conversations and 48,562 rubric criteria, with a model-based grader validated
against physician judgments (`paper §5`). Reported overall score 0.13, described as a 13×
relative improvement over the best single-agent baseline (Medgemma) and 6.5× over the
uncoordinated ensemble (`paper §5`).

**INFERENCE.** The absolute score (0.13 on a 0–1 clipped mean) matters as much as the ratio:
the 13× is against a weak single-agent baseline, not against a strong system. The evaluation
is one healthcare benchmark; the paper does not test federation, security, discovery quality,
or revocation. There is no conformance evidence and no implementation evidence in the paper.

**UNKNOWN.** Code availability, independent reproduction, maintenance signals.

### 4.9 Limitations and unresolved questions

**FACT (paper's own).** Semantic routing is bounded by embedding quality and has a cold-start
problem; clustering may be sub-optimal; VCVs may miss compositional capabilities; cluster
communication overhead is quadratic (practical size 3-5); Sybil and capability misrepresentation
are open (`paper §6`).

**Strongest counterargument** (INFERENCE): FoA is a well-motivated *single-orchestrator task
allocator with a semantic index*, and calling it a "federation" is a naming choice. It has no
participant sovereignty, identity, negotiation, consent, authority, or revocation. Its trust
layer is essentially the orchestrator's policy flags plus a reputation score. It cannot serve
as a federation relationship model; the only transferable idea is that semantic matching is
candidate generation and must be kept away from policy.

---

## 5. AFP — Agent Federation Protocol

**Subject:** `pyramidal-io/AFP` @ `cc6fbe9` (tag `rc/0.3.14-draft.1`, 2026-11-24),
specification `0.3.14-draft`.
**Independence:** this audit stands alone; its conclusions do not depend on APS or FoA.
**Provenance note:** `https://afp.dev/` is an expired domain as of 2026-12-16 (HTTP shows a
Porkbun parking page; HTTPS fails). The specification and the website source are in the
repository, which the archived site linked to. This audit uses the repository, not the
expired site.

### 5.1 Purpose and scope

**FACT.** AFP is "a protocol specification and standard-library reference snapshot for
privacy-preserving, verifiable agent federation" (`AFP repo @cc6fbe9 README.md:1-18`). Its
design goals are tenant federation, operator blindness, identity continuity, substrate
reuse, freedom by default, and minimality (`docs/afp_specification.md §1.1`).

**FACT (participants).** Exactly three principal kinds, all AIDs: **tenant** (a runtime that
federates as a principal, addressed by its tenant root AID), **entity** (a named domain
multi-agent system inside a tenant, addressed by a delegated AID anchored in the tenant's
KEL), and **operator** (whoever runs an AFP transport, with no protocol privilege over tenant
state) (`§2.1`). Attestation root authorities are explicitly *not* principals.

**FACT (deployment assumptions).** A NATS-based transport, a metadata-privacy mixnet layer,
KERI identity, and ZKA/ZKC/ZKM as separate substrates (`§2.2-§2.3`, `§8`). It is tenant↔tenant
federation; the operator is not on the coordination path.

**FACT (non-goals).** AFP excludes agent manifest schemas, capability discovery or a
marketplace feed, task delegation as a central wire protocol, external-agent observation,
individual-agent reputation, a trust-level escalation ladder, an HTTP bridge, and
operator-observed per-tenant telemetry (`§1.2`). The only permitted published record is the
opt-in willingness-to-federate directory, which carries consent to be approached, not work
descriptors (`§1.2`, `§14.1`).

### 5.2 Participant and identity model

**FACT.** Identity is KERI-semantic: self-certifying AIDs, key event logs (KELs),
pre-rotation, delegation, witness receipts (`§4`). A tenant root AID anchors delegated entity
AIDs via `dip` events. Rotation, recovery, and succession are KEL events (`§4.6`). AFP defines
its own KEL encoding, which is **not KERI/CESR wire-compatible** (`§4.4.2`, `§10`).

**FACT.** A tenant approves every entity rotation and can revoke an entity by an `ixn` event
carrying a revocation seal; a verifier rejects the entity once the tenant KEL carries it,
whatever the entity's own KEL says (`§4.2`).

**FACT (continuity).** Identity continuity across a deployment-topology or operator change is
one of the three relationships (`§1.3`). Rotation presentations, sequencing rules, and
verifier behaviour are specified (`§4.6.1-§4.6.3`).

**FACT (what identity does not establish).** The spec separates identity from authority and
from conformance: a tenant that falls short is still a principal, just non-conforming
(`§2.1`, `§1.5.1`). A KEL rotation alone is not sufficient while notes or credentials derived
from the old seed remain in use (`§1.5.1` item 1).

**FACT (limits).** Single Ed25519 controller key per event, no multisig or threshold policy;
tenant-root recovery after losing both current and pre-rotated keys has no protocol recovery
(`§10`).

### 5.3 Relationship and lifecycle model

| Stage | AFP status | Evidence |
|---|---|---|
| Introduction / bootstrap | **Specified as an optional profile.** The `afp.introduction` profile defines an opt-in willingness-to-federate directory, a credential/ZKC handshake, and a provisional agreement. First contact still needs the directory or out-of-band contact. | `§14.1-§14.4`; `docs/afp_introduction_profile.md` |
| Discovery | **Deliberately out of scope.** No discovery feed; a queryable directory would itself be the coordination graph. The willingness directory reveals openness, never pairing. | `§1.2`, `§5.8`, `§10`, `§14.1` |
| Descriptor exchange | **Specified.** Tenant/entity AIDs, KELs, instance attestation, interface/profile tuple; unknown or ambiguous tuples fail closed. | `§1.5`, `§2.1`, `§6.3.1` |
| Identity binding / recognition | **Specified.** KEL verification to tenant root under witness policy; per-interaction ZKC attestation or a bilateral agreement for trust. | `§5.2`, `§5.5`, `§5.8`, `§12.3` |
| Capability / interface negotiation | **Partial.** A pinned AFP interface/profile/substrate tuple and a policy block; the introduction profile negotiates an envelope. There is no general capability ontology. | `§1.5`, `§13`, `§14.3` |
| Local authorization | **Specified.** Bilateral agreement policy, per-interaction ZKC policy, tenant-internal dispatch. Each side decides for itself. | `§5.1`, `§5.5-§5.8`, `§12.1` |
| Interaction / enforcement | **Specified.** A bilateral session with mutually authenticated KERI identities, end-to-end encryption, context binding, and the tenant boundary as the enforcement point. | `§12.1-§12.3` |
| Outcome / receipt / evidence | **Specified.** Session atoms, ZKA/ZKC proofs, Disclosure Receipts, signed commitments. No portable positive reputation. | `§12.6-§12.7`, `§5.8` |
| Renewal / change | **Specified.** Rotation presentation and verifier rules; session expiry and re-proposal. | `§4.6`, `§12.2.3` |
| Suspension / revocation / withdrawal / expiry | **Partial.** Session abort/expiry; entity revocation via tenant KEL; credential/agreement expiry. A general bilateral-agreement withdrawal/revocation record is not clearly specified in the inspected material (UNKNOWN). | `§4.2`, `§10`, `§12.2.2`, `§12.2.3` |

**INFERENCE.** AFP is the only one of the three that models a *relationship* between
autonomous principals with terms, two signatures, lifecycle, and a stranger-introduction path.
It does so for a specific purpose (metadata-private bilateral work) and with a specific
cryptographic stack. Its relationship is bilateral and private, not a global federation state.

### 5.4 Authority and policy

**FACT.** There is no global authority. Two trust bases are defined: a bilateral federation
agreement signed by both tenant root AIDs (`§5.5`), or per-interaction ZKC attestation with no
agreement (open federation, optional) (`§5.8`). A provisional agreement negotiated by the
introduction profile is a third path (`§12.1`, `§14`). Acceptance is each party's own policy;
there is no global registry of who-may-transact-with-whom (`§5.8`).

**FACT.** Instance-attestation authorities are accepted by the verifier's policy; AFP names
no authority as mandatory and keeps no authority registry (`§6.3.1`). The spec states that no
authority certifies conformance, and that an accepted authority is not a conformance claim
(`§1.5.1`).

**FACT.** A rogue entity inside a tenant is out of scope: containment and capability scoping
are tenant-internal (`§5.7`). Internal routing is likewise tenant-internal (`§5.6`).

**INFERENCE.** This maps unusually well to our separation of local recognition vs authority:
AFP has explicit bilateral acceptance, per-request policy, and a target boundary. It does not
have a global recognition or reputation layer, deliberately.

### 5.5 Evidence and verification

**FACT.** Evidence is ZK-based: ZKA notes/coordination proofs, ZKC compliance presentations,
session atoms, bilateral commitments with optional anchors, and Disclosure Receipts for
verifier accountability (`§5.4`, `§12.6-§12.7`, `§5.8`).

**FACT.** The guarantees are capability statements: operator blindness is what the operator
*cannot* learn, not what it promises not to do (`§3.1-§3.2`). The specification is explicit
about residual limits: membership is visible; long-horizon statistical disclosure is
mitigated, not eliminated; a coalition holding a whole path can trace; inference and active
attacks are not bounded (`§3.1`, `§8.1`, `§8.10`).

**INFERENCE.** AFP's evidence is stronger than ours for confidentiality and metadata privacy,
and weaker for *portable* evidence: a session proof is about this bilateral interaction, not a
third-party-verifiable claim about an agent's authority. That is a design choice, not a defect.

### 5.6 Transport and interoperability

**FACT.** NATS-based transport with leaf nodes, a Sphinx-style mixnet for metadata privacy,
and a profile/interface/substrate tuple. AFP has its own KEL encoding, not CESR-compatible
(`§2.3`, `§8`, `§10`). ZKA `0.9.2-draft`, ZKC `0.4.1-draft`, ZKM `0.1.0-draft`, AFP-KDC
`1.0.3` are named dependencies (`§1.4`). There is no HTTP bridge (`§1.2`).

**FACT.** Profiles are registered lightly and must not re-specify the core (`§13.1-§13.2`).
Published profiles: `work` (reference), `prp`, `vxp` (reference), `afp.introduction`, `pay`,
`pay_venue` (experimental) (`§13.3`).

**INFERENCE.** Interoperability is between tenants implementing the same pinned tuple and
profiles. The specification is precise about version mismatch failing closed, but the broader
ecosystem is narrow: one transport family, one KEL encoding, one reference implementation.

### 5.7 Security and failure model

| Required threat | AFP position |
|---|---|
| Key compromise | KEL rotation/recovery/succession; tenant-root recovery after total key loss is open (`§4.6`, `§10`). Compromise of a current key is not prevented. |
| Malicious / compromised peer | Bilateral policy, ZK proofs, session binding; rogue *internal* agent explicitly out of scope (`§5.7`). |
| Replay | Session uniqueness, replay records for signed proposals, durable completion records, expiry (`§12.2.1`, `§12.7.1`). |
| Equivocation | KEL/witness model and high-water state; conflicting status is not silently resolved. Residual UNKNOWN across operators. |
| Metadata leakage | Central design target (OB-1/OB-2), with explicit residual limits (`§3`, `§8.10`). |
| Partition | Session timeout/expiry; stale status; no claim of instantaneous global revocation. |
| Stale revocation | KEL state and status freshness; the specification treats unknown as not active in various places. |
| Verifier compromise | Verifier is local policy; attestation authorities are verifier-accepted, not trusted by protocol. |
| Denial of service | Transport and mixnet budgets; not a complete answer. |

**FACT.** Operator blindness is a capability standard: "the operator does not look" is not
conformance (`§3.2`). Collusion bounds and active attacks are disclosed (`§8.1`, `§8.10`).

### 5.8 Implementation maturity

**FACT.** The repository is a public snapshot at `rc/0.3.14-draft.1`, with a full normative
specification set, a Python standard-library reference (`afp_session`, `afp_introduction`,
`afp_mixnet`, `afp_payment`, `afp_ceremony`), schemas, conformance vectors, and 49 Python test modules (`tests/python/test_*.py`)
(`AFP repo @cc6fbe9` file inventory; `python/README.md:1-30`).

**FACT.** ADAMAS, published by Pyramidal Inc., is the reference implementation; the
specification says naming it is not a conformance condition (`§2.1`). A multi-vendor
conformance programme is deferred until a second serious implementer commits (`§10`). Several
lower layers the introduction tier composes are explicitly **not yet operational**: the ZK
reputation circuit, on-chain bilateral escrow, and parts of instance attestation (`§14.9`).
No production qualification is claimed.

**FACT.** The `afp.dev` domain is expired as of 2026-12-16. The GitHub repository and the
`website/` source remain available.

**INFERENCE.** This is a serious, unusually rigorous specification with one implementation
family and a tower of draft dependencies. Its maturity is "specified and partially
implemented", not "deployable federation".

### 5.9 Limitations and unresolved questions

**FACT (spec's own open items).** KERI/CESR wire interoperability; multi-key controller
signing; tenant-root key recovery; ZKA note migration; stranger rendezvous under
operator-blindness; operator↔operator federation; multi-vendor conformance programme;
transparency-log upgrade; out-of-band authority binding (`§10`).

**Strongest counterargument** (INFERENCE): AFP's privacy guarantee is a capability argument
over a specific mixnet and a specific operator model. It is impressively honest about
collusion and statistical disclosure, but the operational stack required to realize the
introduction tier (ZK reputation, bonded escrow, instance attestation) is not operational, and
the whole model is tightly coupled to one transport family and one KEL encoding. Its
"federation" is a private two-party relationship, not an open federation with plural
infrastructure: there is no discovery by design, and first contact still depends on a
directory or out-of-band knowledge. That is a coherent choice, but it means AFP answers
"how do two consenting, already-introduced tenants interact privately?" better than "how does
an open federation of strangers establish relationships?".

---

## 6. Comparative matrix

Legend: **spec** = specified normatively; **impl** = implemented in a published reference;
**exp** = experimental or partial; **ext** = external dependency, delegated to another
protocol; **n/s** = not specified or out of scope; **unk** = unknown from available material.

The Agent Federation column describes the federation surface at `d4e185a` (control plane +
UIA + PAP + Gateway + the merged FTSI relationship model). It is deliberately coarse: our
relationship model is a draft, not an implementation.

| Dimension | Agent Federation (ours) | APS | FoA | AFP |
|---|---|---|---|---|
| Participant types and tenancy | Participant umbrella; agent, service/tool, infrastructure peer, operator, owner. No tenancy primitive; domains are local. | Principal, agent, gateway, verifier, issuer. No multi-tenancy model. | Orchestrator, worker agents, clusters. One orchestration domain. | Tenant (root AID), entity (delegated AID), operator. Explicit tenancy and deployment topology. |
| Introduction / bootstrap | At least one route, no mandatory mechanism (model only). | n/s; DID resolution / principal. | Implicit via orchestrator index. | `afp.introduction` profile (exp): opt-in willingness directory or out-of-band; mixnet route handle. |
| Discovery | Optional; read-only Gateway `discover_agents`; no discovery feed. | n/s. | exp: semantic routing over VCV/HNSW. | n/s by design; directory reveals openness, never pairing. |
| Identity continuity and recognition | UIA `IdentityVersion` + lineage + local acceptance (spec); recognition unilateral. | impl: passport, principal binding, rotation with historical key selection, authority lifecycle; external DID formats are implementation behavior (normative status UNKNOWN); recognition is verifier-local. | n/s: VCV version counter only. | spec+impl (KERI AID/KEL, witnesses, pre-rotation, rotation/recovery/succession, delegated entities); recognition via KEL + agreement/ZKC. |
| Descriptors / capabilities | Well-known manifest schema (self-asserted); agent card; PAP claims; no standard capability descriptor. | Passport, principal binding, delegation; capability-token draft; MCP/A2A/OAuth bindings. | exp: VCV (embedding, skills, resources, policy flags, spec embedding, version). | Tenant/entity AIDs, KEL, interface/profile/substrate tuple, profile descriptors; no capability marketplace. |
| Association vs mutual relationship | Defined in the FTSI model: association (unilateral) vs relationship (two acceptances of a context digest); no implementation. | Authority relationship principal→agent and delegation; no mutual peer relationship. | Orchestrator assignment; no relationship. | Bilateral session and agreement are mutual; open federation is per interaction; introduction mints a provisional agreement. |
| Negotiation and compatibility | R-B profile proposed; compatibility by intersection (model). | Profiles and conformance classes; no general capability negotiation. | Score-based matching with policy subset; no version negotiation. | Pinned interface/profile/substrate tuple; envelope negotiation in the introduction profile. |
| Authorization and delegation | Gateway local preflight; UIA defers authority to CORE-003; no grant issuance. | impl core: monotone delegation, single-use approval, admission, boundary recheck. | exp/self-asserted: policy flags and authorization set checked in a score; central assignment. | Bilateral agreement policy, per-interaction ZKC attestation, optional ZKM mandate; tenant-internal dispatch. |
| Execution / enforcement boundary | Gateway does not invoke the target; target PEP in the model. | Gateway is judge and executor; enforcement-boundary class. | Orchestrator dispatches; no target PEP. | Tenant boundary and bilateral session; profile exchange inside it. |
| Evidence, receipts, verification | PAP + independent verifier (impl); Gateway source-labelled checks; receipts in the model. | impl: signed intent/decision/result receipts, `scope_of_claim`, verifier-derived assurance, conformance suite. | n/s: reputation from grader feedback, provenance metadata only. | ZK proofs, session atoms, commitments, Disclosure Receipts; no portable positive reputation. |
| Revocation, withdrawal, expiry, partitions | Model only (T-19/T-20/T-25/T-26); UIA lifecycle local; no global revocation. | impl lifecycle: suspension, revocation, expiry, rotation distinguished (L8-L10); status freshness; unknown is not active. | n/s. | Session abort/expire; entity revocation via tenant KEL; KEL rotation/recovery; agreement-level withdrawal UNKNOWN in inspected material. |
| Transport and metadata privacy | MCP/HTTP demo; no metadata-privacy claim. | MCP/A2A/OAuth bindings; transport-agnostic; metadata not central. | MQTT; broker sees topics; no privacy model. | NATS + mixnet; metadata privacy is a central design target with explicit residuals. |
| Governance / trust assumptions | `compat-spec` pins and gates; local domains; no global authority. | Founder-held canonical surfaces; verifier trust anchors local; no global authority. | Research prototype; orchestrator trusted; no governance model. | Tenant policy and bilateral agreements; verifier-accepted authorities; no global registry; Pyramidal reference implementation. |
| Implementation / conformance maturity | Specs + verifier + Gateway demo; relationship model new and unimplemented. | 4 language implementations, separate conformance suite, CI/fuzzing; author-produced evidence, no independent reproduction claimed. | Paper only; code availability UNKNOWN; one benchmark. | Python reference + conformance vectors + 49 Python test modules (`tests/python/test_*.py`); one implementation family; multi-vendor programme deferred; several lower layers not operational. |

**Important differences in prose:**

- **Only AFP and our model treat a peer relationship as two-sided.** APS is principal-rooted: its authority flows from a principal to agents, and its verifier decides; there is no counterpart consent object. FoA is orchestrator-rooted.
- **Only APS provides a full authority lifecycle** (activation, suspension, revocation, expiry, reauthorization, succession, epochs). AFP has KEL-based identity lifecycle and session lifecycle, but its agreement lifecycle is thinner.
- **Only AFP treats metadata privacy as a first-class protocol property.** Our model treats it as a threat (TH-17), not a design target with a mixnet.
- **Only FoA does semantic capability matching at scale** in the material inspected, and it does so without any identity or trust binding.
- **The three projects' "federation" words mean different things:** APS = authority federation under a principal; FoA = runtime orchestration; AFP = privacy-preserving tenant-to-tenant federation. Ours = an ecosystem of specifications and local domains. A shared word is not a shared architecture.

---

## 7. Crosswalk against Agent Federation invariants and components

Classification: **P** preserved; **C** compatible but needs an explicit adapter/boundary; **T** tension or direct conflict; **N** not addressed; **U** insufficient evidence.

### 7.1 Invariants

| Invariant | APS | FoA | AFP |
|---|---|---|---|
| Identity ≠ Authority | **P** (`draft-pidlisnyi-aps-06 §2.2`, L2) | **N** (no identity/authority distinction exists) | **P** (`AFP §2.1`, `§5.1`, `§12.1`) |
| Provenance ≠ Proof | **P** (`docs/governance/proof-boundary.md`) | **N** (no provenance verification) | **P** (ZK proofs and KEL establish origin/claims, not truth; no reputation) |
| PASS ≠ Truth | **P** (receipt proof boundary; no trust verdict) | **U** (benchmark score is not a PASS claim, but there is no verifier to judge) | **P** (`§1.2`, `§5.4`; conformance is not certification) |
| Representation Integrity ≠ Semantic Validity | **P** (crypto vs signer authority vs policy semantics as separate axes) | **T** (embedding similarity stands in for capability compatibility; the paper does not separate them) | **P** (`§1.5` interface tuple, profiles, semantic refusal; no ontology claim) |
| Discovery ≠ Recognition | **N** (no discovery concept) | **T** (semantic routing directly selects and assigns agents) | **P** (willingness directory is not pairing; no discovery feed) |
| Semantic relevance ≠ Trust | **N** (no semantic layer) | **T** (the assignment score mixes similarity, policy flags, resources, spec similarity, and reputation feeds decisions) | **P** (no semantic discovery; trust is bilateral or per-interaction attestation) |
| Transport success ≠ Permission to act | **P** (`§2.2`, admission vs execution) | **N** (orchestrator dispatch is the only boundary) | **P** (`§1.2`, `§12.1`; session ≠ authority to use funds) |
| Recognition assertedBy ≠ acceptedBy ≠ verifiedAgainst ≠ authorizes | **P** (signer, verifier, authority, approval kept apart) | **N** | **C** (agreement, KEL verifier, ZKC attestation, and session are distinct; a four-way mapping needs an explicit adapter) |

**Readings:**

- FoA's tensions are not accusations of malice: the paper's purpose is orchestration, and it explicitly leaves trust to future work. The classification says it cannot be used as a federation trust model without changing its design.
- APS's `N` for discovery is a scope statement, not a failure: it never claims to solve it.
- AFP's `C` for the four-way recognition distinction is because it has the pieces (KEL, verifier policy, agreement, session) but not our exact record vocabulary.

### 7.2 Component boundaries

| Component | APS | FoA | AFP |
|---|---|---|---|
| **UIA** (identity, recognition, lineage; identity must not become authority) | **C**: APS identity/authority separation is compatible; APS is principal-rooted, UIA is domain-sovereign. An adapter would map passport/DID to an identity version without importing delegation authority. | **T/N**: no identity model to map; VCV is not an identity version. | **C**: AFP's KERI AID/KEL is a plausible identity profile for UIA, but AFP's encoding is not CESR-compatible and its tenant model is alien. No authority may be imported. |
| **PAP / pap-verifier** (evidence and authority-related claims under actual version/status; PAP v0.2 not assumed ratified) | **C**: APS receipts could be carried as external evidence, but PAP verifies PAP bytes only; the APS authority chain stays outside. | **N**: no evidence artefacts. | **C**: AFP session proofs are evidence for a bilateral interaction, not portable PAP claims; carrying them would require a new claim/profile and a version decision. |
| **Trust-aware Agent Gateway** (local preflight; does not invoke, issue authority, or score) | **C**: APS's gateway is judge+executor, ours is preflight-only; the evidence boundary is compatible, the execution boundary is not. | **T**: FoA centralizes assignment and dispatch in an orchestrator, the opposite of a non-invoking preflight. | **C**: AFP's tenant boundary is a different enforcement point; a mapping would need to preserve "preflight is not authorization". |
| **Contract Builder** (generic normative-spec build/validation; no federation/vendor semantics) | **N/A**: APS has its own spec tooling. | **N/A**: no contract artefacts. | **N/A**: AFP has its own specification set and requirement index. No external semantics should be injected into Contract Builder. |

---

## 8. Interoperability opportunities

Four hypotheses are assessed. Each is a *proposal for an experiment*, not an adoption. The
smallest falsifiable experiment is described so that a later decision can be based on
evidence rather than on architectural taste.

### 8.1 H1 — AFP bilateral agreement as an R-B context reference

**Use case and actors.** Tenant A runs AFP and holds a signed `afp:provisional-agreement:v1`
(or standard §5.5 agreement). Participant B runs the Agent Federation stack and wants to use
that agreement as the *terms reference* for an R-B relationship context, without adopting
AFP's session, mixnet, or cryptographic stack.

**Data exchanged.** The original signed agreement wire record, with both full
`AfpCommitSignature` objects (`signed_by`, `kel_event_dig`, `signature`, `signed_at`), the
agreement reference and version, and its expiry. Only after verification is a terms
projection made for the R-B context: parties, scope, terms digest, validity, evidence refs.
The content hash is computed per AFP `§14.4` over `kind`, `tier`, `policy`,
`reputation_state`, and each signature object reduced to `signed_by`; that reduction is a
property of the *signed content*, not a substitute for the signature bytes.

**Trust assumptions.** A trusts its own KEL and AFP conformance. B trusts only the signed
bytes and its own reading of AFP's signature rule. Neither imports the other's authority:
the agreement is a statement of bilateral terms, not a grant to B.

**Locally verified.** The JCS preimage and content hash per `§14.4`; both Ed25519 signatures
over the 66-octet content hash, using keys resolved at each signature's `kel_event_dig`;
signer-role binding (`initiator_signature.signed_by` is the initiator); expiry; and, only
then, digest equality between the verified terms projection and B's context record. A
truncated artifact carrying only `signed_by` is rejected as unverifiable.

**Remains an external claim.** AFP tenant conformance, operator blindness, settlement,
bond/escrow, policy meaning, and whether the AID↔legal-entity binding was ever established.

**Failure / partition / status.** The experiment covers integrity, expiry, and KEL/status
staleness only. Agreement-level withdrawal/revocation is an unresolved dependency (OQ-02);
this report does not assert that AFP has such a mechanism. KEL rotation or revocation is
identity-level and must put B's context on hold, not extend it. If A's status source is
unreachable, B records a staleness limitation and fails closed for new authorizations; that
is B's policy, not an AFP verdict. Historical agreement signatures remain history; they do
not renew authority.

**Impact on existing repos and invariants.** None to UIA, PAP, Gateway, or Contract Builder.
A crosswalk document and a profile could live in `.github/docs/ftsi`. It must not make AFP a
dependency or treat an agreement as recognition or authorization.

**Smallest falsifiable experiment.** Take a pinned AFP agreement fixture **with both full
signatures**. (1) Independently recompute the content hash per `§14.4`. (2) Verify both
Ed25519 signatures against keys resolved from the signers' KELs. (3) Project only the
verified terms into B's minimal R-B context and assert the digest round-trips. (4) Assert no
authorization field is imported. (5) Six negative cases must fail: swapped signer roles,
changed policy, expired agreement, mismatched session, unresolvable KEL, and a
`signed_by`-only truncation (rejected as unverifiable). No agreement-level revocation case is
tested; it is unresolved (OQ-02). *Falsified if* the mapping cannot be made lossless without
importing AFP policy semantics, **or if signature verification needs data that the projection
discards** (which would prove the order must be verify-then-project, not project-then-verify).

**Evidence required before adoption.** Two independent implementations of the mapping; a
defined agreement-lifecycle status source; an accepted KEL/witness profile; a privacy review.

### 8.2 H2 — APS action receipt as PAP-carried evidence

**Use case and actors.** An APS gateway produces a signed action receipt. A PAP packager
carries the receipt as external evidence so a relying party can inspect it without an APS
runtime. The relying party may run an APS verifier separately.

**Data exchanged.** The receipt envelope (claim type, `receipt_id`, canonical body,
signature), `scope_of_claim`, `capture_mode`, delegation references, and policy reference.

**Trust assumptions.** PAP treats the receipt as an opaque claim with provenance. APS
authority is *not* verified by PAP. The relying party must not infer APS authority from a PAP
`PASS`.

**Locally verified.** PAP package integrity and the provenance binding; a local adapter may
additionally recompute `receipt_id` and verify the Ed25519 signature under a supplied key.

**Remains an external claim.** The APS delegation chain, current revocation state, principal
binding, gateway policy, and the external effect.

**Failure / partition / revocation.** If APS live state is unavailable, record "APS authority
not established"; do not turn it into a PAP `FAIL`. Stale revocation and replay-window state
are APS verifier concerns, not PAP's.

**Impact on existing repos and invariants.** No PAP core-schema change: the receipt rides as
a non-critical extension or an artifact referenced by provenance, and the PAP verdict
semantics are unchanged. No new required field. APS remains an external claim source.

**Smallest falsifiable experiment.** Build two PAP packages that differ only in whether the
APS receipt is present (as an opaque extension/artifact). Run `pap verify`; assert the PAP
verdict is unchanged. Then run a local adapter that recomputes `receipt_id` and verifies the
signature; assert a tampered receipt is rejected by the adapter even though PAP still passes
the package. *Falsified if* PAP cannot carry it without changing its verdict, or if the
adapter's result is mistaken for PAP verification.

**Evidence required before adoption.** Documented PAP extension semantics; an APS receipt
fixture; two independent adapter implementations; a statement of what the relying party must
still verify.

### 8.3 H3 — AFP KERI identity as a UIA identity profile

**Use case and actors.** A UIA accepting domain wants to accept an AFP tenant/entity AID as
an identity version under a named KERI profile.

**Data exchanged.** AID, KEL event chain, witness receipts, delegation seal, and rotation
presentation.

**Trust assumptions.** The UIA domain accepts a KERI profile and a witness policy. AFP
tenant conformance and operator blindness are not verified by UIA.

**Locally verified.** AID self-certification, KEL hash chain, pre-rotation commitments, event
signatures, witness quorum, delegation anchor, and key state at the artifact's issuance time.

**Remains an external claim.** Tenant conformance, entity internal policy, recovery
authority, and witness independence.

**Failure / partition / revocation.** KEL fork/equivocation, stale key state, witness
collusion, and tenant-root recovery limits must be explicit. AFP's encoding is not
KERI/CESR-compatible (`AFP §4.4.2`, `§10`), so a CESR KEL is a *different* profile, not a
translation.

**Impact on existing repos and invariants.** An identity profile only. It must not import
AFP's bilateral session, agreement, or authority. UIA's core is unchanged; the domain decides
whether to accept the profile.

**Smallest falsifiable experiment.** Two KEL fixtures (valid, rotated) from AFP's
conformance material. An independent verifier implementing AFP §4.4.2 checks AID, key state,
and witness quorum; compare its result with AFP's Python reference. Map the result to a UIA
identity descriptor as an opaque credential and assert that UIA lineage acceptance never
reads it as authority. Negative: a CESR-encoded KEL is rejected as a different profile.
*Falsified if* the independent verifier cannot agree with AFP on the same bytes, or if the
mapping requires UIA to trust AFP's tenant policy.

**Evidence required before adoption.** An independent KERI/AFP verifier; defined witness
policy semantics; a privacy review; a UIA profile decision.

### 8.4 H4 — FoA VCVs as a discovery adapter (assessed and rejected)

**Use case.** Use FoA's VCV embeddings and HNSW index to rank candidates for our discovery
route.

**Why rejected now.** There is no wire format, no signed VCV, no identity binding, and no
verifier. A VCV is a self-asserted profile, and FoA's assignment score mixes semantic
similarity with policy flags and reputation. Importing it would create a ranking path that
looks like capability truth and could influence selection. The paper's evaluation is about
orchestration quality, not discovery correctness.

**What would change this.** A published FoA implementation with a stable, signed descriptor
format and a discovery benchmark. Even then, it could be a benchmark baseline, never a trust
input.

### 8.5 Rejected or unsafe mappings

| Mapping | Why unsafe |
|---|---|
| AFP bilateral agreement → global recognition | A private, purpose-specific agreement between two tenants is not a federation-wide acceptance. |
| APS delegation chain → relationship context | Delegation is one-directional authority, not mutual context; it would import a principal-rooted hierarchy. |
| APS receipt → proof of external effect | The receipt's own proof boundary says it does not assert the side effect. |
| FoA VCV → participant descriptor | Unsigned self-assertion with no identity binding. |
| AFP willingness directory → discovery feed | It carries consent to be approached, not work descriptors or pairing. |
| AFP session proof → portable PAP evidence | It is bound to one bilateral session and one context; it is not a portable package claim. |
| KERI AID → authority | Identity and key control are not permission. |
| Any project's "trust" vocabulary → our trust decision | Each project uses "trust" for a different relation; the word does not transport the semantics. |
| Any conformance PASS → authorization | A PASS is a statement about a defined check, never a grant. |

---

## 9. Naming and discoverability

This is a technical and discoverability review, not a legal conclusion. No trademark search was performed, and no claim of infringement, ownership, or priority is made.

### 9.1 The facts

**FACT.** The external project calls itself **Agent Federation Protocol (AFP)**:
`AFP repo @cc6fbe9 website/index.html:6-7` (`<title>AFP - Agent Federation Protocol</title>`,
description "Agent Federation Protocol - verifiable, metadata-private federation between
tenants"), `NOTICE:1`, and `docs/afp_specification.md:1`. Its public organization is
`pyramidal-io`, and the protocol/site was at `afp.dev`.

**FACT.** This project is the GitHub organization **`agent-federation`**, with the
control-plane repository `agent-federation/.github` and the public landing page
`profile/README.md`. It does not use the abbreviation "AFP" in its own documents
(before this report was added, a search of tracked text files at `d4e185a`, excluding
`node_modules` and `bun.lock`, found no occurrence of `AFP`, `afp.dev`, or `pyramidal`).

**FACT.** The two repositories do not cross-reference each other: AFP's snapshot at
`cc6fbe9` contains no mention of `agent-federation` or `zae.life` in the inspected text files, and our control plane
contains no mention of AFP. They are independent projects.

**FACT.** `afp.dev` is currently an expired domain (2026-12-16). The AFP specification and
website source remain available in the GitHub repository. This is a statement about the
domain, not about the project's status or ownership.

**FACT.** A third project, **Federation of Agents (FoA)**, also uses "Federation" in its
title (`arXiv:2509.20175v1`). The overlap is generic and less specific than the AFP one.

### 9.2 Assessment

| Question | Assessment |
|---|---|
| Exact-name collision? | No. "Agent Federation Protocol" (AFP) vs "agent-federation" (org) share two words but differ in form, abbreviation, and namespace. |
| Same scope? | Partly. Both concern agents and federation; AFP is a tenant-to-tenant privacy protocol, ours is an ecosystem of identity/assurance/enforcement specs. |
| Same audience? | Overlapping research audience, different products. |
| Evidence of actual confusion? | **None found.** No cross-reference, no shared package name, no inbound link in the inspected material. |
| Trademark / priority? | **Unknown and not assessed.** No evidence either way; this review makes no legal claim. |

**INFERENCE.** The practical risk is search ambiguity: "agent federation protocol" may lead a reader to `afp.dev` or `pyramidal-io/AFP`, and "agent-federation" may lead to this organization. The expired domain temporarily reduces one path but does not resolve the name overlap.

### 9.3 Recommendation

**No rename.** The proportionate actions, in order:

1. **Clarify descriptions and tags** in the organization profile and repositories: state the scope ("agent identity, assurance, enforcement and federation specifications", home `zae.life`) and, if useful, a one-line disambiguation from AFP.
2. **Add a naming note** to the FTSI material or profile README: `agent-federation` is not affiliated with Agent Federation Protocol (AFP, `pyramidal-io/AFP`, formerly `afp.dev`). Keep it factual and non-adversarial.
3. **Monitor** actual confusion (inbound issues, search results, package names). Investigate further only if it appears.

Renaming would be a large identity change across repositories, pins, and published contracts, justified only by evidence of real confusion or a legal constraint. Neither exists in the inspected material.

---

## 10. Source register

| ID | Source | Locator | Version / date | Revision inspected | What was inspected |
|---|---|---|---|---|---|
| SRC-01 | APS repository | `https://github.com/agent-passport-system/agent-passport-system` | Release line 9.0.6; HEAD dated 2026-12-15 | `9d654e11f3baf1a61fe6fe66203b0dc766af5ec9` | README, THREAT_MODEL, verification/proof boundaries, governance, file inventory, package layout |
| SRC-02 | APS draft | `https://www.ietf.org/archive/id/draft-pidlisnyi-aps-06.txt` | Individual Internet-Draft `-06`, Informational, 2026-12-11, expires 2027-06-14 | SHA-256 `c0d415bb3ea15ca2e891c9e966e36fd6a0011a8270fc1fcb0830ecc2f1568f22` | §2 (model), §3.4 (rotation), §4.5 (revocation), §8 (lifecycle), §13.1 (conformance classes), §19.1 (limits), Appendix A |
| SRC-03 | APS draft (older, in repo) | `APS repo papers/draft-pidlisnyi-aps-02.xml` | `-02`, dated 2026-07-04 | `9d654e1` | Header only, to establish that it is older than SRC-02; not used as evidence |
| SRC-04 | APS status page | `https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/` | Observed 2026-12-16 | Latest `-06` | Standards status: active individual I-D, stream none, no RFC |
| SRC-05 | FoA paper | `https://arxiv.org/abs/2509.20175` and PDF | `arXiv:2509.20175v1 [cs.AI]`, 2025-09-24 | PDF SHA-256 `7f8b3612aa5458b8cbdafe81402592f1007ecc56e5e08a912a5d0f2db0ff0098` | Full paper text; §1, §3-§6, evaluation, limitations |
| SRC-06 | AFP repository | `https://github.com/pyramidal-io/AFP` | `0.3.14-draft`; tag `rc/0.3.14-draft.1`; snapshot dated 2026-11-24 | `cc6fbe9d1697c516d259406347c295d31c0bc42c` | README, CHANGELOG, core specification, introduction profile, routing and KDC specs, Python reference inventory, requirement index, website source |
| SRC-07 | AFP website (archived) | `http://web.archive.org/web/20261008001421id_/https://afp.dev/` | Snapshot 2026-10-08 | Archived HTML SHA-256 `bee40ad5c3b7e079e9d8095fe33ed3f16cbde552bb1a4cd7a20ba0a358681554` | Home page text, version badge, links to `pyramidal-io/AFP` |
| SRC-08 | AFP domain (live) | `http://afp.dev/` | Observed 2026-12-16 | Porkbun "expired domain" page | HTTPS handshake failure; HTTP parking page. No spec served |
| SRC-09 | Agent Federation control plane | `https://github.com/agent-federation/.github` | `main` at task start | `d4e185a09b91d192d03394d3493fabe33245eaf1aa43731c0ca3f8ff1b10fd76` | `compat-spec.json`, UIA/PAP/Gateway pins, FTSI relationship model, profile README |
| SRC-10 | Parallel research report (secondary) | Comment on `agent-federation/.github#38` | Retrieved 2026-12-16 | Issue comment | Used only as EXTERNAL context for FTSI framing; not a primary source for any project |
| SRC-11 | `contract-builder-independent` harness | `./contract-builder-independent` | Pin `c568051` | `c568051f6a4b8feaf8c0b5fabfd5e3e735e2af98` | Declared role only ("blind interop harness"); not part of the three audits |

Access notes: `afp.dev` was not reachable over HTTPS from this environment, and its `/spec/` path is absent from the Wayback index; the GitHub snapshot (SRC-06) is the primary AFP source. APS's repository and the IETF archive were reachable. FoA was read from the arXiv PDF.

## 11. Unknowns and follow-up questions

| ID | Unknown | Why it matters | How it could be resolved |
|---|---|---|---|
| OQ-01 | FoA code availability, reproducibility, and maintenance | Implementation maturity is currently UNKNOWN, not poor | Ask the authors for a public repository; otherwise leave UNKNOWN |
| OQ-02 | AFP agreement-level withdrawal/revocation record | Session abort/expiry and KEL revocation exist, but a general agreement status is not clearly specified | Read the remaining §12 and agreement lifecycle text; ask AFP maintainers |
| OQ-03 | AFP independent implementations and production deployments | One reference family; multi-vendor programme deferred | Watch for a second implementer; do not infer from the spec |
| OQ-04 | APS independent reproduction and deployment verification | The draft says it claims none | Independent verifier run; deployment report |
| OQ-05 | APS privacy/metadata depth | Privacy Considerations exist but were not audited | Dedicated privacy review if APS becomes relevant to a privacy-sensitive design |
| OQ-06 | AFP project continuity after `afp.dev` expiry | The site is the public identifier; the repo remains | Maintainer statement or new domain; do not speculate |
| OQ-07 | KERI/CESR migration path | AFP's own encoding blocks generic KERI interop | AFP §10 open item; watch future versions |
| OQ-08 | Normative status of ZKA/ZKC/ZKM specifications | AFP depends on them; they are separate drafts | Fetch and audit them separately if a real interop proposal is pursued |
| OQ-09 | A shared relationship-scope vocabulary | H1 needs a scope that both sides understand | Propose in the experiment; do not standardize prematurely |
| OQ-10 | Whether AFP's willingness directory can be consumed without its KERI anchor | It is KERI-anchored and witness-replicated | Profile analysis; likely requires KERI or a substantial adapter |
| OQ-11 | Naming/trademark facts | We make no legal claim | Legal review only if confusion or a dispute appears |
| OQ-12 | PAP v0.2 ratification | H2 must not assume it | Owner decision in PAP repositories |
| OQ-13 | Whether UIA will define a KERI identity profile | H3 depends on it | UIA governance decision |

## 12. Decision register

No entry implies adoption. "Recommended" means recommended for the next research step, not for product use.

### 12.1 Recommendations

| ID | Decision | Status | Evidence | Confidence | Revisit when |
|---|---|---|---|---|---|
| L-01 | Do not adopt, merge, rename around, or depend on any of the three projects. | Recommended | §3-§5 | High | A concrete interop need and evidence appear |
| L-02 | Use APS as a primary crosswalk source for authority lifecycle and evidence boundaries, not as a dependency. | Recommended | §3.4-§3.7 | High | APS lifecycle concepts are actually needed by R-B |
| L-03 | Use AFP as the primary comparison for bilateral relationship, introduction, and metadata privacy, not as a dependency. | Recommended | §5.3-§5.6 | High | A profile-level mapping is pursued |
| L-04 | Treat FoA as semantic-routing prior art only; it is not an interop target. | Recommended | §4.3-§4.9 | High | FoA publishes a signed descriptor format and code |
| L-05 | Do not rename. Clarify descriptions/tags and add a factual disambiguation note. | Recommended | §9 | Medium-high | Actual confusion or a legal constraint appears |
| L-06 | Run a paper experiment on H1 (AFP agreement → R-B context), limited to integrity, expiry, and KEL/status staleness until OQ-02 resolves. | Recommended for research | §8.1 | Medium | Experiment falsifies the mapping |
| L-07 | Run a paper experiment on H2 (APS receipt → PAP-carried evidence), with "PAP verifies PAP only". | Recommended for research | §8.2 | Medium | PAP cannot carry it without a verdict change |
| L-08 | Keep H3 (KERI identity → UIA) blocked until a CESR/profile decision exists. | Recommended | §8.3; OQ-07, OQ-13 | Low-medium | AFP migrates to CESR or UIA defines a KERI profile |
| L-09 | Reject H4 (FoA VCV → discovery adapter) for now. | Recommended | §8.4 | High | FoA publishes an implementation and descriptor format |
| L-10 | Do not assume PAP v0.2 in any mapping. | Recommended | §8.2; OQ-12 | High | PAP owners ratify it |
| L-11 | Record `afp.dev` as expired and cite the GitHub snapshot, not the site, in future work. | Recommended | SRC-06 to SRC-08 | High | The domain is renewed or replaced |
| L-12 | This report is input to FTSI-R2 (#39); it neither closes nor ratifies it. | Recommended | Header; §1 | High | #39 has its own ratification decision |

### 12.2 Rejected alternatives

| ID | Alternative | Why rejected | What would reopen it |
|---|---|---|---|
| LA-01 | Merge the three projects, or merge any into Agent Federation | Different architectures, goals, maturity, and governance; no shared protocol object | A concrete shared protocol with two independent implementations |
| LA-02 | Rename our organization because AFP uses similar words | No evidence of confusion, infringement, or priority; renaming has high cost | Evidence of actual confusion or a legal constraint |
| LA-03 | Treat FoA's VCV as a participant descriptor | Unsigned self-assertion, no identity binding, no verifier | A signed, versioned descriptor with a security analysis |
| LA-04 | Treat an APS receipt as proof of external effect or trust | APS's own proof boundary says otherwise | A named receipt type that asserts the effect, plus independent evidence |
| LA-05 | Treat an AFP agreement as federation-wide recognition | It is bilateral and private by design | AFP adds an explicit public-recognition object (not in scope) |
| LA-06 | Use a project's "trust" vocabulary directly in our policy | The same word names different relations | An explicit crosswalk with preserved distinctions |
| LA-07 | Make AFP's mixnet, KERI, or ZKA/ZKC/KDC stack mandatory for us | Violates no-mandatory-dependency; different objectives | A profile-level, optional adapter with evidence |
| LA-08 | Use PAP as a relationship lifecycle protocol | PAP is an assurance package format; no consent or status lifecycle | A ratified PAP extension for that purpose |
| LA-09 | Build a universal cross-project ontology | Semantic validity is not established by shared labels | A demonstrated mapping that preserves refusal and evidence classes |

### 12.3 Open questions carried forward

OQ-01 to OQ-13 in §11. The ones that block a next step are OQ-02 (agreement lifecycle), OQ-07 (CESR), OQ-09 (scope vocabulary), and OQ-12 (PAP v0.2).

### 12.4 Evidence required before any adoption decision

1. Two independent implementations of a mapping (H1 or H2).
2. A defined status/revocation source for the external artefact.
3. An explicit statement of what the local verifier checks and what remains an external claim.
4. Negative tests proving the mapping cannot promote a claim to authority.
5. A PAP version decision that does not assume an unratified draft.
6. A privacy review for any mapping that carries identity or relationship data.

### 12.5 Deferred to later ratification

- Any adapter, schema, or code.
- Any dependency on AFP, APS, or FoA.
- Any rename or organizational change.
- Any joint conformance suite or shared registry.
- Any architecture decision in FTSI-R2.

---
