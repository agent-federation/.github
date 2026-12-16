# FTSI Relationship Establishment Model — Draft v0.1

**Status:** Draft for review. **Not ratified.** This document proposes a model; it does not
freeze a wire protocol, a schema, or an implementation.

**Tracking:** `agent-federation/.github#39` (this task), parent initiative
`agent-federation/.github#38` (FTSI). `Refs #39` only — closure is a maintainer decision
after review.

**Document type:** Architecture / model task. No implementation is authorized or performed
here. No normative contract in any sibling repository was changed.

**Contents:** [0. Read this first](#0-read-this-first) · [1. Repository audit](#1-repository-audit) ·
[2. Problem statement and invariants](#2-problem-statement-terminology-and-invariants) ·
[3. Lifecycle model](#3-lifecycle-model) · [4. Participant and role model](#4-participant-and-role-model) ·
[5. Threat model](#5-trust-boundary-and-threat-model) ·
[6. Is a first-class relationship concept needed?](#6-is-a-first-class-relationship-concept-needed) ·
[7. Minimum interoperability surface](#7-minimum-interoperability-surface) ·
[8. Architecture alternatives](#8-architecture-alternatives) · [9. Scenarios](#9-end-to-end-scenarios) ·
[10. Evaluation plan](#10-evaluation-plan) · [11. Critical review](#11-critical-review-of-the-parallel-research-report) ·
[12. Decision register](#12-decision-register) · [13. Limits](#13-assumptions-uncertainties-and-limits-of-this-study)

---

## 0. Read this first

### 0.1 The question

How can two independently governed participants discover enough about one another,
establish a bounded and intelligible relationship, interact under their own policies, and
later renew, change, refuse, or terminate that relationship — without a central authority
and without a bespoke integration for every pair?

The answer this document argues for is deliberately narrower than "a federation protocol":
a participant relationship is **two local acceptances of a shared context reference**,
never a global object. Everything that can be decided locally must stay local; only the minimum
needed to make two local decisions intelligible to each other should be interoperable.

### 0.2 What this document is, and is not

It is:

- a repository audit at pinned revisions;
- a lifecycle and participant model, including non-linear paths;
- a threat model and a comparison of four materially different architectures;
- a decision register that separates what is established from what is proposed.

It is not:

- a relationship wire protocol, schema, or API design;
- a grant of authority, a trust framework, or a reputation system;
- an implementation plan or a PR into any sibling repository;
- a claim that the current repositories already implement any proposed concept.

### 0.3 Method and evidence discipline

Every repository-level statement in this document is backed by an audit row in §1. Audit
rows carry an exact `path:line` reference and an inspected revision. Later sections refer to
audit IDs (`AUD-CP-…`, `AUD-GW-…`, `AUD-UIA-…`, `AUD-CB-…`, `AUD-PV-…`) instead of repeating
the citation; the row is the evidence, the prose is the interpretation.

Evidence classes used throughout:

| Class | Meaning |
|---|---|
| **FACT** | Read directly from tracked source, schema, test, or generated inventory at the pinned revision. |
| **COMMITMENT** | A normative or governance statement in a tracked specification, contract, or policy document. It binds the project, but it is not a measurement. |
| **PROPOSAL** | Explicitly unratified material in a tracked document; treated as input, not as an established primitive. |
| **INFERRED** | This document's analysis from facts and commitments; falsifiable, and labelled where it matters. |
| **UNKNOWN** | Not established by the available evidence. Never silently promoted to a default. |
| **SECONDARY** | A claim taken from the Parallel research report attached to FTSI #38 (an external study), not independently verified in this workspace. |

No repository test suite was executed for this task: it is an architecture task, and the
claims here are about what code and specifications say, not about runtime behaviour. That
limit is recorded in §13.

### 0.4 Evidence basis: inspected revisions

The control plane uses a SHA-256 git object format (64-hex ids); sibling repositories use
SHA-1 (40-hex). Both are recorded verbatim (`docs/ontology/README.md:73-74`).

| Repository | Checkout used | Inspected revision | Tracked tree at that revision | Notes |
|---|---|---|---|---|
| `agent-federation/.github` | `/home/zaebee/projects/agent-federation` | `f6a3ce6df3288f1fd3c1f45fe1d38377269f0b7005e9ed4c28a19df8492bed25` | clean | Untracked sibling checkouts exist in the workspace and were excluded from evidence. |
| `contract-builder` | `./contract-builder` | `feafdfd3b41b7b0c67bf1410fadf3ad38f18ef33` | clean | One untracked `AUDIT-2026-11-05-code-quality.md` excluded. |
| `uia` | `./uia` | `ffe2e91c033100c84ecf6414ab180a45b32ed058` | clean | Untracked `.python-version`, `pyproject.toml`, `uv.lock` excluded. |
| `pap-verifier` | `./pap-verifier` | `4cd1d8d2edf5e87eef8f00d8cdf99314db788135` | clean | — |
| `trust-aware-agent-gateway` | `./trust-aware-agent-gateway` | `c27fab7d40b115b298200b9ccfaaf749038b71f6` | clean | Untracked `.agents/` and `RFC-29-bounded-architecture-blocker-research.md` excluded. |
| `contract-builder-independent` | `./contract-builder-independent` | `c568051f6a4b8feaf8c0b5fabfd5e3e735e2af98` | clean | Inspected only at the level of its declared role. |
| `p-e` (external tool) | `./p-e` | `21a9d75838a53aeebd12d2509747a1e0d7ca6106` | clean | Declared external node, not a federation authority; not used as evidence. |

The pins in `compat-spec.json` match the sibling HEADs above (`AUD-CP-02`); this was
checked locally at the recorded revisions with `bun run check:pins --strict`
(`checked=8 skipped=0 failed=0`). The PAP v0.2
proposal documents cite `pap-verifier@03e47a5` for a historical measurement; that is a
*different* revision from the inspected `4cd1d8d`. Where this document repeats such a
statement it is attributed to the proposal document (`AUD-CP-11`), never presented as an
observation at `4cd1d8d`.

### 0.5 Assumptions

- **AS-01:** The five repositories named in `compat-spec.json` plus this control plane are
  the relevant federation surface for this question. Other projects may join; nothing here
  assumes they cannot.
- **AS-02:** Participants may be LLM-backed agents, deterministic services/tools,
  infrastructure peers, or human-governed organisations. No lifecycle state assumes an LLM.
- **AS-03:** Network partitions, offline peers, and stale metadata are normal operating
  conditions, not exceptions.
- **AS-04:** No single registry, transport, identity provider, ontology, or evaluator is
  mandatory.
- **AS-05:** The current repositories are early-stage. "As built" means what is committed,
  not what is deployed or adopted.

### 0.6 Notation

- `AUD-…` audit row; `T-…` lifecycle transition; `TH-…` threat; `R-…` relationship
  representation; `ARCH-…` architecture alternative; `S1…S7` scenarios; `D-…` decision
  register entry; `Q-…` open question.
- "Participant" is the umbrella role for any independently governed party. "Agent",
  "service", "infrastructure peer", "operator", "owner", "introducer", "recognizer",
  "verifier", "requester", and "target" are roles a participant may hold (§4).
- MUST / MUST NOT / SHOULD in *proposal* text are this document's suggested normative
  force, not an existing ratified norm. Every such use is inside a PROPOSAL context.

---

## 1. Repository audit

### 1.1 Scope

Inspected at the revisions in §0.4: the control plane (`agent-federation/.github`),
`trust-aware-agent-gateway`, `uia`, `contract-builder`, and `pap-verifier`. The
`contract-builder-independent` harness was inspected at the level of its declared role only.
The `agent-trust-demo` repository named by the Parallel report is not present in this
workspace and is recorded as UNKNOWN (`Q-13`).

The audit asked, for each repository:

1. Which identity, discovery, evidence, acceptance, authorization, and lifecycle concepts
   already exist?
2. Which of them are normative commitments and which are proposals or local demo choices?
3. What is missing specifically for *relationships between participants*, as opposed to
   claims about one artifact, one version, or one delegation?

### 1.2 Control plane: `agent-federation/.github` at `f6a3ce6`

| ID | Class | Statement | Reference |
|---|---|---|---|
| AUD-CP-01 | FACT | `compat-spec.json` is the single source of truth for cross-repository pins, contract boundaries, topology, and integration gates; the invariant is enforced by tooling. | `compat-spec.json:3`; `AGENTS.md:39`; `.agent/invariants.json:4-11` |
| AUD-CP-02 | FACT | Pins are 40-hex SHAs; the checker validates pin format, the Gateway's `docs/pins.json`, the UIA engine lock, and each sibling checkout's `HEAD`; strict mode fails when required inputs were skipped. | `scripts/check-pins.ts:43`, `:89-91`, `:110-190`; `AGENTS.md:37-44` |
| AUD-CP-03 | FACT | Integration gates are executable commands over pinned checkouts; a gate whose output contains "skip" is failed closed on purpose. | `compat-spec.json:90-116`; `scripts/verify-federation.ts:149-181`; `.agent/invariants.json:34-41` |
| AUD-CP-04 | FACT | Topology declares one live node (`node:gateway`), three planned nodes on `zae.life` (verify, registry, spec), and a root witness explicitly labelled `telemetry-only`. | `compat-spec.json:117-153` |
| AUD-CP-05 | FACT | The `/.well-known/agent-federation.json` manifest schema requires `epistemicBoundary.selfAsserted: true` and `grantsAuthority: false`, plus pinned-contract digests and surfaces (MCP, agent card, llms.txt, registry). It is a self-description, not a claim of authority. | `specs/well-known-agent-federation.schema.json:8-12`, `:46-67`, `:69-93`, `:96-111` |
| AUD-CP-06 | COMMITMENT | A Contribution Evidence Package is structured evidence, not proof: validity does not establish the truth of its claims, provenance does not establish authority, reported success does not establish independent verification. Gateway trust decisions stay local and policy-dependent. | `.agent/contribution/README.md:12-14`; `specs/CP-002.4.0-protocol-alignment.md:638-640` |
| AUD-CP-07 | FACT | The CEP validator checks structure, cross-document consistency, digests, ID/path validity, and limitation disclosure; it does not authenticate contributors, prove command execution, verify external logs, prove the diff, or issue trust verdicts. | `.agent/contribution/README.md:458-467` |
| AUD-CP-08 | FACT | The federation ontology inventory is read-only and has no authority; it keeps observations, declarations, and recognitions as distinct evidence kinds and preserves disagreements without auto-resolution. Relation endpoints are repository/contract/domain/path scopes, not participants. | `docs/ontology/README.md:13-15`, `:23-25`, `:35-48`; `docs/ontology/spike-a/README.md:45` |
| AUD-CP-09 | FACT | Spike A models recognition as a record with `producer`, `recognizes`, `subject`, `status`, `decisionRef`, `basis`, `scope`, and `validity`; conflicts are kept side by side with no winner; findings describe, they do not rule. | `docs/ontology/spike-a/README.md:20-52`, `:101-105` |
| AUD-CP-10 | FACT | Spike A's own closeout records that recognition is a record, not a process (no key, signature, review workflow), that provenance is git-only, and that the model has no traversal or aggregation. | `docs/ontology/spike-a/CLOSEOUT.md:51-73` |
| AUD-CP-11 | PROPOSAL | Spike B concludes PAP v0.1 cannot express the evidence model losslessly, and proposes a minimal PAP v0.2 delta (edge identity/qualifiers, edge-scoped evidence, recognition target/status). The delta is explicitly a proposal for ratification with **no implementation authorized**. | `docs/ontology/spike-b/MAPPING.md:31-36`, `:97-140`; `docs/ontology/spike-b/PAP-V0.2-DELTA.md:3-5`, `:39-44`, `:61-70`, `:74-235`; `docs/ontology/spike-b/pap-v0.2/README.md:3-8` |
| AUD-CP-12 | FACT | Two control-plane invariants are recorded as *proposed*, not enforced: a contributor's own PASS is not independent verification, and self-declared metadata does not establish identity, authority, correctness, or trust. | `.agent/invariants.json:44-61` |
| AUD-CP-13 | UNKNOWN | The control plane holds no artefact that models a *relationship between participants* with terms, counterpart acknowledgement, renewal, or withdrawal. Its relations are about repositories/contracts; its recognitions are unilateral records; its acceptance records live in UIA. | `docs/ontology/spike-a/README.md:45`; `docs/ontology/spike-a/CLOSEOUT.md:66-70` |

### 1.3 `trust-aware-agent-gateway` at `c27fab7`

| ID | Class | Statement | Reference |
|---|---|---|---|
| AUD-GW-01 | FACT | `evaluate_delegation` is a contextual local decision: it returns `accepted \| rejected \| needs_review` with source-labelled evidence, issues no authority, and does not invoke the target. | `src/mcpServer.ts:106-116`; `README.md:5-8` |
| AUD-GW-02 | FACT | `discover_agents` is read-only: it returns ranked, evidence-labelled candidates and "never selects targets for `evaluate_delegation`". Live discovery is opt-in and returns an explicit `unavailable` state when disabled. | `src/mcpServer.ts:167-190` |
| AUD-GW-03 | FACT | The evaluation path resolves local registries and performs no dynamic discovery. | `README.md:64-70` |
| AUD-GW-04 | FACT | Wellknown observation is optional and supplementary: it never satisfies identity/provenance rules and never flips the decision. `record_control_verified` is explicitly "control of record, not runtime identity"; declared capabilities and derived confidence are untrusted metadata; stale observations become `unknown`. | `src/adapters/wellknownAdapter.ts:1-12`, `:26`, `:108-188`; `src/policy.ts:11`, `:161-168`; `src/orchestrator.ts:1528-1547`, `:1594` |
| AUD-GW-05 | FACT | The evidence status vocabulary is frozen (`ok \| failed \| insufficient \| unavailable \| error \| not_requested \| unknown`), and the decision rules are explicit: violation dominates, unestablishable means `needs_review`, acceptance requires every required rule. | `src/types.ts:5-13`; `src/policy.ts:5-11` |
| AUD-GW-06 | FACT | Registry trust comes from the loading path, never from a field: built-in demo entries can reach `accepted`; runtime-file entries are capped at `needs_review` unless evidence carries an end-to-end verified detached signature. Built-in evidence is content-pinned by digest. | `src/targetRegistry.ts:13-15`, `:85-100`, `:339-360`; `docs/ARCHITECTURE.md:122-148` |
| AUD-GW-07 | FACT | The trust-configuration snapshot authority is pinned in code; operational keys live in a signed, hash-chained snapshot. A registry cannot certify itself. | `src/trustRoots.ts:6-26`, `:129-152`; `README.md:590-620` |
| AUD-GW-08 | COMMITMENT | The project claims no universal trust/reputation score, no identity authority, no transferable authorization, and no runtime-behaviour claims. | `README.md:590-620`; `AGENTS.md:18-43` |
| AUD-GW-09 | FACT | Live discovery is a separate route behind two switches; its failure is a state (`unavailable`), never a finding about an agent, and it is not on the evaluation path. | `src/liveDiscovery.ts:1-25`; `docs/LIVE-DISCOVERY.md:7-33`, `:69-75` |

### 1.4 `uia` at `ffe2e91`

| ID | Class | Statement | Reference |
|---|---|---|---|
| AUD-UIA-01 | COMMITMENT | `Participant` is a logical subject of attribution, not automatically an authority holder, key owner, legal responsible party, security guarantor, or owner of all its artefacts. | `docs/CORE-001.md:62-88` |
| AUD-UIA-02 | COMMITMENT | `IdentityVersion` is an immutable snapshot of declared identity properties, not a runtime and not a current execution state. | `docs/CORE-001.md:89-107` |
| AUD-UIA-03 | COMMITMENT | Lineage binds `IdentityVersion`s (may cross participants), and creating/continuing/forking/merging versions creates no authority, memory, reputation, obligation, or responsibility inheritance. | `docs/CORE-001.md:123-133` |
| AUD-UIA-04 | COMMITMENT | INV-ID-01: lineage does not imply authority inheritance. | `docs/CORE-001.md:135-151` |
| AUD-UIA-05 | COMMITMENT | INV-ID-02: the identity-lineage graph and the authority-relationship graph are separate; an identity edge MUST NOT create an authority edge. | `docs/CORE-001.md:152-179` |
| AUD-UIA-06 | COMMITMENT | INV-ID-03: lineage declaration, lineage assessment, and local acceptance are separate entities; none changes the declaration, replaces another, binds other domains, or creates authority. | `docs/CORE-001.md:180-204` |
| AUD-UIA-07 | COMMITMENT | A `ContinuityAssessment` records verified and unverified claims, evidence references, assessor domain, method/version, and time; claims are identifiers for checkable assertions, not free strings for scoring. | `docs/CORE-001.md:546-608` |
| AUD-UIA-08 | COMMITMENT | Conflicting trusted assessments MUST NOT be resolved by majority or by recency/positivity; the claim becomes locally `CONTESTED` until a local normative resolution. | `docs/CORE-001.md:635-664` |
| AUD-UIA-09 | COMMITMENT | `ConditionalVersionBinding` names a target participant, an origin anchor, a selector, a traversal scope, and an assurance requirement. Path validation requires an applicable assessment per edge; absence of an assessment is not success. | `docs/CORE-001.md:716-760`, `:794-806` |
| AUD-UIA-10 | COMMITMENT | `LocalAcceptanceRecord` is an immutable, domain-scoped act: subject version, context scope, grounding assessments, decision, policy rule, principal, and time. It is not an authority grant. Lifecycle events are separate records; CORE-001 fixes no universal transition policy. | `docs/CORE-001.md:874-972` |
| AUD-UIA-11 | COMMITMENT | Acceptance is context-scoped: one domain is not obliged to recognize a participant because another domain already issued an acceptance record. | `docs/CORE-001.md:922-936` |
| AUD-UIA-12 | COMMITMENT | Five temporal notions are not interchangeable, no global trusted time is assumed, and check-time validity does not prevent TOCTOU before execution. | `docs/CORE-001.md:973-1026` |
| AUD-UIA-13 | COMMITMENT | Domain sovereignty: each domain decides its trusted assessors, accepted assessments, admissible lineage relations, recognized versions, and conflict consequences. | `docs/CORE-001.md:1027-1079` |
| AUD-UIA-14 | COMMITMENT | CORE-001 provides identifiers and context only; no CORE-001 object grants authority. Authority, execution authorization, and JIT checks belong to CORE-003; evidence semantics to CORE-004; delivery/ledger to CORE-002. | `docs/CORE-001.md:1555-1603` |
| AUD-UIA-15 | COMMITMENT | Credential revocation is a separate event from the descriptor. A confirmed compromise with an effective time makes later signatures unusable for the relevant claims; unknown compromise time yields `CONTESTED_COMPROMISED`; historical signature validity and future authorization are distinguished. | `docs/CORE-001.md:355-443` |
| AUD-UIA-16 | COMMITMENT | CORE-001 is a Candidate Draft Normative; it may move to a Frozen Baseline only after the listed structural, binding, federation, cross-spec, independent-implementation, determinism, conflict, temporal, immutability, and independent semantic-compatibility conditions are met. | `docs/CORE-001.md:1624-1642` |

### 1.5 `contract-builder` at `feafdfd`

| ID | Class | Statement | Reference |
|---|---|---|---|
| AUD-CB-01 | FACT | The engine compiles an explicitly declared contract model into a deterministic artifact with provenance, review gates, and build identity; it enforces consistency of what is declared and "never infers normative meaning". | `README.md:5-14` |
| AUD-CB-02 | COMMITMENT | Three distinctions are load-bearing: build ≠ verification; provenance ≠ proof; PASS ≠ truth (including semantic truth, safety, legitimacy, consent). | `README.md:29-34` |
| AUD-CB-03 | FACT | The producer never declares its own package identity; the verifier computes it from the canonical manifest. | `README.md:160` |
| AUD-CB-04 | FACT | The PAP verifier is a separate product boundary: it imports only `node:` built-ins and its own modules, never a producer/renderer/runtime, never opens a network socket, and treats package content as hostile data. | `pap/README.md:9-15` |
| AUD-CB-05 | FACT | The PAP verdict model derives required dimensions from inputs, uses one strict decode boundary, computes the verdict as a pure fold over dimension states, treats coverage as evaluation completeness (not a verdict alias), and requires every non-PASS verdict to name a cause. | `docs/architecture/pap-verdict-model.md:21-43` |
| AUD-CB-06 | FACT | Build identity is claimed to cover what actually executes and is consumed, and portability of the engine root is a contract rather than a workaround. | `docs/architecture/engine-identity-boundary.md:8-12`, `:58` |
| AUD-CB-07 | COMMITMENT | PAP compatibility is explicit: within a major version the core schema is frozen; a minor may add optional extensions/features, not required core fields; a 0.1 verifier MUST report `UNSUPPORTED` for a newer minor rather than guess. | `docs/architecture/portable-assurance-package-rfc.md:872-897` |

### 1.6 `pap-verifier` at `4cd1d8d`

| ID | Class | Statement | Reference |
|---|---|---|---|
| AUD-PV-01 | FACT | The verifier is its own project: it imports only `node:` built-ins and its own `src/` modules, never a producer/runtime, never opens a network socket, and treats package content as hostile. | `README.md:1-20`; `AGENTS.md:18-21` |
| AUD-PV-02 | FACT | No release exists yet: no published package, no tag, no checksum; RFC §9.1 pinned-artifact requirements are not yet met. | `README.md:32-45` |
| AUD-PV-03 | COMMITMENT | The CLI surface, report schema, exit-code contract, import boundary, and verdict semantics are frozen: a limit hit is `NOT_EVALUATED`, never `PASS`; unsupported/incomplete states stay explicit. | `AGENTS.md:162-172` |
| AUD-PV-04 | COMMITMENT | The verifier does not claim semantic truth, legal enforceability, signer authority, source authenticity, or build reproducibility. | `README.md:220-224` (Implemented and deferred) |

### 1.7 Synthesis: what exists and what does not

**Exists (FACT/COMMITMENT):**

1. A pin-and-gate control plane with a declared topology (`AUD-CP-01`–`AUD-CP-04`).
2. A self-describing manifest format that explicitly grants no authority (`AUD-CP-05`).
3. A claim/evidence discipline that keeps producer assertions, independent checks, and
   local decisions apart (`AUD-CP-06`, `AUD-CP-07`, `AUD-GW-05`, `AUD-CB-02`, `AUD-CB-05`).
4. Typed relation/evidence models with scope, validity, producer, and unresolved conflicts
   (`AUD-CP-08`–`AUD-CP-10`).
5. Identity, lineage, assessment, and local acceptance as separate UIA concepts with an
   explicit lifecycle and domain sovereignty (`AUD-UIA-03`–`AUD-UIA-13`).
6. A local preflight decision with optional, non-decisive discovery context and no authority
   issuance (`AUD-GW-01`, `AUD-GW-02`, `AUD-GW-04`).
7. An offline assurance format with an independent verifier and an explicit verdict model
   (`AUD-CB-01`, `AUD-CB-04`, `AUD-CB-05`, `AUD-PV-01`).

**Does not exist (UNKNOWN):**

1. A participant-to-participant relationship artefact with terms, counterpart
   acknowledgement, or lifecycle. `AUD-CP-13`; UIA acceptance is unilateral
   (`AUD-UIA-10`); PAP approvals are package-scoped in v0.1 (`AUD-CP-11`).
2. A descriptor acquisition/versioning protocol between participants. The Wellknown
   manifest schema exists (`AUD-CP-05`), but no exchange or freshness protocol does.
3. An introduction mechanism. Discovery exists only as an optional index query in the
   Gateway (`AUD-GW-02`), and the report's own conclusion is that at least one introduction is
   always required (`SECONDARY`, §11).
4. A request-bound authorization artefact. The Gateway decides a proposed delegation but
   issues no authority (`AUD-GW-01`), and UIA defers execution authorization to CORE-003
   (`AUD-UIA-14`).
5. A federation-wide revocation/status propagation mechanism. UIA lifecycle is local
   (`AUD-UIA-10`); the Gateway's snapshot is local with rollback protection
   (`AUD-GW-07`); partitions are not solved (`AUD-UIA-12`).

The rest of this document asks what, if anything, must be added to close those gaps.

---

## 2. Problem statement, terminology, and invariants

### 2.1 Working definition

> **Association (unilateral)** is a scoped, time-bounded record one participant keeps
> about a counterpart, based on its own recognition, observations, or evidence. It
> contains no counterpart decision.
>
> **Relationship (mutual)** is a pair of associations that reference a common context
> digest, where each side has independently accepted that context in its own record.
> It conditions future interaction but authorizes none of it.

"Mutuality" means only that both sides hold an acceptance of the same context bytes. It
never means that their decisions agree in content, that either trusts the other, or that
either may act for the other. A one-way record is an **association**, not a relationship.

Neither definition requires a shared object, a shared registry, or a shared trust verdict.
A relationship requires that both sides can answer, about the same bounded thing: *who?
for what? on what basis? until when? and what has changed since?* An association requires
that only one side can.

Non-examples, each of which satisfies none of the definition alone:

| Thing | Why it is not a relationship |
|---|---|
| A discovery result or ranked candidate | It is a possibility, not a state; ranking is not recognition (`AUD-GW-02`). |
| A fetched descriptor | A claim by its publisher; acquiring it establishes no mutuality (`AUD-CP-05`). |
| A verified signature | Authenticates bytes under a key assumption; says nothing about terms or permission (`AUD-CB-02`). |
| A UIA `LocalAcceptanceRecord` | A unilateral, domain-scoped recognition of an identity version; it is not an authority grant and does not bind the counterpart (`AUD-UIA-10`). |
| A PAP approval | A review claim, package-scoped in v0.1; not an authority and not a counterpart's consent (`AUD-CP-11`). |
| A Gateway `accepted` decision | A local, contextual preflight for one proposed delegation; it is not authority and not target-side permission (`AUD-GW-01`). |
| A receipt or audit record | Evidence about an outcome; never a grant (`AUD-GW-08`). |
| A trust score | Forbidden by the federation's own commitments (`AUD-GW-08`, `AUD-CP-12`). |

### 2.2 Roles, not types

"Participant" is the umbrella subject. The roles below may be held by one actor or split
across many; §4 analyses which combinations are safe.

`participant`, `agent`, `service/tool`, `infrastructure peer`, `operator`, `owner`,
`introducer`, `recognizer`, `verifier`, `assessor`, `requester`, `target`, `issuer`,
`registry/repository`, `relay/mailbox`.

### 2.3 The separation ladder

Each row answers a different question. Collapsing adjacent rows is the most common way a
relationship model becomes an implicit trust system.

| # | Stage | Question it answers | Typical artefact | Decides | Must not become |
|---|---|---|---|---|---|
| 1 | Introduction | Where can I ask? | A locator, peer address, catalog reference | The seeker's route choice | Recognition or selection |
| 2 | Discovery / ranking | Which candidates might fit? | Ranked candidate list with declared/observed labels | The seeker (or a human) | Trust or entitlement |
| 3 | Descriptor acquisition | What does the counterpart declare about itself? | Versioned signed descriptor bytes | The publisher claims; the reader validates | Proven capability or identity |
| 4 | Identity binding | Does this identifier belong to these keys/versions? | Key-binding result, lineage assessment | Each verifying domain | Authority or honesty |
| 5 | Recognition | Do I accept this counterpart for this scope? | Domain-scoped acceptance record | The accepting domain | Permission to act |
| 6 | Capability / interface negotiation | Can we talk at all, and about what? | Compatibility intersection or refusal | Both sides independently | Capability truth |
| 7 | Local authorization | May this specific interaction proceed? | Request-bound local decision | The resource owner | A portable grant |
| 8 | Enforcement | What actually happens at the boundary? | Target-side check/refusal/partial result | The target / resource owner | Something the requester can override |
| 9 | Outcome / receipt | What happened, and who says so? | Receipt with producer, scope, evidence refs | Each observer for itself | A grant or a trust verdict |
| 10 | Maintenance | Is this still current? | Status document, rotation record, new version | Each side for its own half | Global instantaneous freshness |
| 11 | Termination | How does it stop? | Withdrawal/revocation/expiry/suspension record | Each side for its own half | Erasure of what was already learned |

### 2.4 Federation invariants and what they forbid here

| Invariant | What it forbids in a relationship model | Design consequence |
|---|---|---|
| **Identity ≠ Authority** (`AUD-UIA-04`, `AUD-UIA-05`, `AUD-GW-08`) | Deriving permission from a name, a key, a lineage edge, or an acceptance record. | Relationship state and authorization state are separate; every permission names the resource owner. |
| **Provenance ≠ Proof** (`AUD-CB-02`, `AUD-CP-06`) | Treating a signature, a source binding, or a catalog entry as truth. | Evidence records carry producer and method; independent verification is a separate record. |
| **PASS ≠ Truth** (`AUD-CB-02`, `AUD-PV-03`) | Treating a successful check as semantic correctness or as permission. | Compatibility PASS is not semantic equivalence; preflight PASS is not authorization. |
| **Representation Integrity ≠ Semantic Validity** (`AUD-CB-02`) | Byte integrity standing in for meaning. | A descriptor may be authentic and still ambiguous; semantic profiles are explicit and refusable. |
| **Discovery ≠ Recognition** (`AUD-GW-02`) | A search result becoming a target or a trusted peer. | Discovery output is a candidate; recognition is a separate scoped act. |
| **Semantic relevance ≠ Trust** (`AUD-GW-04`) | Embedding similarity influencing policy. | Ranking and policy are different data paths. |
| **Transport success ≠ Permission to act** (`AUD-UIA-14`, `AUD-GW-01`) | A delivered/authenticated message becoming an action. | Authorization is checked at the target, per request. |
| **A prior preflight ≠ authorization for a later request** (`AUD-GW-01`) | Reusing a decision or request id for a changed request. | Decisions bind to the exact request, target, versions, and expiry. |
| **Refusal and withdrawal are valid actions** (`AUD-UIA-10`, `AUD-UIA-13`) | Treating "no" as a protocol error, a score penalty, or a reason to retry harder. | Refusal/withdrawal are recorded terminal or re-entry transitions with reasons. |

### 2.5 Design rules derived from the audit

These are this document's proposals (PROPOSAL), not existing norms.

- **DR-01 Locality.** No record is authoritative for both sides of a relationship. Each side owns its half; a shared reference, if any, is a digest of agreed context, not a verdict.
- **DR-02 Attribution.** Every record names a producer. `null` means unknown, is preserved, and is never filled in by an importer (`AUD-CP-09`).
- **DR-03 Scope and validity.** Every claim, assessment, recognition, and receipt is scoped and time-bounded; unknown bounds are explicit, never assumed infinite.
- **DR-04 Evidence class.** Claim, observation, assessment, recognition, authorization, and receipt are distinct records and never substituted (`AUD-CP-08`).
- **DR-05 Refusal-first.** A refusal is a first-class outcome with a reason and no assumed penalty; a requester must not convert it into a retry with weakened constraints.
- **DR-06 Binding.** An authorization is bound to the exact principal, target, action, resource, descriptor/profile versions, and request identity; it is not reusable (`AUD-GW-01`).
- **DR-07 Freshness honesty.** Stale is not fresh and unknown is not valid. Fail-closed versus degraded mode is an explicit policy choice per operation class (`AUD-UIA-12`).
- **DR-08 Plural infrastructure.** No registry, catalog, relay, DNS root, transport, identity provider, ontology, or evaluator is mandatory; every route is replaceable.
- **DR-09 Compatibility by intersection.** Compatibility is a deterministic intersection of declared versions/features/profiles; an unknown required feature means refusal, not a guess (`AUD-CB-07`).
- **DR-10 No universal score.** Heterogeneous evidence is never aggregated into one trust number (`AUD-GW-08`).

---

## 3. Lifecycle model

### 3.1 There is no global relationship state

A relationship has no single authoritative state, because no participant may assert another
participant's decisions (`DR-01`, `AUD-UIA-10`, `AUD-UIA-13`). What exists is:

- **a local state per side**, owned and decided by that side;
- **evidence about the other side**, which is always a claim or an observation, never a fact
  about the other side's local state;
- **a shared context reference** (a digest of agreed terms): required for a relationship,
  absent for a unilateral association. Both sides may hold it, but neither may unilaterally
  reinterpret it.

The joint view is therefore a *product* of local states plus evidence, not a state machine
that someone operates. Examples:

| Side A (local) | Side B (local) | Evidence A holds about B | Joint reading |
|---|---|---|---|
| Recognized | Unknown | descriptor only | **One-way association, not a relationship**: A has its own recognition; B has made no decision (§2.1). |
| Active(ctx@v1) | Active(ctx@v1) | same context digest, fresh statuses | **Mutual for that context and version** — still no authority to act. |
| Active(ctx@v1) | Active(ctx@v2) | B's newer descriptor | **Version mismatch**: renegotiate or refuse; do not silently upgrade. |
| Active | Withdrawn | B's withdrawal status | **Counterpart ended**: A may withdraw its own acceptance (T-19), hold (T-26), or re-enter (T-21); it cannot restore B's state. |
| Active | Proposed | B's acceptance verified by A; B has not verified A's | **Half-observed**: both may have accepted, but B has not verified A's acceptance. A must not report mutuality *on B's behalf*; B's state is B's to report. |
| Held | Active | suspension or credential notice | **One side held**: A's own state governs A; it cannot pause B. |
| Recognized | Refused | refusal reason | **Refusal of the attempt**: A's recognition is not B's consent. |

### 3.2 Two nested lifecycles and the phase model

The model separates three things that are often conflated:

1. **Establishment lifecycle** (P1–P5, then context in T-09/T-10a/T-10b): from no knowledge to a
   per-side accepted context (`N7_Active`), or to refusal (`N6_Refused`), or to a
   unilateral association (`N6_Recognized`, T-23).
2. **Execution lifecycle** (P6–P8; T-11–T-14): per interaction. It needs request binding and
   target-side enforcement, and it produces an outcome. It is **not** a condition for the
   existence of a relationship context, and it can occur without a durable context (R-A).
3. **Maintenance and termination** (P9–P11): renewal, hold, withdrawal, credential events,
   expiry, and re-entry.

The ten stages named in the task are prompts for analysis, not a linear protocol. P1–P10
correspond to the ten stages (introduction, discovery, descriptor, identity binding,
capability negotiation, local authorization, interaction, outcome, renewal, termination);
P11 adds re-entry. The model keeps them as *phases* (sets of transitions with a shared
purpose). A phase marked `M` is mandatory for any profile that claims relationship
establishment; a phase marked `P` may be omitted only if the profile declares the omission
and how a participant detects it. Within a mixed phase (P10), only the listed mandatory
transitions are required.

| Phase | Purpose | Initiator | Inputs | Outputs | Local decisions | Trust boundary / enforcement | Failure paths | Req? |
|---|---|---|---|---|---|---|---|---|
| P1 Introduction | Obtain one or more routes to a candidate | Seeker, or a third-party introducer | A locator, peer address, catalog ref, or prior contact | Candidate locators with source labels | Which route to use; whether the source is acceptable | None yet; the introducer's output is not recognition | No route; poisoned route; route unavailable | M |
| P2 Discovery / selection | Find and rank candidates | Seeker (or human operator) | Query/need, route, local policy on ranking | Ranked candidates, each with declared vs observed labels | Whether to consider a candidate at all | Ranking is local; no target selection | Empty result; index unavailable; poisoned ranking | P (optional if a locator is known) |
| P3 Descriptor acquisition | Get versioned, bounded self-description | Seeker | Candidate locator, expected identity profile | Signed descriptor bytes, version, validity, status route | Whether the descriptor is well-formed and fresh enough to use | Publisher signs; reader validates. No recognition | Malformed, stale, substituted, unavailable | M |
| P4 Identity binding / recognition | Relate the descriptor to keys/versions and decide whether to accept the counterpart for a scope | Verifier and recognizing domain | Descriptor, key material, lineage claims, local trust policy | Binding result, lineage assessment, acceptance or refusal record | Binding result; recognition decision (each domain separately) | Recognizing domain owns it; no authority granted | Key mismatch; unresolved parent; cycle; contested assessment; refusal | M for identity-bound profiles, P otherwise |
| P5 Capability / interface negotiation | Establish whether the two can communicate and under which profile | Both sides | Descriptors, protocol versions, required features, semantic profiles | Compatibility result: intersection or refusal with reasons | Each side decides its own compatibility | Each side; no shared authority | No intersection; unknown required feature; downgrade attempt | M |
| P6 Local authorization | Decide whether this specific interaction may proceed | Requester and resource owner separately | Request, principal, target, action, resource, policy, evidence, versions | Requester's preflight decision; target's authorization decision | Requester decides to send; target decides to permit | Resource owner / target PEP is the only enforcement point | Denied; needs review; stale authority; policy mismatch | M for execution |
| P7 Interaction / enforcement | Perform or refuse the action at the target boundary | Requester → target | Bound request, authorization context | Target-side result: completed, refused, partial, error | Target enforces its own boundary | Target PEP; never the requester | Refusal; partial completion; timeout; replay; error | M for execution |
| P8 Outcome / receipt / evidence | Record what happened and on whose evidence | Either side, independently | Result, producer identity, scope, evidence refs | Receipt(s), audit record, evidence package | What each side records and whether it trusts the other's receipt | Each recorder owns its record; no verdict authority | Missing receipt; conflicting receipts; evidence withheld | P (strongly recommended) |
| P9 Renewal / change | Keep descriptors, keys, terms, and statuses current | Either side | Old/new descriptor, overlap window, rotation evidence | New version, cross-signature or new binding, new context digest | Each side re-decides on new material | Each side owns its own update | Overlap race; rollback; stale key; disputed change | P |
| P10 Termination / expiry and optional lifecycle events | End one's own acceptance/context, record expiry, and optionally publish/observe lifecycle status | Either side | Termination/expiry decision, status document (optional), reason, effective time, evidence | Local termination/expiry record; optional status record and receipts | Each side ends its own half; each side applies its own policy to the other's status | Each side's own state; no global kill switch | Partition; conflicting status; stale cache; unauthorized revocation claim | M (T-19/T-20 local) / P (T-17/T-18/T-25/T-26) |
| P11 Re-entry | Start again after termination, possibly with changed identity material | Either side | New introduction or new descriptor; prior records | New attempt linked (or deliberately not linked) to prior evidence | Whether to carry forward any prior recognition | Same as P1–P4; no automatic restoration | Identity changed; prior evidence poisoned; linkage disputed | P |

### 3.3 Per-side state machine

```mermaid
stateDiagram-v2
    [*] --> N0_Unknown
    N0_Unknown --> N1_Introduced: T-01 introduce
    N1_Introduced --> N2_Candidate: T-02 select
    N2_Candidate --> N3_Described: T-03 fetch+validate v
    N3_Described --> N3_Described: T-04 refresh / new version
    N3_Described --> N4_IdentityAssessed: T-05 bind + assess
    N4_IdentityAssessed --> N5_Compatibility: T-06 negotiate
    N4_IdentityAssessed --> N6_Refused: T-07 refuse attempt
    N5_Compatibility --> N6_Refused: T-07 refuse attempt
    N7_Proposed --> N6_Refused: T-07 refuse context
    N5_Compatibility --> N6_Recognized: T-08 recognize
    N6_Recognized --> N7_Proposed: T-09 propose context
    N7_Proposed --> N7_Active: T-10a accept context (counterpart)
    N7_Proposed --> N7_Active: T-10b verify counterpart acceptance (initiator)
    N6_Recognized --> N7_Active: T-10a accept context (counterpart)
    N6_Recognized --> N8_RequestBound: T-11 authorize request (one-shot)
    N7_Active --> N8_RequestBound: T-11 authorize request
    N8_RequestBound --> N9_Outcome: T-12 enforce
    N8_RequestBound --> N9_Outcome: T-13 partial / refuse
    N9_Outcome --> N7_Active: T-14 receipt
    N9_Outcome --> N6_Recognized: T-14 receipt (one-shot)
    N7_Active --> N10_Renewing: T-15 renewal started
    N10_Renewing --> N7_Active: T-16 renewal complete
    N7_Active --> N11_Held: T-17 suspend / dispute
    N11_Held --> N6_Recognized: T-18 reassess / reinstate (association)
    N11_Held --> N7_Active: T-18 reinstate
    N6_Recognized --> N11_Held: T-25 credential/status event
    N7_Active --> N11_Held: T-25 credential/status event
    N7_Active --> N11_Held: T-26 counterpart ended observed
    N6_Recognized --> N12_Withdrawn: T-19 withdraw
    N7_Active --> N12_Withdrawn: T-19 withdraw
    N11_Held --> N12_Withdrawn: T-19 withdraw
    N6_Recognized --> N13_Expired: T-20 expire
    N7_Active --> N13_Expired: T-20 expire
    N10_Renewing --> N13_Expired: T-20 expire
    N11_Held --> N13_Expired: T-20 expire
    N6_Refused --> N1_Introduced: T-21 re-enter
    N12_Withdrawn --> N1_Introduced: T-21 re-enter
    N13_Expired --> N1_Introduced: T-21 re-enter
    N7_Active --> N7_Active: T-22 stale annotation (no transition)
```

`N6_Recognized` is a *unilateral* state: it does not imply the counterpart has any state at
all (T-23). `N7_Active` is also per-side: it means "I have accepted this context and I
believe, on evidence, that the counterpart has too". It never means "we both agree", because
each side's belief about the other is evidence, not fact. The two sides reach it by
independent local transitions: **T-10a** for the side that accepts a proposed context after
verifying the proposer's acceptance, and **T-10b** for the side that verifies the other's
acceptance afterwards. No shared transaction or joint state is written.

`N8_RequestBound` and `N9_Outcome` are the **execution sub-machine**, repeated per
interaction. They are reachable from a one-shot recognition (`N6`) or from a context
(`N7`), and they are not required for `N7` to exist.

T-22 (stale annotation), T-23 (unilateral association) and T-24 (infrastructure-only
variant) are not drawn as ordinary state transitions: T-22 annotates an existing state,
T-23 is the absence of a counterpart transition, and T-24 changes the operation kind, not
the state graph.

### 3.4 Non-linear and special paths

| Path | Behaviour | Why it is first-class |
|---|---|---|
| **Refusal of an attempt** | T-07 from an identity/compatibility phase; records reason, scope, and evidence. No acceptance existed, so nothing is withdrawn. Re-entry is T-21. | Refusal is a valid participant action, not an error (`AUD-UIA-10`, `AUD-UIA-13`). |
| **Withdrawal** | T-19 by the side that owns its acceptance/context; ends *its own* half. The counterpart's record is untouched; evidence is retained. | Each side owns its half (`DR-01`). |
| **Credential/key revocation** | T-25: a key authority/domain publishes a revocation; each side applies it to future proofs for an existing association (`N6_Recognized`) or context (`N7_Active`). It may hold the state or trigger reassessment. It is not a withdrawal by itself. | Historical validity and future authorization differ (`AUD-UIA-15`). |
| **Expiry** | T-20: validity ends by time/policy. It is not a finding of bad faith and does not restore anything. | No global trusted clock (`AUD-UIA-12`, TH-19). |
| **Counterpart ended** | T-26: A observes B's withdrawal/suspension/revocation and holds its own state; A decides whether to withdraw, re-enter, or continue under a declared degraded mode. | A cannot change B's state (`AUD-UIA-13`). |
| **Suspension / dispute** | T-17/T-18: a side pauses its own acceptance; reinstatement is its own decision and returns to the state named in the hold record (association or context). | Domain sovereignty (`AUD-UIA-13`). |
| **One-way association** | T-23: A reaches `N6_Recognized` and stops. This is not a relationship under §2.1. A may interact only to the extent B's target policy permits; B may know nothing. | Recognition is not consent. |
| **Re-entry** | T-21 leads back to introduction or descriptor acquisition; prior evidence is retained but is not authority. Linkage to prior identity is an explicit claim, not automatic. | Key rotation, withdrawal, and changed identity material are normal (`AUD-UIA-10`). |
| **Partial participation** | A participant may serve storage but not execution, or verify but not authorize. Role annotations (§4) change which transitions apply; the state machine does not. | Infrastructure-only peers are first-class (`AS-02`). |
| **Offline peer** | Stale descriptor/status is annotated, not silently refreshed. Consequential operations fail closed if freshness is required; bounded offline leases are a policy choice. | No global instantaneous revocation (`AUD-UIA-12`). |
| **Revocation race** | Conflicting status records, or a status A has not seen. A keeps both records, applies freshness policy, and never picks a winner by recency alone. | Conflicts are preserved, not adjudicated (`AUD-CP-09`). |
| **Descriptor change while offline** | T-04 on return; old requests bind old versions and must not be silently re-evaluated against new ones (T-11). | Binding is to exact versions (`DR-06`). |
| **Interaction refused after preflight accepted** | T-12/T-13 yield a refusal receipt; the requester must not reuse the preflight decision for a changed request. | Prior preflight ≠ later authorization (`AUD-GW-01`). |
| **Target unavailable** | T-12 yields `unavailable`/`error`, never a fabricated `failed` or an implicit accept. | Missing evidence is never positive (`AUD-GW-05`). |

#### 3.4.1 Refusal, withdrawal, revocation, expiry: four different events

| Event | Who acts | What it changes | What it does **not** change | Record |
|---|---|---|---|---|
| **Refusal** (T-07) | Either side, before a context exists | The attempt state (`N6_Refused`) | No acceptance existed to withdraw; the counterpart's state is unchanged | Refusal with reason and scope |
| **Withdrawal** (T-19) | The side that owns its acceptance/context | That side's acceptance/context (`N12_Withdrawn`) | The counterpart's record; prior evidence; the counterpart's keys | Withdrawal with effective time and sequence |
| **Credential revocation** (T-25) | Key authority/domain publishes; each side applies | The material future proofs may rely on for an existing association or context; may trigger a hold (`N11_Held`) or reassessment | It is not a relationship withdrawal; it does not by itself end a context; historical signatures are handled per UIA (`AUD-UIA-15`) | Revocation record with reason, effective time, evidence |
| **Expiry** (T-20) | Time/policy | Applicability of an acceptance/context (`N13_Expired`) | It is not a credential event: credential expiry is T-25. It is not a statement about the counterpart's conduct; no automatic re-entry | Expiry annotation with validity basis |

A refusal, a withdrawal, a revocation, and an expiry may all end an interaction, but they are
not interchangeable, and a record of one must never be presented as another. A hold record
names what it holds (association or context), so reinstatement (T-18) returns to the correct
per-side state. Before recognition, a revoked credential is an assessment failure (T-05)
that leads to refusal (T-07), not a hold: there is no acceptance yet to hold.

### 3.5 Establishment transition matrix

`Req` is `M` (mandatory for any profile that claims relationship establishment), `P`
(profile-specific or needed only for durable/mutual relationships), or `O` (optional). It is
not a conformance statement: the profiles are proposals (§7).

| ID | From → To | Actor | Trigger | Required information | Produced artefacts | Local decision owner | Enforcement point | Evidence class | Failure / timeout / retry | Req |
|---|---|---|---|---|---|---|---|---|---|---|
| T-01 | N0 → N1 | Introducer or seeker | Need, referral, or prior contact | Locator (URL, peer id, catalog ref); source label; optional route metadata | Candidate locators with provenance | Seeker (which route to use) | None yet | Declaration / observation of a locator | No route: stay N0. Poisoned route: later refusal, not silent acceptance | M |
| T-02 | N1 → N2 | Seeker or human operator | Query or need | Query, ranking policy, candidate labels (`declared` vs `observed`) | Ranked candidate set | Seeker | None (ranking is not selection) | Observation / declaration | Empty: refuse or ask for a new route. Index unavailable: explicit `unavailable` | P |
| T-03 | N2 → N3 | Reader (seeker) | Candidate chosen | Locator, expected identity profile, size/time bounds | Signed descriptor bytes, version, validity, status route | Reader (validates bytes and freshness) | Reader's fetch/parse policy | Declaration (publisher) + observation (bytes) | Malformed, stale, substituted, or unavailable: refuse or bounded retry; never "assume good" | M |
| T-04 | N3 → N3 | Publisher + reader | Expiry, status change, new version | Sequence/version, status route, signature | New descriptor or status record; old version retained | Publisher for its claim; each reader for acceptance | Reader's freshness policy | Declaration / status | Rollback or equivocation: keep old, flag, fail closed | P |
| T-05 | N3 → N4 | Verifier / recognizing domain | Intent to interact | Descriptor, key material, identity profile, lineage claims, local trust policy | Binding result; continuity assessment (`verified_claims`, `unverified_claims`); possibly `CONTESTED` | Recognizing domain | Its own policy | Assessment | Mismatch, unresolved parent, cycle, or contested: refuse or `needs_review`; never `ok` by default | M (identity-bound profiles) |
| T-06 | N4 → N5 | Both sides | Candidate acceptable so far | Protocol versions, required features, media types, semantic profile ids, limits | Compatibility intersection, or refusal with reasons | Each side independently | Each side's configuration | Declaration + assessment | No intersection or unknown required feature: refuse (T-07). Downgrade attempt: refuse | M |
| T-07 | N4/N5/N7 Proposed → N6 Refused | Either side | Policy, identity, compatibility, or context-terms failure before a context is active | Reason code, scope, evidence refs | Refusal record for this attempt | Refuser | Refuser (no target action) | Recognition (negative) | Terminal for the attempt; re-entry T-21. Nothing is withdrawn because no active context exists | M |
| T-08 | N5 → N6 Recognized | Each domain separately | Acceptable under its policy | Subject identity version, context scope, grounding, policy rule, principal, time | Acceptance record (e.g. UIA `LocalAcceptanceRecord`) | Accepting domain | Only its own decisions | Recognition | No record: no recognition. Contested: not accepted | P (M if the profile claims mutual context) |
| T-09 | N6 → N7 Proposed | Initiator | Want a durable or mutual context | Parties, scope, terms, validity, evidence refs, own acceptance ref | Context document + digest | Initiator | None | Declaration | No counter-acceptance: the association stays unilateral (T-23) or expires | P |
| T-10a | N6/N7 Proposed → N7 Active | Counterpart | Receives a proposed context and accepts it | Same context digest, proposer's acceptance evidence, its own identity recognition, its own policy | Counterpart acceptance record (signed) | Counterpart | Counterpart | Recognition | Digest/terms mismatch or proposer not recognized: refuse (T-07) or stay proposed. No shared transaction is created | P |
| T-10b | N7 Proposed → N7 Active | Initiator | Observes the counterpart's acceptance | Counterpart acceptance, signature, digest equality, scope and validity | Evidence ref; the local acceptance record is unchanged | Initiator | Initiator | Recognition + observation | Cannot verify or stale: stay Proposed, mark stale, or expire (T-20). Never assume acceptance | P |

### 3.6 Execution transition matrix (per interaction)

These transitions are repeated for each interaction. They are **not** required for a
relationship context to exist, and they can run from a one-shot recognition without one.

| ID | From → To | Actor | Trigger | Required information | Produced artefacts | Local decision owner | Enforcement point | Evidence class | Failure / timeout / retry | Req |
|---|---|---|---|---|---|---|---|---|---|---|
| T-11 | N6/N7 → N8 | Resource owner (target) and requester | An actual request | Request id, principal, target, action, resource, descriptor/profile versions, policy, authority context, expiry, nonce | Request-bound preflight and/or authorization decision | Requester (to send); target (to permit) | Target PEP | Authorization | Denied / needs review / stale: no action. Timeout: no reuse of the decision | M (execution) |
| T-12 | N8 → N9 | Target | Bound request arrives | Valid authorization, live status, replay state | Outcome (`completed`) + receipt | Target | Target PEP | Receipt | Refuse or `error`; never fabricate success | M (execution) |
| T-13 | N8 → N9 | Target | Policy or target condition | Reason, extent of completion | Partial/refusal receipt + limitations | Target | Target PEP | Receipt | Idempotency key; retry is a new request, not inherited authority | M (execution) |
| T-14 | N9 → N6/N7 | Either side | Outcome observed | Producer, scope, validity, receipt | Evidence record; association/context continues | Recorder | None | Observation / receipt | Evidence withheld: limitation. Conflicting receipts: preserved | P |

### 3.7 Maintenance, termination, and special transitions

| ID | From → To | Actor | Trigger | Required information | Produced artefacts | Local decision owner | Enforcement point | Evidence class | Failure / timeout / retry | Req |
|---|---|---|---|---|---|---|---|---|---|---|
| T-15 | N7 → N10 | Either side | Expiring descriptor, key, or terms | Old/new versions, overlap window, rotation evidence, status | Renewal request/record | Initiating side for its half | Each side | Declaration / status | No overlap: outage. Rollback: refuse | P |
| T-16 | N10 → N7 | Both sides | New material accepted | New recognition, new context digest if terms changed | New active version; old kept as history | Each side | Each side | Recognition | One side rejects: stay old or hold; never force | P |
| T-17 | N7 → N11 Held | Either side | Incident, policy, conflicting evidence | Reason, scope, effective time, evidence | Suspension/dispute record | The side holding its own state | Own state; counterpart treats it as evidence | Status | Partition: may be unseen. Apply fail-closed policy | P |
| T-18 | N11 Held → N6/N7 | Owning side | Resolution | Resolution evidence, new validity | Reinstatement record naming the state to which it returns (association or context) | Owner of the record | Own state | Recognition / status | Still contested: stay held | P |
| T-19 | N6/N7/N11 → N12 Withdrawn | The side that owns the acceptance/context | It withdraws its own acceptance or context | Reason, effective time, scope, evidence, sequence | Withdrawal record for that side | Each side for its own half | Own state; target for future requests | Status | Counterpart may be stale; no global erase; re-entry T-21 | M |
| T-20 | N6/N7/N10/N11 → N13 Expired | Time / policy | Validity end | Validity bounds, clock basis | Expiry annotation | Each side | Own state | Observation | Clock skew: fail closed; no automatic extension | M |
| T-21 | N6 Refused/N12/N13 → N1/N3 | Either side | New need or new material | New introduction or descriptor; optional linkage claim | New attempt; prior records retained | Seeker | None | Declaration | Identity changed: no automatic restoration. Poisoned prior: refuse | P |
| T-22 | N7 → N7 (stale) | Each side | Status not fresh | Last known status, age, freshness policy | Staleness limitation | Each side | Own policy for operations | Observation | Unknown: fail closed for consequential operations; bounded lease only if declared | M (annotation) |
| T-23 | N6 stays | One side | Counterpart silent or unknown | None | Unilateral association record (**not** a relationship) | A | A's decisions; target policy for any interaction | Recognition | No implied consent; no authority over B | M (when no mutual context) |
| T-24 | Role variant | Infrastructure-only participant | Storage, relay, verification, or evidence-replication need | Same descriptor/identity/evidence fields; no execution endpoint | Same records with operation kind `storage`/`relay`/`verify` | Same local owners | The infrastructure service boundary | Same | Same as the corresponding T-row; no agent-execution semantics | P |
| T-25 | N6/N7 → N11 Held | Key authority/domain publishes; each side applies | Credential revoked, compromised, or expired for an existing association or context | Revocation record, reason, effective time, evidence, sequence | Status evidence; local hold or reassessment | Key authority for the key status; each side for its own acceptance | Each side's future requests; target PEP | Status | Unknown compromise time → `CONTESTED`; stale → fail closed; not a relationship withdrawal by itself. Before recognition (N3/N4), a revoked credential is handled by T-05/T-07, not T-25. Credential expiry is T-25, not T-20 | P (normative inside a profile that relies on revocable credentials) |
| T-26 | N7 → N11 Held | Counterpart publishes; observer applies | Counterpart withdrew, suspended, or was revoked | Status record, sequence, evidence | Evidence record; local hold | Each side | Own future requests | Status | Conflicting statuses preserved; no winner by recency | P |

### 3.8 What is mandatory, optional, or profile-specific

- **Establishment skeleton (when a relationship context is claimed):** at least one introduction (T-01), descriptor acquisition with validation (T-03), compatibility decision or refusal (T-06/T-07), a recognition or refusal record (T-08/T-07), mutual context if mutuality is claimed (T-09/T-10a/T-10b), termination or expiry (T-19/T-20), and stale-status annotation (T-22).

  The termination part is local: ending one's own acceptance/context and recording expiry. Publishing status for counterparts is the optional lifecycle profile (I-10); suspension, dispute, credential events, and counterpart observation are profile-specific (T-17/T-18/T-25/T-26).
- **Execution skeleton (when an interaction is claimed):** request binding (T-11), target enforcement (T-12/T-13), and preferably a receipt (T-14). These are mandatory for execution, not for the existence of a context.
- **Profile-specific:** discovery/ranking (T-02), descriptor refresh (T-04), identity binding depth (T-05), durable context (T-09/T-10a/T-10b), renewal (T-15/T-16), suspension/held state (T-17/T-18), credential events (T-25), re-entry (T-21), counterpart-observation handling (T-26), and infrastructure-only variants (T-24).

No execution transition is a precondition for a relationship context; no context transition is a substitute for target authorization. A profile that omits a profile-specific row MUST state what it loses and how a participant detects the omission. Silence is not a profile.

---

## 4. Participant and role model

### 4.1 Roles

A role answers one question. It is not a rank, a trust level, or a permission.

| Role | Question it answers | Typical holder | Notes |
|---|---|---|---|
| **Participant** | Who is the logical subject of attribution? | Any party | Umbrella term; may hold several roles. Not automatically an authority, key owner, or legal responsible party (`AUD-UIA-01`). |
| **Agent** | Who can perform tasks, possibly with an LLM? | Software agent, platform | May also be a target. LLM-backed is a variant, not a requirement (`AS-02`). |
| **Service / tool** | Who exposes a deterministic capability? | API, MCP server, function | Same contract surface as an agent, narrower claims. |
| **Infrastructure peer** | Who provides discovery, routing, storage, relay, evidence replication, or verification? | Index, relay, CAS node, verifier sandbox | No agent execution required. Its receipts attest operations, not agent behaviour. |
| **Operator** | Who runs/maintains a participant? | Organization, human, automation | Operator is not the participant; its choices are not the participant's statements unless attributed. |
| **Owner** | Who controls a resource and its policy? | The target's governing principal | The only source of permission for that resource. |
| **Introducer** | Who supplied a route or locator? | Peer, catalog, DNS, human | Its output is a candidate. Never recognition (`DR-08`, `AUD-GW-02`). |
| **Recognizer** | Who accepts a counterpart for a scope? | A domain | Produces a scoped recognition record. Never authorization (`AUD-UIA-06`, `AUD-UIA-10`). |
| **Verifier** | Who checks bytes/claims and recomputes? | Verifier project, domain | Its result is a check, not an acceptance (`AUD-CB-05`). |
| **Assessor** | Who issues an assessment about a subject? | Trusted assessor domain | Assessment ≠ recognition (`AUD-UIA-08`). |
| **Requester** | Who initiates an interaction? | Agent, human, service | Its preflight is not the target's authorization (`AUD-GW-01`). |
| **Target** | Who receives and enforces the request? | Agent, service, infrastructure peer | Its PEP is the authorization enforcement point (`AUD-UIA-14`). |
| **Issuer** | Who issues keys/credentials/identity documents? | Identity provider, CA, DID controller | Identity ≠ authority (`AUD-UIA-05`). |
| **Registry / repository** | Who stores and serves records? | Git host, catalog, relay | Availability and ordering, not truth. |
| **Relay / mailbox** | Who moves messages asynchronously? | Store-and-forward service | May learn metadata; not an authority. |

### 4.2 Which roles may combine, and which must stay distinct

**May combine (the combination is recorded, not assumed):**

- **Agent + target**: an agent evaluates requests addressed to it. Its decision is still a target decision; the requester role must not be played by the same evaluation instance without recording it.
- **Verifier + assessor**: one domain may verify and assess. The outputs remain separate records (`AUD-UIA-06`).
- **Recognizer + verifier**: a domain may verify before accepting, but acceptance is its own act (`AUD-UIA-06`).
- **Introducer + catalog/registry**: a catalog both stores and introduces. Its ranking is still not recognition.
- **Operator + owner**: an organization may operate and own its resources. The record must say which capacity produced a statement.
- **Infrastructure peer + verifier**: stateless verification is an infrastructure operation.
- **Participant + issuer**: a participant may issue its own keys. That does not make it an authority over others.

**Must remain logically distinct (even when one actor holds both):**

| Pair | Why the records must stay separate | Basis |
|---|---|---|
| Introducer vs recognizer | A route is not an acceptance; a catalog endorse is not a peer's decision. | `AUD-GW-02`, `AUD-CP-08` |
| Assessor vs recognizer | An assessment is evidence about a subject; recognition is a decision by a domain. | `AUD-UIA-06`, `AUD-UIA-08` |
| Claimant/producer vs verifier | A claim is not a verification result; a verifier never inherits the producer's assertion. | `AUD-CB-02`, `AUD-CB-05` |
| Identity issuer vs authority issuer | A key or identity document grants no permission. | `AUD-UIA-04`, `AUD-UIA-05` |
| Requester vs target/enforcer | Preflight is not authorization; only the resource owner enforces. | `AUD-GW-01`, `AUD-UIA-14` |
| Evidence holder vs evidence subject | Holding bytes says nothing about the subject's behaviour. | `AUD-PV-01`, `AUD-CB-04` |
| Relationship party vs third-party observer | A witness's record is not a party's consent. | `DR-01` |
| Key holder vs participant | A key is one credential of a participant, not the participant. | `AUD-UIA-02` |
| Operator vs participant | An operator's policy is not automatically the participant's recognition. | `AUD-UIA-01` |

### 4.3 Infrastructure-only participants

An infrastructure peer is a full participant for relationship purposes, with a narrower
capability set:

- it has an identity, descriptor, keys, and status;
- it may accept or refuse relationships, and its acceptance is scoped to operations such as storing bytes, answering a query, relaying a message, replicating evidence, or running a verification;
- its receipts attest *that operation* (bytes stored, query answered, verification run), never an agent's behaviour;
- it may be the target of a request (T-24), in which case target-side enforcement applies to the operation, not to an agent invocation;
- it may be compromised, stale, or partitioned exactly like any peer (TH-10).

This is why the model says "participant", not "agent": an architecture that only works for LLM agents would exclude most of the federation's actual nodes (`AUD-CP-04` lists verify/registry/spec nodes as planned).

### 4.4 Agent-executing participants

An agent participant adds capabilities that are *claimed*, not proven by its descriptor:

- declared capabilities, protocols, and semantic profiles;
- possibly model- or runtime-specific information;
- a target PEP that decides what to execute;
- an operator that may have its own policy.

The lifecycle is the same as for an infrastructure peer. What changes is the *evidence class* of capability claims and the *consequences* of a wrong authorization. A declaration of capability is not a test; a test is not a guarantee; a guarantee is not authority (`AUD-CB-02`).

### 4.5 Implications for contracts

1. A contract must not assume an LLM, a model, a chat loop, or a particular tool protocol.
2. A contract must not assume that every participant has an execution endpoint, or that every relationship leads to execution.
3. Role combinations must be recorded in the record's producer/scope fields; a reader must not have to infer them from an id string.
4. An infrastructure peer's receipt must not satisfy an agent-behaviour predicate, and an agent's self-report must not satisfy an infrastructure-integrity predicate.

---

## 5. Trust-boundary and threat model

### 5.1 Trust boundaries

| Boundary | What crosses | Authenticated by | Still untrusted |
|---|---|---|---|
| TB-1 Requester ↔ network ↔ target | Request, authorization context, receipt | Requester/target keys (when signed); transport | Content, intent, freshness, replay |
| TB-2 Publisher ↔ descriptor reader | Descriptor bytes, version, status | Publisher signature and key binding | Truth of capabilities, liveness, current status |
| TB-3 Introducer/catalog ↔ seeker | Candidate locators, ranking, labels | Catalog operator (if any) | Relevance, independence, absence of censorship |
| TB-4 Recognizing domain ↔ counterpart | Acceptance/refusal record | Domain key (if signed) | Counterpart's consent, counterpart's policy |
| TB-5 Evidence producer ↔ verifier | Claims, evidence refs, digests | Producer signature for authorship | Truth of the claim, completeness of evidence |
| TB-6 Key/authority issuer ↔ verifier | Keys, credentials, revocations | Issuer authority under local policy | Honesty of the issuer, global freshness |
| TB-7 Operator ↔ participant | Configuration, policy, deployments | Local administration | Whether the operator's choice reflects the participant's intent |
| TB-8 Local policy ↔ target PEP | Decision, request binding, expiry | Target's own code | Whether the binding matches the actual action |
| TB-9 Infrastructure peer ↔ consumer | Bytes, availability, ordering, metadata | Content digest (integrity) | Availability, censorship, correlation |
| TB-10 Time source ↔ all | Timestamps, freshness | Nothing globally | Clock skew, replay windows, expiry |

The recurring pattern: **the boundary authenticates *who said it*, not *whether it is true, current, or permitted*.** That is exactly the federation's existing stance (`AUD-CB-02`, `AUD-GW-05`, `AUD-UIA-12`).

### 5.2 Adversary model

A capable adversary MAY:

- generate arbitrarily many identities and keys;
- publish validly signed false or misleading descriptors;
- operate or compromise discovery indexes, catalogs, relays, storage, and verifiers;
- observe, delay, drop, replay, and reorder messages;
- compromise some keys, endpoints, or operators;
- collude across apparently independent roles;
- exploit stale state and partitions.

The adversary is NOT assumed able to break the cryptographic primitives, control every route simultaneously, or obtain a globally consistent clock. These are the same working assumptions PAP and UIA already make (`AUD-CB-04`, `AUD-UIA-12`).

### 5.3 Threat table

| ID | Threat | Precondition | Affected transitions | Attacker gain | Detection | Mitigation | Residual risk | Invariant / rule |
|---|---|---|---|---|---|---|---|---|
| TH-01 | **Malicious or misconfigured introducer** | It controls a route or recommendation | T-01, T-02 | Steer the candidate set; omit competitors | Cross-route comparison; source labels; descriptor mismatch | Plural routes; verify at origin; provenance per route; never treat introduction as recognition | Colluding routes may agree | Discovery ≠ Recognition |
| TH-02 | **Descriptor substitution** | Retrieval not bound to expected key/identity, or origin compromised | T-03, T-04 | Victim evaluates the attacker's descriptor | Signature + digest + identity-binding comparison; version/sequence; status route | Verify signature against a bound key; pin expected identity profile; TLS; no implicit redirects | Compromised origin key | Representation integrity ≠ semantic validity |
| TH-03 | **Key rotation abuse / rollback** | Old key usable, new key unauthorized, or old descriptor replayable | T-04, T-15, T-16 | Impersonation; undo a revocation | Monotonic sequence/epoch; cross-signature; overlap window; status | High-water marks; old/new cross-signature; reject rollback; retain old records | Compromised current key | Identity ≠ Authority |
| TH-04 | **Replay** | A valid request/decision captured and reusable | T-11, T-12, T-13 | Duplicate or unauthorized action | Request id/nonce/expiry/audience; ledger | Bind to exact request; one-time use; idempotency key; target replay cache | Statefulness and partition edges | Prior preflight ≠ later authorization |
| TH-05 | **Stale metadata** | Cache outlives change; status unreachable | T-03, T-04, T-22 | Interact with a changed/revoked endpoint | Age, sequence, failed refresh | Freshness policy; explicit stale state; fail closed for consequential operations | Availability trade-off | Unknown ≠ valid |
| TH-06 | **Endpoint takeover** | Domain/endpoint control changes hands | T-03, T-12 | Impersonate the origin | Certificate/domain change; identity-binding mismatch; descriptor continuity | Bind to keys, not only hostnames; continuity evidence; status; monitoring | Legitimate new key under same profile | Transport success ≠ permission |
| TH-07 | **Capability inflation** | Descriptor claims more than it can do | T-05, T-06 | Selection; over-permission | Conformance probes; evidence refs; differential tests; receipts | Declared/tested/observed labels; scoped trial; no capability truth from declaration; target enforcement | Adaptive provider | Semantic relevance ≠ trust; PASS ≠ truth |
| TH-08 | **Semantic-discovery poisoning** | Attacker influences index/embedding/text | T-02 | Rank a colluder; exclude a competitor | Holdout queries; exact-rule disagreement; cross-index comparison; anomaly analysis | Exact constraints first; versioned embeddings; no rank→authority; diversity; reporting | Novel attacks; semantic bias | Ranking is not trust |
| TH-09 | **Sybil / eclipse-style manipulation** | Many identities or controlled introductions | T-01, T-02 | Isolate a view; capture ranking | Route diversity; dependency audit; reachability anomalies; identity churn | Independent seeds/operators; multiple routes; diversity-aware selection; per-resource budgets | Shared upstream dependencies | Plural infrastructure; no global membership |
| TH-10 | **Compromised infrastructure peer** | Index, relay, store, or verifier controlled | T-02, T-03, T-14 | Suppress, substitute, surveil | End-to-end verification; replicas; digests; availability checks | Verify at the consumer; replicate; compare routes; minimize what the peer can see | Censorship; traffic analysis | Provenance ≠ proof |
| TH-11 | **Evidence withholding** | Counterpart or infrastructure fails to publish a receipt/status | T-14, T-19, T-25 | Hide a failure or revocation | Missing receipt; timeout; expected status; inconsistency | Profile-required receipts; independent witnesses; fail closed on missing required evidence; record a limitation | Absence cannot be proven | Missing evidence is never positive |
| TH-12 | **Partition** | No connectivity between parties | T-04, T-15, T-17, T-19, T-22, T-25, T-26 | A stale-authority window | Inability to refresh; age | Bounded leases; explicit degraded mode; fail closed for high-risk; reconcile on rejoin | Inherent | No instantaneous global revocation |
| TH-13 | **Revocation race** | Revocation and a request are concurrent; views differ | T-11, T-12, T-19, T-25, T-26 | One last unauthorized action | Status at enforcement; sequence; audit | Check at the target at request time; short validity; idempotency; post-hoc reconciliation; fail closed | Race window remains | Target enforcement is the last line |
| TH-14 | **Collusion / fake independence** | Multiple "independent" assessors or evidence are one party | T-05, T-08, T-14 | Manufactured confidence | Producer/key/infrastructure overlap analysis; provenance graph | Scope issuer trust; diversity; retain raw evidence; no score | Independence is not mechanically provable | No universal score; provenance explicit |
| TH-15 | **Downgrade / negotiation stripping** | Attacker can remove required features | T-06 | A weaker profile is accepted | Signed transcript; local minimums | Refuse unknown required features; bind negotiated result; no silent fallback | Legacy peers may become unreachable | Compatibility by intersection |
| TH-16 | **Malicious adapter** | Bridge code runs with privilege | T-05, T-06, T-12 | Arbitrary compromise | Code provenance, digest, review, sandbox telemetry | No automatic adapter install; allowlist; least privilege; pins | Signed malicious code | Representation integrity ≠ semantic validity |
| TH-17 | **Privacy / metadata leakage** | Descriptors, queries, receipts are public or observable | T-01, T-02, T-14 | Profiling; relationship inference | Data inventory; canary tests; correlation studies | Minimize; selective disclosure; private queries/relays; retention policy | Routing and timing leakage | A relationship record is not a public ledger |
| TH-18 | **Denial of service / resource exhaustion** | Large records, fan-out, expensive validation | All retrieval/verification | Unavailability | Resource metrics; queue saturation; per-origin anomalies | Size/depth/time budgets; quotas; admission control; immutable caches | Distributed attack | Fail closed; never PASS by default |
| TH-19 | **Clock skew / untrusted time** | No global trusted clock | T-04, T-11, T-19, T-20, T-25 | Use expired material, or deny valid material | Multiple sources; monotonic counters; reported skew | Keep the five time notions separate; local policy; fail closed on ambiguity | Inherent | UIA §10 (`AUD-UIA-12`) |
| TH-20 | **Consent laundering** | A's recognition is presented as B's consent, or a one-way record as mutual | T-08, T-09, T-10a, T-10b, T-23 | Act as if authorized | Producer/scope check; absence of counterpart record; digest mismatch | Require counterpart-produced acceptance over the same digest; never synthesize; label one-way | Forged records if keys are compromised | Recognition ≠ authorization |
| TH-21 | **Equivocation / split view** | Publisher shows different descriptors/statuses to different readers | T-03, T-04, T-19, T-25 | Inconsistent world views | Cross-reader comparison; transparency-style logs (optional); gossip | Version high-water marks; independent observers; conflict preservation | No global view | Conflicts are preserved, not adjudicated |

### 5.4 Failure classes that must not collapse

| Distinction | Wrong collapse | Consequence |
|---|---|---|
| `failed` vs `error` vs `unavailable` | A tooling failure becomes a finding about the target | False accusation or false confidence (`AUD-GW-05`). |
| `insufficient` vs `ok` | Missing evidence becomes positive | Accept on absence (`AUD-GW-05`). |
| `stale` vs `revoked` vs `unknown` | Unknown is treated as valid | Stale authority (`TH-05`, `TH-12`). |
| Claim vs observation | A producer's statement is recorded as a measurement | Provenance becomes proof (`AUD-CP-08`). |
| Assessment vs recognition | An assessor's finding is recorded as acceptance | Evidence becomes a decision (`AUD-UIA-06`). |
| Recognition vs authorization | An acceptance is recorded as permission | Identity becomes authority (`AUD-UIA-05`). |
| Authorization vs receipt | A receipt is reused as a grant | Replay (`TH-04`). |
| Local vs counterpart state | One side's state is written as the other's | Consent laundering (`TH-20`). |
| Refusal vs error | A valid "no" is retried as a transport failure | Pressure to weaken constraints (`AUD-UIA-13`). |

### 5.5 What this model does not defend

- **A compromised endpoint with valid keys.** Signatures authenticate the compromised party. Detection is outside this model (monitoring, transparency, recovery).
- **A legitimate authority granting something harmful.** Authority is local and can be wrong.
- **A semantically deceptive but authorized provider.** Behavioral evidence is scoped and never universal (`AUD-GW-08`).
- **Collusion across a majority of introduction routes.** Plurality reduces, not eliminates, capture.
- **Legal coercion or platform-level censorship.** Outside the protocol.
- **Model-level prompt injection.** It is a real risk of agent execution, but it is a property of the agent runtime, not of the relationship contract; the target's PEP and least privilege are the relevant mitigations here.
- **Global anonymity or unlinkability.** Metadata leakage is a residual risk (`TH-17`).
- **Instantaneous global revocation.** Explicitly not promised (`TH-12`, `AUD-UIA-12`).

---

## 6. Is a first-class relationship concept needed?

### 6.1 The question, and how to answer it honestly

The question is not "would a Relationship object be convenient?" but:

> Is a new federation-wide normative concept **necessary** for independently governed
> participants to establish, maintain, and end a relationship, or can existing UIA/PAP
> primitives plus local policy express the same distinctions without loss?

Four criteria, applied in order:

1. **Expressiveness** — can the required distinctions be represented at all?
2. **Non-collapse** — are they represented *separately*, without one becoming another?
3. **Interoperability** — can two independent implementations agree on the bytes/semantics without a bilateral convention?
4. **Minimality without new authority** — does the new concept avoid becoming an authority, a ledger, or a trust score?

A concept is justified only if (3) fails for a concrete, recurring scenario *and* (4) can
still be satisfied.

### 6.2 What existing primitives can express

| Relationship element | UIA CORE-001 | PAP v0.1 / v0.2 proposal | Spike A ontology | Gateway local record | Coverage |
|---|---|---|---|---|---|
| Parties / identity versions | `IdentityVersion`, `Participant`, binding (`AUD-UIA-02`, `AUD-UIA-09`) | `claims-relations.entities`; provenance bindings | Opaque entity ids | `participantId`, `identityVersionId` | **Direct** |
| Scope / context | `context_scope` (opaque string), acceptance scope | `semanticScope` (v0.2 proposal) | `{kind: repository/contract/domain/path}` | Policy profile + request context | **Partial**: no shared vocabulary for relationship scope |
| Terms / expectations | Not modeled | Arbitrary claim documents; no lifecycle semantics | Qualifiers (declared, unused: `AUD-CP-10` L2) | Policy profile, not portable | **Gap** |
| Mutual acknowledgement | Unilateral `LocalAcceptanceRecord` (`AUD-UIA-10`) | Package-scoped approvals; v0.2 proposal adds targets, still no counterpart consent | Recognition record, unilateral (`AUD-CP-09`) | Local decision only | **Gap** |
| Validity interval | Partial (temporal context, lifecycle event times) | Half-open `validity` in the v0.2 proposal (`AUD-CP-11`) | `validity {from,to}` | Decision expiry | **Partial → direct if v0.2 ratified** |
| Status / lifecycle | Acceptance lifecycle `ACTIVE/SUSPENDED/REINSTATED/REVOKED/EXPIRED`, but for the acceptance record only (`AUD-UIA-10`) | None | None (L7: recognition is a record, not a process) | Audit ledger; trust-snapshot epochs | **Partial**: per-record, not per-relationship |
| Evidence basis | Assessments + evidence refs (`AUD-UIA-07`) | Claims + provenance + verifier report (`AUD-CB-05`) | Observations/declarations/recognitions (`AUD-CP-09`) | Source-labelled checks (`AUD-GW-05`) | **Direct** |
| Producer / attribution | `assessed_by`, `decided_by_principal` | provenance `sourceId`, reviewer identity | `producer` | check `source` | **Direct** |
| Conflict preservation | `CONTESTED`, no majority winner (`AUD-UIA-08`) | No conflict concept (coexisting approvals) | Findings, no winner (`AUD-CP-09`) | `needs_review` | **Direct/partial** |
| Shared relationship identity | None | Edge identity proposal (`AUD-CP-11`) | Relation id (semantic tuple) | `decisionId` per decision | **Gap** |
| Withdrawal / revocation | Credential revocation + acceptance lifecycle | Policy freshness only | None | Trust-snapshot revocation | **Partial** |

**INFERRED conclusion:** the primitives are strong at representing *one side's half* of a
relationship (identity, scope, acceptance, evidence, validity, lifecycle) and weak at
representing *mutuality* and *shared identity*. They do not need a new ontology engine;
they need, at most, a small convention over what already exists.

### 6.3 Three candidate representations

#### R-A — No new concept: per-interaction association (no durable relationship)

Each interaction is evaluated from A's acceptance record, B's local policy, and the request
binding. No durable relationship context exists; "the relationship" is a shorthand for a
history of decisions. Under the definitions in §2.1 this is an **association**, not a
relationship: no counterpart acceptance of a shared context is represented.

- **Strengths:** minimal; no new semantics; no shared authority; directly buildable on
  `AUD-UIA-10` and `AUD-GW-01`.
- **Weaknesses:** no shared identity across interactions; renewal, suspension, and
  withdrawal are per-record; every pair reinvents scope vocabulary; evidence is scattered;
  a counterpart cannot tell whether two requests belong to the same association history.
- **Adequate for:** unilateral interactions, short-lived service calls, low-stakes
exchanges where no mutual context is claimed.

#### R-B — Local relationship state + content-addressed context (profile)

Each side keeps a private relationship record: parties, scope, context digest, its own
acceptance reference, counterpart evidence (descriptor/status/acceptance), validity,
status, and history. The only shared thing is a **context document** (terms) referenced by
a canonical digest. Each side accepts that digest in its own record. There is no global
object and no authority.

**How the context is carried (and what "PAP-carried" means).** The context document travels
as an evidence/claim artefact inside a PAP package; PAP does not own the relationship
semantics, and R-B does **not** depend on PAP v0.2. Under PAP v0.1 the document can be an
opaque claim document, and the relation-scoped fields R-B needs (per-edge evidence,
recognition target, scope/validity) stay in each side's local relationship record; Spike B
documents exactly what v0.1 cannot express (`AUD-CP-11`). If the PAP v0.2 delta is ratified,
those fields can be carried in the package without changing R-B's semantics. R-B's minimum
semantic requirements are: canonical bytes, a digest, parties, scope, terms, validity, and a
per-side acceptance reference. Their concrete encoding is deferred (Q-02, Q-14).

- **Strengths:** a shared identity (the digest) without a shared authority; each side remains
  authoritative for its own half; reuses UIA acceptance, PAP evidence, and existing lifecycle
  events; supports renewal and withdrawal; works under partition with explicit staleness.
- **Weaknesses:** needs a minimal scope vocabulary, canonicalization rules, and a status
  exchange convention; terms remain pair-specific; divergence is possible if one side never
  counter-accepts (then the honest label is a unilateral association, T-23).
- **Adequate for:** durable relationships, mutual delegation, infrastructure peering.

#### R-C — First-class portable bilateral relationship record

One normative record (or ledger entry) represents the relationship, with both parties'
signatures, a lifecycle, and status semantics; it may be exchanged, stored, and verified by
third parties.

- **Strengths:** unambiguous shared state; portable mutual-consent evidence; auditable;
  renewable in one place.
- **Weaknesses:** it invites exactly the failure modes the federation forbids: a global
  authority for relationship state, ordering/freshness problems under partition, ownership
  disputes ("who may revoke?"), and a drift toward a trust ledger or score. It duplicates
  UIA acceptance and PAP evidence rather than composing them. It also requires a shared
  identity namespace and conflict adjudication that no current repository provides.
- **Adequate for:** only if a concrete scenario requires portable mutual-consent proof *and*
  R-B has failed in two independent implementations.

### 6.4 Evaluation against the scenarios

| Scenario (§9) | R-A (association only) | R-B | R-C | Why |
|---|---|---|---|---|
| S1 First contact via independent routes | Association only: no shared context | Works | Works | S1 claims a mutual context at T-09/T-10a/T-10b; R-A cannot represent it. |
| S2 Relevant agent, incompatible/refused | Works | Works | Works | Refusal is terminal; no durable state needed. |
| S3 Infrastructure-only peer | Association only: no shared context | Works | Works | Operation scope and versioning need a counterpart acceptance. |
| S4 Key rotation while one side offline | Fails to detect version drift | Works with version high-water mark + stale label | Works, but needs conflict handling | R-A has no durable counterpart state. |
| S5 Conflicting revocation during partition | Ambiguous | Works: both records preserved, freshness policy decides | Risks adjudicating a winner | R-C's single record would have to choose. |
| S6 Preflight accepted, target refuses | Works (refusal receipt) | Works | Works | Execution only; binding must be request-level in all three. |
| S7 Withdrawal and re-entry with changed identity | Ad hoc | Works: prior record retained, new acceptance required | Works only with explicit linkage semantics | R-B keeps history without restoring authority. |

R-A is sufficient only where no mutual context is claimed (S2, S6). Where a context is
claimed (S1, S3, S4, S5, S7), R-A cannot represent the counterpart's acceptance. R-C is
sufficient but brings authority/ordering risks. R-B is the smallest candidate that covers
all seven.

These are **paper assessments (INFERRED)** against the scenario narratives in §9. They are
the hypotheses E1–E4 would test; none is a measurement.

### 6.5 Recommendation

**PROPOSAL (confidence: medium-high):**

1. Use **R-A** for unilateral and ephemeral interactions; no mutual-context concept is
   needed there (it remains an association, §2.1).
2. Define **R-B as a profile**, not a new contract engine: a UIA acceptance record per side,
   a context document carried as evidence (PAP v0.1 is sufficient as transport; PAP v0.2 is
   optional and **not** a dependency), and a minimal status exchange. Keep every field's
   producer and scope explicit. Do not create a new PAP claim kind for the context until a
   concrete interop need is demonstrated.
3. Do **not** adopt **R-C** now. Its trigger conditions (Q-06): two independent
   implementations need to exchange mutual-consent records offline; a third party must
   verify mutual consent without contacting either party; or a dispute requires a portable
   record. If any trigger fires, revisit with evidence.
4. The lifecycle in §3 is representation-independent: it applies to R-A, R-B, and R-C. The
   model does not presuppose a winner.

### 6.6 What must never be conflated

| Must not be read as | Even though it looks similar | Because |
|---|---|---|
| A relationship | A discovery result or catalog entry | No counterpart decision, no scope, no terms (`AUD-GW-02`). |
| A relationship | One acceptance record | Unilateral and domain-scoped (`AUD-UIA-10`). |
| Mutual consent | A context digest both sides hold | The digest proves shared bytes, not acceptance. |
| Acceptance | Authorization | Authority is a separate resource-owner decision (`AUD-UIA-05`). |
| Authorization | A receipt | A receipt records what happened (`TH-04`). |
| Relationship evidence | Trust or reputation | Evidence is scoped and never a universal score (`AUD-GW-08`). |
| A shared context | A shared authority | Each side owns its own decisions (`DR-01`). |

---

## 7. Minimum interoperability surface

### 7.1 Responsibilities, not contracts

A responsibility is something two independent implementations must interpret the same way.
A contract is a governance commitment. They are not the same count: one contract may cover
several responsibilities, and one responsibility may be a local detail.

Two axes are recorded separately, because "optional" and "non-normative" are different:

- **Adoption:** `core` (always part of the model), `optional profile` (a deployment may not adopt it), or `local` (implementation detail).
- **Force:** `invariant`, `normative requirement`, `normative inside the profile` (mandatory semantics *if* the profile is claimed), or `none`.

An optional profile is not a soft requirement. Once a participant claims it, its semantics
are normative for that participant.

| ID | Responsibility | What must be interoperable | What may stay local | Adoption | Force |
|---|---|---|---|---|---|
| I-01 | **Descriptor publication and retrieval** | A bounded, versioned, signed descriptor with: participant id, identity-profile reference, endpoints/routes, supported protocols/profiles, status route, sequence/validity, and a digest. Unknown required fields/features are refusable. | Extra descriptive fields, human text, ranking hints, hosting. | Core | **Normative** (minimal envelope); extensions are optional profiles |
| I-02 | **Introduction** | The fact that a route yields *candidate locators*, labelled by source, and never recognition. No single introduction mechanism or provider is mandatory; a deployment must have at least one usable route, and a participant may join with one. | Which routes (DNS, catalog, peer, human), how many, ranking. | Core | **Invariant** (no mandatory mechanism/provider; non-recognition); route multiplicity is a deployment option, not an onboarding requirement |
| I-03 | **Identity profile binding** | How a presented identifier is bound to keys/versions under a *named* profile, and that the result is separate from recognition. | The profile itself (WebPKI, DID method, SPIFFE, self-certifying key), key algorithms, recovery. | Optional profile | **Normative inside the profile**; the binding/recognition separation is an invariant |
| I-04 | **Compatibility and refusal** | Deterministic intersection over protocol versions, required features, media types, semantic-profile ids; unknown required feature ⇒ refusal with a reason; no silent downgrade. | Negotiation order, error text, transport binding. | Core | **Normative** |
| I-05 | **Claim / evidence grammar** | Each record names: producer, kind (claim/observation/assessment/recognition/authorization/receipt), subject, scope, method, validity, status, and provenance. Null producer stays null. Kinds never substitute. | Specific evidence types, claim profiles, storage. | Core grammar; evidence types are optional profiles | **Normative** |
| I-06 | **Recognition exchange** | Who recognized what, for which scope, under which policy rule, with which decision and validity; a refusal is a record too. | Whether the record is a UIA `LocalAcceptanceRecord` or another profile; storage. | Core mapping; concrete record is an optional profile | **Normative** |
| I-07 | **Relationship context reference** (R-B) | A canonical digest over parties, scope, terms, validity, and evidence refs; each side's acceptance names the digest. | Terms vocabulary, document format beyond canonicalization, storage. | Optional profile | **Normative inside the profile** |
| I-08 | **Request binding** | The fields that bind a decision to an actual request: request id, principal, target, action, resource, descriptor/profile versions, policy/authority context, expiry, nonce. Reuse for a different request is refused. | Transport, encoding, signature scheme, preflight algorithm. | Core (for execution) | **Invariant** that preflight is not authority; **normative binding fields** for execution. Not required merely to establish a context |
| I-09 | **Outcome receipt** | Producer, operation, request id, result (`completed/refused/partial/error`), scope, evidence refs, idempotency key. A receipt is never a grant. | Storage, aggregation, retention. | Optional profile | **Normative inside the profile** (if implemented) |
| I-10 | **Status / lifecycle publication** | A status document with subject, sequence/epoch, status (`active/suspended/revoked/withdrawn/expired`), effective time, reason, producer, evidence refs; freshness semantics and partition behaviour. | Who observes it, cache sizes, fail-closed policy per operation class. | Optional profile (lifecycle) | **Normative inside the profile**; application is local policy. Local termination/expiry (T-19/T-20) does not require this profile |
| I-11 | **Authorization** | Only the boundary: preflight is not authority; the resource owner decides; the target enforces. | Everything about the decision algorithm, policy language, credentials. | Core | **Invariant**; deliberately not a shared contract |

### 7.2 Candidate exchange artefacts

These are *candidate* artefacts for discussion, not schemas. No field list here is frozen;
each listed field is a prompt to ask "what cross-implementation need requires this?" before
it earns a place in a profile.

| Artefact | Purpose | Minimal content (proposal) | Producer | Consumer | Status |
|---|---|---|---|---|---|
| Participant descriptor | Self-description | id, identity profile ref, routes, protocols/profiles, status route, sequence, validity, signature | Participant | Anyone | Normative envelope |
| Introduction hint | Point at a candidate | Locator + source label + optional claimed id | Introducer / catalog / peer | Seeker | Local detail / arch requirement |
| Status document | Current status of a subject | Subject, sequence, status, effective time, reason, evidence refs, signature | Subject or its authority | Counterparts, verifiers | Normative semantics |
| Recognition statement | One domain's scoped decision | Recognizer, subject, scope, policy rule, decision, validity, evidence refs | Recognizing domain | Counterpart, auditors | Normative mapping |
| Relationship context (R-B) | Shared terms reference | Parties, scope, terms digest/content, validity, evidence refs | Either side, accepted by both | Both sides | Optional profile |
| Request binding | Bind a decision to an action | Request id, principal, target, action, resource, versions, policy ref, expiry, nonce | Requester and/or target | Target PEP | Normative fields |
| Outcome receipt | What happened | Request id, producer, operation, result, partial scope, evidence refs, idempotency key | Target or observer | Requester, auditors | Optional profile |
| Evidence package | Portable evidence | PAP documents at a declared version | Producer | Verifier | Existing contract (PAP) |
| Trust/authority configuration | Local keys/policies | Local snapshot/policy references | Operator | Local verifier | Local detail |

### 7.3 The "seven contracts" claim, tested

The Parallel report proposes seven contracts: principal/key binding, descriptor, introduction/retrieval, compatibility/refusal, claim/evidence envelope, specific interaction authorization, and lifecycle/outcomes (`SECONDARY`, FTSI #38 §1 "The smallest shared surface").

Assessment (INFERRED, confidence medium-high):

| Report contract | Verdict | Why |
|---|---|---|
| 1 Principal and key binding | **Profile, not one contract** | Identity families differ (WebPKI, DID, SPIFFE, self-certifying keys). The invariant is that binding ≠ recognition, not one binding format (`AUD-UIA-05`). |
| 2 Bounded descriptor | **Normative** | Needed for any cross-implementation reading. |
| 3 Introduction/retrieval | **Architectural requirement, thin norm** | At least one route must exist; the route mechanism must stay replaceable. Splitting it from #2 creates two governance objects for one artefact family. |
| 4 Compatibility/refusal | **Normative** | A shared refusal semantics is what prevents silent downgrade. |
| 5 Claim/evidence envelope | **Normative, but incomplete** | It conflates claims with recognition. UIA already shows that assessment and acceptance are different acts (`AUD-UIA-06`). |
| 6 Specific interaction authorization | **Not a shared contract** | Authorization is local by invariant. What is shared is the *binding fields* and the *boundary*, not the decision. A shared authorization contract would be an authority in disguise (`AUD-GW-01`, `AUD-UIA-14`). |
| 7 Lifecycle and outcomes | **Two things, one of them a profile** | Status semantics are normative; receipts are an optional profile; lifecycle of a relationship is per-side. |

Result: the "seven" is a useful checklist of *responsibilities*, not seven normative contracts.
The defensible minimum is **four core normative responsibilities** (descriptor+retrieval,
compatibility/refusal, evidence+recognition grammar, request binding **for execution**),
**two core invariants that are not contracts** (no mandatory introduction mechanism/provider,
the authorization boundary), and **optional profiles whose semantics are normative when
claimed** (identity family, relationship context, lifecycle/status, receipts). Request binding
is not a condition for establishing a context (§3.2). This is a correction to the report's
packaging, not to its direction.

### 7.4 What is deliberately not standardized

- A universal trust score or reputation algorithm.
- A ranking function or a mandatory discovery index.
- A policy language or an authorization algorithm.
- A single credential/key format (profiles instead).
- A relationship-terms vocabulary (context documents may define their own).
- A transport (bindings instead).
- A global relationship registry or ledger.
- A universal ontology or latent representation.
- A fixed error taxonomy beyond the minimum state distinctions (§5.4).
- Receipt storage, aggregation, or retention.

### 7.5 The smallest defensible surface

**PROPOSAL:** one descriptor envelope, at least one usable introduction route (no mandatory
mechanism or provider), one deterministic compatibility/refusal rule, one evidence/recognition
grammar, and one request-binding discipline **for execution**. Everything else is a profile or
a local detail. This is smaller than the report's seven and larger than "just use MCP/A2A",
because it keeps the epistemic distinctions those protocols do not define.

---

## 8. Architecture alternatives

These four are materially different in *where relationship-relevant information lives*, not
cosmetic variations of one diagram. None is selected here.

### ARCH-A — Bilateral-first (pairwise context, no shared discovery)

**Core idea:** participants already have a channel (human introduction, existing contact,
direct address). They exchange descriptors and contexts pairwise; there is no federation
index.

- **Assumptions:** every useful pair can be introduced somehow; participants can host endpoints; pairwise terms are acceptable.
- **Realization:** P1 via out-of-band contact; P2 trivial; P3 direct fetch; P4 each side verifies and recognizes; P5 direct negotiation; P6/P7 target policy; P8 receipts exchanged; P9/P10 direct status exchange.
- **Failure modes:** bootstrap at scale; N² bespoke terms if no shared profile; no way to discover unknown peers; each pair's isolation hides bad actors.
- **Operational cost:** lowest infrastructure; highest per-pair human effort unless a shared descriptor/context profile exists.
- **Residual centralization:** none in protocol; humans/organizations and DNS/TLS remain dependencies.
- **Best fit:** small federations, high-trust pairs, early experiments, privacy-sensitive relationships.
- **Evidence needed:** how much of the pair setup is genuinely shared? Measure time-to-first-interaction and number of pair-specific fields.

### ARCH-B — Federated catalog hybrid (plural introduction, local everything)

**Core idea:** participants publish signed descriptors at their origins; independent catalogs/indexers crawl or accept submissions; seekers query several catalogs, retrieve from the origin, then decide locally. No central authority; no central registry required.

- **Assumptions:** descriptors are public or semi-public; catalogs can be plural and replaceable; retrieval is cheap enough; participants can host status endpoints.
- **Realization:** P1/P2 via catalogs and direct hints; P3 origin fetch; P4 local; P5 local; P6/P7 target; P8 receipts; P9/P10 status routes plus catalog refresh.
- **Failure modes:** catalog censorship/staleness; ranking poisoning; query privacy; shared upstream dependencies (one host serves many "independent" catalogs); cold start with no catalogs; stale index entries.
- **Operational cost:** catalog operation, crawling, indexing, abuse handling, status hosting, cache management.
- **Residual centralization:** catalog operators, DNS, TLS, hosting providers, embedding models, and common upstream data.
- **Best fit:** general-purpose federation with unknown peers and moderate scale.
- **Evidence needed:** measured recall/precision across independent catalogs; dependency audit; cost per useful introduction; poisoning resilience.

### ARCH-C — Demand-first asynchronous request/offer

**Core idea:** no global inventory. A requester publishes a bounded request to relays/mailboxes; providers (or their agents) respond with offers; the requester selects, and a relationship forms by explicit offer acceptance. Works with intermittent peers.

- **Assumptions:** requests can be disclosed safely or encrypted; relays exist; providers can afford to watch demand; latency is tolerable.
- **Realization:** P1 via relay address; P2 by offers; P3 offer includes descriptor; P4 local; P5 in offer; P6/P7 target; P8 receipts via relay; P9/P10 status via relay or direct.
- **Failure modes:** request disclosure; reply storms/spam; mailbox dependence; no immediacy; relay censorship; hard to find unknown providers if they do not watch requests; stale offers.
- **Operational cost:** relays, request queues, anti-spam, privacy engineering; providers pay attention cost.
- **Residual centralization:** relay operators and mailbox infrastructure.
- **Best fit:** intermittent/offline deployments, privacy-conscious narrow requests, infrastructure-only peers, asynchronous human-in-the-loop.
- **Evidence needed:** reply quality, spam rate, request privacy, latency, relay cost, provider attention cost.

### ARCH-D — Existing-primitives-only (the null architecture)

**Core idea:** add nothing. Use UIA `LocalAcceptanceRecord` + lifecycle, PAP evidence packages, and local policy; discovery remains an optional Wellknown-style query or a human hint. The relationship is exactly the sum of those records.

- **Assumptions:** each side is willing to keep its own records; mutual relationships are rare or short-lived; no shared relationship identity is needed.
- **Realization:** P1 hint; P2 optional; P3 descriptor (agent card); P4 UIA binding/assessment/acceptance; P5 ad hoc protocol version check; P6/P7 gateway-style local preflight + target; P8 PAP evidence; P9/P10 UIA lifecycle/credential revocation.
- **Failure modes:** no shared identity of the relationship; divergent unilateral records; renewal/withdrawal semantics per record; no counterpart consent; scope vocabulary reinvented; evidence scattered; stale counterpart state undetectable.
- **Operational cost:** lowest new cost; highest ambiguity cost.
- **Residual centralization:** whatever existing components (Wellknown index, gateway, identity providers) already introduce.
- **Best fit:** as a control/baseline and for one-way interactions.
- **Evidence needed:** count the failure cases in real use; if they are rare, R-B is unnecessary.

### 8.5 Comparison matrix

| Dimension | ARCH-A Bilateral-first | ARCH-B Federated catalog hybrid | ARCH-C Demand-first async | ARCH-D Existing primitives only |
|---|---|---|---|---|
| Bootstrap | Human/out-of-band | Catalog + direct hint | Relay address | Hint / optional index |
| Discovery scale | Poor | Good | Medium (demand) | Poor–medium |
| Privacy of queries | Best | Worst (index sees queries) | Medium (relay sees requests) | Depends on index |
| Offline tolerance | Good (direct), poor (no route) | Medium (cached) | Best | Medium |
| Descriptor freshness | Direct | Catalog lag | Offer-time | Ad hoc |
| Identity binding | Per pair | Per reader | Per offer | Per reader |
| Mutual context | Easy to negotiate | Needs profile | Needs profile | Not expressed |
| Renewal/withdrawal | Direct | Status route + catalog | Relay + direct | Per UIA record |
| Operational cost | Low | High | Medium–high | Lowest |
| Abuse handling | Per pair | Catalog burden | Relay burden | Existing |
| Residual centralization | None (protocol) | Catalogs, DNS, TLS, hosting | Relays, mailboxes | Existing services |
| Main failure | No discovery | Index poisoning/censorship | Request privacy/spam | Divergent halves |
| Best fit | Small/private | General | Intermittent | Baseline/one-way |

### 8.6 What evidence would choose

No architecture is selected. The following observations would discriminate:

1. **Time-to-first-compatible-interaction** in a realistic onboarding test: A vs B vs C.
2. **Number of pair-specific fields/adapters** actually needed: if a shared descriptor/context profile removes most of them, A's cost collapses.
3. **Discovery recall/precision and poisoning resilience** across independent catalogs (B) versus demand-first relays (C).
4. **Privacy leakage** measured as linkable metadata per query/request, not as a claim.
5. **Operational cost per successful relationship** (infrastructure hours, abuse handling).
6. **Partition behaviour**: fraction of operations that can proceed under a bounded stale window without violating high-risk policy.
7. **Residual centralization audit**: how many "independent" routes share a host, DNS zone, TLS issuer, or index upstream.

A plausible staged hypothesis (INFERRED, not a selection): start A/D for early pairs, introduce B for open discovery, add C only where intermittency or privacy demands it. The document deliberately does not freeze that sequence; the evaluation plan in §10 is how it would be decided.

---

## 9. End-to-end scenarios

Each scenario is a walkthrough, not a wire transcript. It shows which transitions occur,
who decides, what is recorded, and what remains uncertain. All names are synthetic.

### S1 — First contact between two previously unknown participants through independent introduction routes

**Cast:** A = analysis agent (requester). B = storage service (target, infrastructure-capable).
**Routes:** R1 = a public catalog lists B. R2 = a peer hands A B's locator. Two routes are
used here to test route independence; a participant may start with one (I-02, D-05).

1. **T-01 (introduce).** A obtains two locators for the claimed id `participant:B`. They
   agree on the id but not on the endpoint host. A records both with source labels and does
   not merge them into one "verified" entry.
2. **T-02 (select).** A's operator or policy chooses which candidate to contact first.
   Ranking is not selection: the tool that produced the list does not set `target_ref`
   (`AUD-GW-02`).
3. **T-03 (descriptor).** A fetches B's descriptor from the origin, validates its signature
   under B's declared identity profile, checks bounds and version 7, and finds the status
   route. R1's cached copy is older; A keeps it as history but uses the origin bytes.
4. **T-04 (freshness).** A reads B's status: sequence 7, active, valid until T+30d. If the
   status route is unreachable, A marks the descriptor stale; it does not assume active
   (`TH-05`).
5. **T-05 (bind/assess).** A's recognizing domain binds `participant:B` to key `K_B` under
   its accepted profile. This is A's binding result, not a global statement about B.
6. **T-06 (compatibility).** B supports the same storage protocol major version and the
   required feature set; A's semantic profile requirement is `none`. Intersection is
   non-empty.
7. **T-08 (recognize).** A writes a scoped acceptance: "B is acceptable as a storage target
   for public artifacts in context `artifact-exchange:v0`, under rule `demo.storage`." It is
   not a grant, and B is not obliged to accept A.
8. **T-09/T-10a/T-10b (context).** A proposes a context document: operations (`put`,
   `get`), size limits, retention, validity, evidence refs. Canonical digest `ctx:9f…`. B
   independently reviews the terms, verifies A's signed acceptance, writes **its own**
   acceptance and reaches its own `N7_Active` (T-10a). A then observes B's acceptance,
   verifies its signature, digest, scope and validity, and reaches **its own** `N7_Active`
   (T-10b). These are two independent local transitions, not one shared transaction. If B
   never answers, A remains `N7_Proposed` and has a unilateral association (T-23), **not** a
   relationship; A must not record B as having accepted.
9. **T-11 (bind request).** A sends request `req-123` with principal, target `B`, action
   `put`, resource `artifact:42`, descriptor/profile versions, policy reference, nonce, and
   expiry. B's PEP checks its own policy, quota, and status.
10. **T-12/T-13 (enforce).** B stores the bytes (or refuses), and returns a receipt with the
    content digest, its producer id, scope, and idempotency key.
11. **T-14 (evidence).** A records the receipt. It is evidence that B *said* it stored the
    bytes; A can independently re-read the content by digest if it needs stronger evidence.

Steps 9–11 are the execution sub-lifecycle: the context established at step 8 exists whether
or not any request is ever made, and each request is authorized separately.

**What if R2's locator points at a different key?** A preserves both descriptors, verifies
each, and refuses the one whose key does not bind to the claimed id. It does not choose the
newer one by recency (`TH-03`, `TH-21`).

**What if B refuses?** T-07 records the refusal and reason. A does not retry with weakened
constraints under the same request; it may ask for a different scope, which is a new attempt.

**Records.** A: route provenance, descriptor v7, binding result, compatibility result,
acceptance, context digest, request, receipt. B: A's descriptor, B's own acceptance,
authorization, receipt. **Neither** records the other's decision as its own.

**What this establishes:** A and B can form a bounded, scoped, one-context relationship with
no central registry. **What it does not:** B's honesty, future availability, A's authority
over B, or that R1 and R2 are independent.

### S2 — Discovery of a relevant agent followed by incompatibility or refusal

**Cast:** A = requester. C = an agent that is semantically relevant.

1. **T-01/T-02.** A queries an index and gets C ranked first. The payload labels C's
   `declared` capabilities and `observed` liveness separately (`AUD-GW-04`).
2. **T-03.** A retrieves C's descriptor: protocol major 2, required feature
   `signed-request-v2`, and a semantic profile `vision:1`.
3. **T-06.** A supports protocol major 1 and not `signed-request-v2`. Intersection is empty.
4. **T-07 (refuse).** A records `incompatible`: protocol major mismatch and unsupported
   required feature. It does not ask C to disable a security feature to get a match
   (`DR-09`, `TH-15`).
5. C may independently refuse A for its own reasons. Both refusals are valid; neither is a
   score.
6. If C publishes a compatible endpoint or profile later, A may re-enter at T-03/T-06 with
   the new version. The earlier refusal stays in history.

**What this establishes:** semantic relevance and compatibility are different results, and
refusal is a normal outcome. **What it does not:** that C is unsafe, or that A is entitled to
C's capability.

### S3 — Infrastructure-only peer providing discovery/storage/evidence services without agent execution

**Cast:** D = evidence-replication peer. It runs no agent.

1. **T-01/T-03.** A learns of D and retrieves a descriptor with operation kinds
   `evidence-store`, `evidence-retrieve`, `verify` and **no** execution endpoint.
2. **T-05/T-06.** Identity binding is the same. Compatibility is over storage API versions and
   evidence format versions, not agent protocols.
3. **T-08.** A recognizes D for scope `evidence:replicate` only. D may recognize A for
   `evidence:store` only.
4. **T-11/T-12 (T-24 variant).** A sends `put` with a PAP package digest. D's PEP enforces
   quota, path safety, and format bounds. D returns a receipt: bytes stored, digest, time,
   producer. It does **not** attest that the evidence is true.
5. **Verify operation.** If D runs `pap verify`, its receipt says which verifier version and
   what verdict; that is still a claim by D, independently checkable by A (`AUD-PV-01`).
6. **Failure.** If D is unavailable or compromised, A uses another replica and verifies
   content by digest. D is never an authority for A's evidence.

**What this establishes:** relationships and their lifecycle apply without any agent
execution. **What it does not:** that a storage receipt satisfies an agent-behaviour
predicate, or that D's verification is authoritative.

### S4 — Key rotation or descriptor change while one side is offline

**Cast:** A and B, active at descriptor v7 / key K1. B rotates to K2 and publishes v8 while A
is offline.

1. B's operator: new key K2, descriptor v8, sequence 8, cross-signed by K1, overlap window
   `[t1, t2]`, status route updated.
2. **A returns after t2.** T-04 sees v8. A checks: signature under K2, cross-signature from
   K1, monotonic sequence, no rollback, status freshness. If any check fails, A keeps v7,
   marks it stale, and fails closed for consequential operations.
3. **T-15/T-16 (renewal).** If the cross-signature verifies, A may re-bind K2 and write a new
   acceptance for the new context digest. It records v7 and v8, the overlap evidence, and
   the decision time.
4. **Binding.** A request created under v7 must not silently be evaluated under v8
   (`DR-06`). A re-creates the request or explicitly re-negotiates.
5. **If A cannot verify the cross-signature** (e.g. only the new key is available), A must
   not prefer v8 because it is newer. UIA's rule is instructive: recency and positivity give
   no priority (`AUD-UIA-08`). A treats this as an identity discontinuity and re-establishes
   from T-01/T-21, keeping prior evidence as history.

**What this establishes:** rotation is a renewal, not an automatic continuation, and the
offline side's high-water mark is local. **What it does not:** a global order between v7 and
v8, or trusted time (`TH-19`).

### S5 — Stale or conflicting revocation information during a partition

**Cast:** A = requester, B = target under credential `cred:B@1` (key K1).

1. **t0:** A holds a fresh status: `cred:B@1` active, descriptor v7. A and B have a context `ctx:aa`.
2. **t1:** B's domain records `CONFIRMED_COMPROMISE` for `cred:B@1`, with
   `compromise_effective_at = t1` and evidence. It publishes a revocation record and bumps the
   status sequence. This is a **credential event (T-25)**, not a withdrawal of B's relationship
   acceptance (T-19): B may still hold its context while its key is unusable. UIA's semantics
   are explicit: signatures at or after an accepted effective time are unusable for the
   relevant claims; if the time is unknown, historical signatures become
   `CONTESTED_COMPROMISED` (`AUD-UIA-15`).
3. **t2 (A is partitioned):** an actor holding K1 sends A a request or a receipt. A cannot
   refresh status. It sees an old "active" record. This is T-22 (stale annotation), not a
   silent continuation.
4. **A's policy at t2.**
   - For a **high-risk** operation: fail closed. No new authorization while the required
     status freshness cannot be established (`TH-12`).
   - For a **bounded low-risk lease**, if the profile declares one: proceed with a
     recorded stale window and a hard cap, never silently.
5. **t3 (reconnect):** A receives the revocation. It applies T-25: its local state moves to
   `N11_Held` (or it reassesses, then decides). It **keeps both records**: the cached active
   one (with its observation time) and the revocation (with its sequence and effective time).
   It does not delete the old one, and it does not choose a winner by recency alone
   (`AUD-CP-09`, `AUD-UIA-08`). If B publishes a conflicting status, T-26 keeps both and
   holds A's state; neither record is overwritten. If A had only a unilateral association
   (`N6_Recognized`) rather than a context, T-25 applies the same way: A holds or reassesses;
   there is no context to withdraw.
6. **Reconciliation.** A compares sequence/epoch and effective time. It marks any interaction
   in `[t1, t3]` as *possibly under compromised material*: the historical receipt is not
   rewritten, but it is no longer sufficient evidence for future authority
   (`AUD-UIA-12`, `AUD-UIA-15`).
7. **Conflicting revocation records.** If B's operator says "active, rotation only" while
   the domain says "compromised", A records both, marks the status `CONTESTED`, and escalates
   to a local normative decision (human/policy). It does not average them, and it does not
   assume the newer or the more positive one wins.
8. **After resolution.** A may re-enter with a new binding (T-21) if the counterpart recovers; prior context is history, not authority.

**What this establishes:** partition and revocation races are handled as states with explicit trade-offs, not as errors to hide. **What it cannot establish:** whether compromise actually happened at t1, whether the t2 interaction was malicious, or a global instantaneous revocation (`TH-12`, `TH-13`).

### S6 — Interaction where preflight is accepted but target-side enforcement refuses

**Cast:** A = requester with a valid local preflight. B = target with its own policy.

1. **T-11 (preflight).** A evaluates invocation `I1` for target B under A's policy. Result:
   `accepted`, decision id `d1`, with an expiry and a binding to `I1`'s payload digest, target descriptor v7, and resource.
2. **A changes the payload** (same request id) to `I2`, or retries later past expiry.
3. **T-12 (target).** B's PEP receives the request. It checks: request id not seen, payload digest matches the authorization (it does not for `I2`), principal, action, resource, B's own policy (quota, data residency, revocation, consent), and its status.
4. **B refuses.** Reason: `authorization-not-bound-to-request` for `I2`; or `policy-denied` / `needs_review` for a quota or consent issue. B returns a refusal receipt naming the scope and what would be needed.
5. **A records the refusal.** It does not treat its preflight as permission, and it does not retry the same grant for a changed request (`TH-04`). It may request a new authorization, which is a new decision.
6. **A refused contract** (if the preflight was contract-based) might be explained by the Gateway's conformance diff, but that explanation is downstream and cannot produce `accepted` (`AUD-GW-01`).

**What this establishes:** the target's refusal is a valid boundary even when the requester's local decision was positive. **What it does not:** that A acted in bad faith, or that B's refusal is globally correct.

### S7 — Participant withdrawal and later re-entry under changed identity material

**Cast:** A and B had an active context `ctx:bb` at B's identity version `idv:B@1` (key K1).

1. **B's withdrawal (T-19).** B decides to withdraw *its own* acceptance. It publishes a
   status record: subject `idv:B@1`, sequence 9, status `withdrawn`, effective time, reason,
   evidence refs. This ends B's half; it does not edit A's records.
2. **A observes it (T-26).** If A is online, it records B's status and holds its own state
   (`N11_Held`). A then decides: withdraw its own acceptance (T-19), or re-enter (T-21). If A
   is partitioned, A keeps its old record and marks it stale (T-22); it does not assume B is
   still active. A's withdrawal is A's decision, never an automatic copy of B's.
3. **A's state.** A's context is no longer active for new requests. Existing receipts remain history. Withdrawal does not erase what A already learned, and it does not prove B's prior statements false.
4. **Re-entry (T-21).** Later, A encounters `idv:B@2` with key K2 (same participant or a new one). A does not automatically restore `ctx:bb`. It starts at T-01/T-03.
5. **Linkage.** A may receive a signed claim "B@2 continues B@1" with evidence. A treats it as a claim: it may run a UIA lineage assessment under an assurance requirement (`AUD-UIA-09`), and it may accept or reject continuity.
6. **No linkage, or rejected linkage.** A treats B@2 as a new counterparty. Prior evidence is retained but not applied; the old context is not reused.
7. **Accepted linkage.** A may recognize continuity for a declared scope, but it still re-negotiates compatibility (T-06), re-writes its acceptance (T-08), and creates a new context digest if terms changed (T-09/T-10a/T-10b). A context digest is not consent: B@2 must produce its own acceptance.
8. **Compromise in between.** If B@1 was compromised, new material may be the recovery, but old evidence may be tainted. A records both facts; it does not silently either forget or trust.

**What this establishes:** re-entry is a new establishment with optional continuity evidence, never an automatic restoration. **What it does not:** that B@2 is the same real-world operator, or that old data is clean (`TH-03`, `TH-20`).

---

## 10. Evaluation plan

The plan measures the model against the things it claims to improve. It is designed to
falsify: each metric names a result that would count against R-B or an architecture, not
only a result that would confirm it.

### 10.1 Metrics

| ID | Metric | Operational definition | Unit | Method |
|---|---|---|---|---|
| M-01 | Onboarding effort | Steps and wall-clock from "new participant has a key" to "first descriptor served"; plus lines of pair-specific glue code/config per pair | steps, minutes, LoC | Two independent implementers onboard a synthetic participant; count every manual step and every pair-specific field |
| M-02 | Time-to-first-compatible-interaction (TTFCI) | Median and p95 from first introduction to first completed bounded interaction (T-01→T-12) | minutes | Timed lab runs with fixed fixtures; separate first-time vs repeat |
| M-03 | Bespoke integrations | Number of pairwise adapters or pair-specific code paths that must change when a new participant joins | count per pair | Static inventory + diff of a new-participant PR; target is 0 for protocol mechanics |
| M-04 | Discovery recall / precision | Against a labeled candidate set: relevant found / all relevant; found relevant / all found | ratio | Fixed corpus of N participants with independent labels; three routes (catalog, direct hint, demand relay) |
| M-05 | Compatibility false positives | Declared-compatible pairs whose conformance probe fails, divided by declared-compatible pairs | ratio | Probe every pair on required features and profile ids |
| M-06 | Evidence retrieval / verification cost | Bytes fetched, HTTP requests, CPU ms, cache hits per interaction; and per verification | bytes, requests, ms | Instrument the adapters; compare PAP verify vs local claims |
| M-07 | Resilience to churn / partition | Successful operations / attempted under injected churn; recovery time; stale decisions | ratio, seconds | Scripted partition schedule (below) |
| M-08 | Revocation freshness | Time from status publication to first observation; fraction of consequential decisions made with stale status; maximum stale window; conflicts detected | seconds, ratio | Timestamped status records and decision logs in the lab |
| M-09 | Privacy leakage | Count of linkable fields exposed per query/descriptor/receipt; correlation success on synthetic identities | count, ratio | Field inventory + correlation experiment; no claim of anonymity |
| M-10 | Refusal clarity | Refusals with a machine-readable reason and scope / all refusals | ratio | Schema check on refusal fixtures |
| M-11 | Binding violations | Requests where the authorization digest/target/version does not match the executed request, divided by accepted requests | ratio | Must be 0 in every test; deliberately mutated requests included |
| M-12 | Consent laundering | Cases where one side's acceptance is recorded as both sides' consent | count | Must be 0; audit of records in S1/S7 |
| M-13 | Operator cost | Infrastructure hours, storage, bandwidth per 100 successful relationships | hours, GB, $ | Lab accounting + operator log |
| M-14 | Residual centralization | For k "independent" routes, distinct hosts, DNS zones, TLS issuers, upstream indexes | count | Dependency audit of routes/catalogs |

### 10.2 Experiments

**E1 — Two independent implementations of the minimum surface.**
Implement I-01, I-04, I-05, I-06, I-08 in two languages/frameworks by different authors.
Run the same fixtures. Measure M-01, M-02, M-05, M-11, M-12. *Falsifier:* if more than a
page of pair-specific glue is needed to agree, the surface is not minimal.

**E2 — Discovery comparison.**
A labeled corpus of 50–200 synthetic participants. Routes: independent catalog, direct
hints, demand relay. Inject adversarial entries (poisoned text, inflated capabilities,
colluding publishers). Measure M-04, M-05, M-09, and manual inspection of top-k. *Falsifier:*
if recall and poisoning resistance are no better than a single catalog, plural discovery
has not demonstrated value.

**E3 — Partition, churn, rotation, revocation.**
A schedule per pair: online → offline → key rotation → offline → revocation → reconnect →
conflicting status. Measure M-07 and M-08, and check that no decision claims freshness it
does not have. *Falsifier:* any case where a stale record is reported as fresh, or where
the system silently picks a winner between conflicting statuses.

**E4 — Adversarial interaction suite.**
Cases for TH-01, TH-02, TH-04, TH-07, TH-08, TH-11, TH-13, TH-15, TH-16, TH-20. Each case
asserts the expected refusal, limitation, or preserved conflict, never a "trust" outcome.
*Falsifier:* a case where an attacker-controlled input produces `accepted` without the
target's own decision.

**E5 — Infrastructure-only peers.**
A storage replica, a verifier sandbox, and a relay. Measure whether their receipts are
useful, whether they can satisfy any agent predicate (they must not), and their failure
behaviour. *Falsifier:* a receipt that is accepted as proof of agent behaviour.

**E6 — Cost accounting.**
Log operator time, catalog/relay storage, bandwidth, and abuse handling per 100
relationships. Compare the four architectures at the same task set. *Falsifier:* an
architecture whose measured operational cost is an order of magnitude above its claimed
advantage.

**E7 — Reproducibility.**
Fixed fixtures, pinned SHAs, deterministic seeds, no live network in the core run. A live
Wellknown snapshot, if used, is recorded with date and digest, and results are reported
separately. Every table in the evaluation report names its inputs.

### 10.3 Hypotheses (to test, not promises)

| ID | Hypothesis | Target | Would count against |
|---|---|---|---|
| H1 | TTFCI for a prepared participant | ≤ 60 min first time, ≤ 15 min repeat | > 4 h first time |
| H2 | Pair-specific glue with R-B | ≤ 1 page per pair, 0 for shared profile fields | Growing linearly with pairs |
| H3 | Compatibility false positives | ≤ 1% (0 for required features) | > 5% |
| H4 | Binding violations and consent laundering | 0 | Any occurrence |
| H5 | Stale status honesty | 100% of consequential decisions label stale status; bounded window | Any "fresh" claim on stale data |
| H6 | Discovery recall/precision | ≥ 0.8 / ≥ 0.8 on the labeled set | < 0.5 recall at equal precision |
| H7 | Default privacy | No field beyond the declared minimum; linkability measured | Undeclared correlation fields |
| H8 | Cost | Operate 100 relationships on commodity infra; record, don't promise | Cost that dominates the benefit |

### 10.4 What the evaluation cannot show

Lab measurements with synthetic participants do not establish adoption, real-world
adversarial pressure, or federation-scale behaviour. They can falsify a claim; they cannot
prove the architecture. Every positive result must be stated with its fixture set, SHAs,
and scope, and "PASS" in an experiment is not a trust verdict (`AUD-CB-02`).

---

## 11. Critical review of the Parallel research report

### 11.1 How the report was read

The report is the long comment attached to FTSI #38 (title: *Open Agent Federation
Without Automatic Trust or Central Control*). It is an external research study with its own
numbered bibliography. This review treats it as **SECONDARY**: its claims are input, not
authority. I checked its repository-level claims against the pinned audit in §1 and its
architectural claims against the model developed here.

**External references policy.** The report's citations are to standards and research
outside this workspace. I did not re-fetch them, so I do not restate their version numbers
or dates as if verified; the stable locator is the report's numbered bibliography in FTSI
#38. The report does state some versions (for example an MCP specification date and an A2A
release); those remain the report's claims. Nothing in this document depends on a specific
external version.

### 11.2 Claim-by-claim

| # | Report claim (paraphrased) | Report's own confidence | Assessment | Evidence here | Confidence |
|---|---|---|---|---|---|
| PR-1 | The achievable goal is **zero bilateral integration**, not zero shared conventions. | Design judgement (no numeric confidence) | **Partially supported, overstated as stated.** Zero *bespoke protocol mechanics* per pair is plausible with a shared descriptor/evidence/binding surface. Zero *bilateral policy/terms* integration is neither achievable nor desirable: authorization and consent are local by invariant. The report itself keeps target-side authorization, which is inherently one-sided (the resource owner decides). | §1.7; §6.2; `AUD-GW-01`, `AUD-UIA-14` | Medium-high |
| PR-2 | Standardize **seven contracts**, not a universal platform. | "Engineering proposal, medium-high confidence" | **Direction supported; the count is a taxonomy, not a protocol finding.** Four are core normative responsibilities (request binding is execution-scoped); up to four are optional profiles that are normative when claimed; one (authorization) is a non-shared boundary. See §7.3. | §7.3; `AUD-UIA-06`, `AUD-GW-01` | Medium-high |
| PR-3 | Bootstrap can be decentralized without replacing one central registry with another. | Implicit | **Supported as a goal, not demonstrated.** The report's own recommended hybrid still relies on catalog operators, DNS/TLS, hosting, and possibly a shared embedding index. Plurality reduces capture; it does not eliminate dependencies. A residual-centralization audit (M-14) is required. | §8.5; §10.1; `TH-09` | High (on the need to audit), medium (on the outcome) |
| PR-4 | A relationship lifecycle may need a **first-class federation concept**, or may be expressible through UIA/PAP + local policy. | Not directly answered | **Under-specified by the report.** It lists lifecycle as contract #7 but never tests the mutuality gap. My audit: UIA/PAP express a unilateral half and evidence well; a minimal R-B profile is the smallest candidate for durable mutual relationships; a first-class R-C record is not justified now. | §6; `AUD-UIA-10`, `AUD-CP-11` | Medium |
| PR-5 | What is missing between discovery and a meaningful relationship: decisions must be **bound together** (descriptor, target, request, authority context, expiry). | Stated as an "important correction" | **Supported and sharpened.** Binding is necessary but not sufficient. Missing: counterpart acceptance over a shared context, explicit terms, status freshness, and the rule that one side's state is never written as the other's. | §3.1; §6.1; `TH-04`, `TH-20` | High |
| PR-6 | Any architecture must not accidentally make the **Gateway** or another shared service mandatory. | Recommended | **Supported in principle; the deployment still concentrates.** The Gateway is the only live node, all planned nodes share `zae.life`, and the hosted demo is a single endpoint (`AUD-CP-04`). The model must keep discovery, verification, and registry roles separable and replaceable; a topology with one origin is a deployment fact, not a protocol requirement. | §8; `AUD-CP-04`, `AUD-GW-02` | High |
| PR-7 | A **relationship record/receipt** must be distinguished from a grant of authority or a statement of trust. | Implied by "no automatic trust" | **Supported, but the report does not state it as a hard rule.** This document adds it: a receipt is evidence of an outcome; a relationship record is context; neither is a grant (`TH-04`, `TH-20`; §6.6). | §6.6; `AUD-UIA-14` | High |
| PR-8 | The **mandatory repository audit is incomplete**: Agent Federation repos and #38 could not be retrieved. | Stated explicitly | **Superseded for five repositories, still true for one.** I inspected the control plane, Gateway, UIA, Contract Builder, and PAP verifier at pinned SHAs. `agent-trust-demo` is absent from this workspace (Q-13), and external standards were not re-fetched. | §0.4; §1 | High |
| PR-9 | Gateway evidence is "contract-validated, provenance-aware", but its **source audit was unavailable**. | Stated | **Corrected.** The Gateway source is available at `c27fab7`; its boundaries are as built in `AUD-GW-01`–`AUD-GW-09`. The report's characterization is broadly consistent, but it is no longer an unverified input. | §1.3 | High |
| PR-10 | Contract Builder remains **domain-coupled** despite a generic-engine proposal. | Medium-high | **Not re-verified in this task.** The audit here focused on PAP/verification boundaries, not the engine's domain coupling. It is outside the FTSI relationship question; recorded as UNKNOWN rather than accepted. | `AUD-CB-01`–`AUD-CB-07` | Low |
| PR-11 | **L2L belongs in isolated research**, not onboarding. | High | **Accepted as a design judgement.** No architecture in this document depends on latent communication. I did not reproduce the cited experiments. | `SECONDARY` | Medium |
| PR-12 | IPFS/libp2p are **optional infrastructure**, with measured centralization and eclipse risk. | High/medium | **Accepted as a caution, not as a verdict.** The literature is secondary here; the actionable conclusion is "measure, don't assume", which §10 does. | `SECONDARY` | Medium |
| PR-13 | A layered hybrid is the best general direction, with no proven universal winner. | Medium | **Consistent with this document's conclusion.** I compare four architectures and select none; the evidence to choose is listed in §8.6. | §8 | Medium |

### 11.3 What the report gets right

- The separation of the four discovery questions (introduction, location, relevance,
  admissibility) and the insistence that only relevance is semantic.
- The rejection of a universal trust score and of "discovered therefore authorized".
- The insistence that target-side authorization is the enforcement point.
- The recognition that infrastructure-only participants are first-class.
- The honesty about revocation freshness under partitions and about semantic
  interoperability's limits.
- The explicit refusal to promote a specific P2P/CAS/L2L technology to a requirement.

These align with the federation's own commitments (`AUD-GW-08`, `AUD-CB-02`,
`AUD-UIA-14`) and with the audit in §1.

### 11.4 Where I disagree or would sharpen

1. **"Zero bilateral integration" is the wrong success metric.** The right metric is
   *zero pair-specific protocol mechanics*, with authorization and terms deliberately
   pairwise. Otherwise the goal quietly pushes policy into a shared layer (§10, M-03).
2. **Seven contracts overstates governance.** Count responsibilities, then decide which
   need normative force. A shared "authorization contract" is a category error (§7.3).
3. **The mutuality gap is missing.** The report models descriptors, evidence, and
   binding, but not two-sided acceptance. A protocol where A can believe it has a
   relationship while B has never decided is exactly the consent-laundering failure this
   document guards against (§6; TH-20).
4. **Centralization must be measured, not asserted away.** Plural catalogs on one host
   are one dependency. M-14 makes that measurable.
5. **"Relationship lifecycle" needs per-side semantics.** A single lifecycle state would
   reintroduce the global authority the report wants to avoid (§3.1).

### 11.5 What would change my mind

- A measured case where R-A (no new concept) handles rotation, revocation races, and
  re-entry in two independent implementations: then R-B is unnecessary.
- A measured case where R-B fails and R-C succeeds without an authority/ordering problem:
  then revisit R-C.
- A discovery experiment where a single catalog matches plural routes on recall,
  poisoning resistance, and privacy: then the hybrid's added complexity is unjustified.
- An implementation where a shared authorization contract is shown to *reduce* authority
  concentration: that would contradict the federation's invariants and require a
  normative decision, not an inference.

---

## 12. Decision register

### 12.1 Recommendations

| ID | Decision (proposed) | Status | Evidence | Confidence | Revisit when |
|---|---|---|---|---|---|
| D-01 | A relationship is two local acceptances of a shared context reference; no global relationship object or authority. | Recommended | §2.1; §3.1; `AUD-UIA-10`, `AUD-UIA-13`; `DR-01` | High | A scenario proves local states cannot be reconciled without a shared authority |
| D-02 | Use R-A (association only) for unilateral/ephemeral cases; develop R-B as a profile; do not adopt R-C now. | Recommended | §6.3–§6.5 | Medium-high | Q-06 trigger fires |
| D-03 | Minimum surface = descriptor+retrieval, compatibility/refusal, evidence/recognition grammar, request binding for execution. Identity, context, lifecycle/status, and receipts are optional profiles whose semantics are normative when claimed; no mandatory introduction mechanism/provider and the authorization boundary are invariants. | Recommended | §7.1–§7.3 | Medium-high | E1 shows two implementations cannot agree without more |
| D-04 | Only the resource owner/target PEP enforces authorization; preflight is request-bound and non-reusable. | Recommended | `AUD-GW-01`, `AUD-UIA-14`; S6 | High | Never; it is an invariant |
| D-05 | No single introduction mechanism/provider is mandatory and routes are replaceable; a participant may start with one route. Plural routes are an option, not an onboarding requirement. | Recommended | `AUD-GW-02`; §7.1; §8 | High | A measured case shows one mechanism cannot be replaced when needed |
| D-06 | Compatibility is a deterministic intersection; unknown required feature ⇒ refusal; no silent downgrade. | Recommended | `AUD-CB-07`; S2 | High | A better refusal semantics is demonstrated |
| D-07 | Descriptor capability claims are self-assertions; label declared/tested/observed separately. | Recommended | `AUD-GW-04`; TH-07 | High | Never, as a distinction |
| D-08 | Semantic discovery is candidate generation only; it never influences authorization. | Recommended | `AUD-GW-02`; TH-08 | High | Never; it is an invariant |
| D-09 | Status/lifecycle document semantics are normative; applying them is local policy; partition behaviour is explicit. | Recommended | TH-12, TH-13; `AUD-UIA-12` | High | A profile needs a different status model |
| D-10 | Receipts are evidence, not grants; a context digest is not consent. | Recommended | §6.6; TH-04, TH-20 | High | Never as a semantic rule |
| D-11 | Refusal, withdrawal, credential revocation, and expiry are distinct recorded outcomes; no retry with weakened constraints under the same request. | Recommended | T-07, T-19, T-20, T-25; `AUD-UIA-13` | High | Never |
| D-12 | Infrastructure-only peers use the same model minus execution; receipts attest operations. | Recommended | §4.3; S3 | High | A peer needs agent-specific semantics |
| D-13 | No universal trust score, ontology, identity mechanism, or mandatory transport. | Recommended | `AUD-GW-08`; `AUD-CB-02` | High | Never without an invariant change |
| D-14 | Do not ratify R-B or the surface until E1–E4 are run and reported. | Recommended | §10 | High | Evidence exists and is reviewed |
| D-15 | This document changes no normative contract; it is input to FTSI #38 discussion. | Recommended | Header; `AGENTS.md` | High | A maintainer ratifies a follow-up |

### 12.2 Rejected alternatives

| ID | Alternative | Why rejected | What would reopen it |
|---|---|---|---|
| RA-01 | A global relationship registry or ledger | Creates a shared authority for relationship state; ordering and partition problems; contradicts `DR-01` and `AUD-UIA-13` | A concrete portability requirement R-B cannot meet (Q-06) |
| RA-02 | A universal trust score or reputation rank | Forbidden by the federation's commitments (`AUD-GW-08`) | Never without changing the invariant |
| RA-03 | The Gateway (or any single service) as mandatory intermediary | Contradicts plural infrastructure and `AUD-GW-02` | Never; a deployment may choose it, the protocol may not require it |
| RA-04 | PAP as the relationship lifecycle protocol | PAP is an assurance package format with a verifier; it has no mutual-consent or status lifecycle (`AUD-CP-11`, `AUD-CB-05`) | A PAP extension that is ratified for that purpose |
| RA-05 | UIA `LocalAcceptanceRecord` alone as the relationship | It is unilateral and domain-scoped (`AUD-UIA-10`) | It gains a counterpart-consent concept (would be a CORE change) |
| RA-06 | Semantic similarity as compatibility, capability proof, or trust | Category error (`TH-08`) | Never |
| RA-07 | A mandatory DID/P2P/IPFS/ontology/identity provider | `AS-04`; `AUD-GW-08` | Never as mandatory; optional profiles may adopt them |
| RA-08 | A single global revocation service | Partition reality (`TH-12`); local status routes are replaceable | Measured evidence that local status fails and a global one is feasible and safe |
| RA-09 | Seven normative contracts exactly as the report lists them | The list mixes contracts, profiles, and a local decision (§7.3) | A revised taxonomy with demonstrated interop needs |
| RA-10 | Automatic restoration of a prior relationship on re-entry | Consent laundering; identity may have changed (`AUD-UIA-10`) | Never; explicit re-recognition is required |

### 12.3 Unresolved questions

| ID | Question | Why it is open | Owner |
|---|---|---|---|
| Q-01 | Is R-B sufficient for durable mutual relationships, or does R-C become necessary? | No two-implementation evidence yet (§6) | FTSI / implementers |
| Q-02 | What is the minimal relationship-scope vocabulary? | Every repo uses opaque scopes; no shared vocabulary exists | FTSI |
| Q-03 | Is counterpart acceptance mandatory for durable relationships, or only for profiles claiming mutuality? | Trade-off between consent clarity and overhead | FTSI |
| Q-04 | How to bind a preflight decision to a request transport-neutrally? | The Gateway binds locally; no cross-implementation binding exists | Gateway + FTSI |
| Q-05 | How fresh must status be per operation class, and who sets it? | Policy question; no global clock | FTSI |
| Q-06 | What triggers R-C? (two independent implementations need mutual-consent records offline; third-party verification of mutual consent; portable dispute record) | Explicit trigger conditions in §6.5 | FTSI |
| Q-07 | How to handle conflicting status without a global winner? | Conflicts are preserved, but local normative resolution needs a procedure | FTSI / UIA |
| Q-08 | What counterpart-acceptance evidence can be verified offline? | Signatures help; freshness and revocation do not go away | FTSI / PAP |
| Q-09 | How to measure independence of introduction routes? | Host/DNS/TLS/upstream overlap is measurable but not yet measured | FTSI / evaluation |
| Q-10 | Do infrastructure peers need a distinct receipt profile? | Operation kinds may be enough; not tested | FTSI |
| Q-11 | Is a shared identity profile needed, or is the separation enough? | Identity families differ; the separation is the invariant | FTSI |
| Q-12 | How to handle re-entry linkage claims and privacy? | Continuity evidence vs unlinkability trade-off | FTSI / UIA |
| Q-13 | What is `agent-trust-demo`, and is it part of the federation surface? | Not present in this workspace; the report names it | Maintainer |
| Q-14 | Is PAP v0.2 ratified? | It is a proposal; R-B must not depend on an unratified format | Maintainer / PAP owners |

### 12.4 Evidence needed

1. Two independent implementations of the minimum surface (E1).
2. A discovery comparison with adversarial entries (E2).
3. A partition/rotation/revocation schedule (E3).
4. An adversarial interaction suite (E4).
5. Ratification (or rejection) of the PAP v0.2 delta (Q-14).
6. A decision on R-B vs R-A from measured scenarios (Q-01).
7. An audit of `agent-trust-demo` if it is in scope (Q-13).
8. Re-verification of external standards if a claim depends on their current text.

### 12.5 Deferred to later ratification

- The concrete fields and canonicalization of the relationship context document.
- The status document schema and freshness parameters.
- The choice of identity profile(s) for any pilot.
- Whether R-B becomes a normative profile.
- The relationship scope vocabulary.
- The receipt profile and retention rules.
- Wire bindings and transports.
- Governance of the FTSI profile (who ratifies, who maintains fixtures).

---

## 13. Assumptions, uncertainties, and limits of this study

Assumptions AS-01–AS-05 are listed in §0.5. The following uncertainties are material:

| ID | Uncertainty | Consequence |
|---|---|---|
| U-01 | No repository test suite was run; this is a document task. | Claims are about source/spec text at SHAs, not observed runtime behaviour. |
| U-02 | External standards and research were not re-fetched. | They are reported only as SECONDARY through the FTSI #38 bibliography; no version/date is asserted as verified. |
| U-03 | The Parallel report is an external study with its own errors. | Its repository claims are corrected in §11 where I could check them; its design judgements are labelled. |
| U-04 | PAP v0.2 is an unratified proposal. | R-B does not depend on it: PAP v0.1 can carry the context as an opaque claim document, and the relation-scoped losses are documented (`AUD-CP-11`). Ratifying v0.2 would remove those losses, not change R-B's semantics. |
| U-05 | UIA CORE-001 is Candidate Draft Normative, not a Frozen Baseline. | It is a commitment, not an immutable standard; its semantics may still change (`AUD-UIA-16`). |
| U-06 | The control-plane topology is partly planned. | Only the Gateway is live; "node:verify/registry/spec" are planned (`AUD-CP-04`). Deployment concentration is a fact to keep visible, not a protocol requirement. |
| U-07 | Sibling checkouts are untracked in this workspace; their HEADs match the pins. | Content is at the recorded SHA, but a future fetch could change them; references are SHA-qualified. |
| U-08 | All scenarios use synthetic participants. | They exercise the model, not adoption or real adversaries. |
| U-09 | Line references are valid at the recorded SHAs only. | Future revisions may shift lines; the audit IDs and file paths remain the stable locator. |
| U-10 | The federation may include repositories not listed in `compat-spec.json`. | The audit covers the declared surface plus this control plane; Q-13 records a known candidate outside it. |

**Bottom line.** The current federation has strong primitives for *claims, evidence,
identity, lineage, unilateral acceptance, and local policy*, and no primitive for
*relationship mutuality or shared relationship identity*. The honest next step is not a new
federation-wide Relationship contract; it is a minimal R-B profile over what exists, tested
by two independent implementations against the scenarios in §9, with the evaluation in §10
deciding whether even that is necessary.

---
