# Trust Boundary and Non-Goals

**Protocol:** `AGENT-FEDERATION-CONTROL-PLANE-002`, slice version `0.1.0`  
**Normative:** yes, for adopters of this slice.

This section bounds what the contribution protocol can establish. It exists so that a
reader cannot mistake repository metadata, a task contract, a validation result, or an
evidence package for authority, correctness, independent verification, or trust.

## Core boundary rules

1. **Discovery metadata is self-asserted.** Repository purpose, owners, interfaces,
   invariants and commands found in the repository are declarations for discovery. They do
   not establish identity, authority, correctness, safety or trust
   (`INV-SELF-ASSERTED-NOT-AUTHORITY`). Live governance files and normative contracts at
   their pinned revision remain authoritative.
2. **A task contract records intent and boundaries.** It does not grant repository access,
   credentials, or permissions, and it does not enforce a sandbox. The execution host, CI,
   and runtime enforce access. Scope and permissions are declarative.
3. **A contributor's evidence is a claim.** A Contribution Evidence Package records what the
   contributor says it did and ran. It is not proof, an attestation, a security
   certification, or a trust verdict. Validation of the package checks structure and
   declared semantics only.
4. **Provenance is not correctness.** `self-reported`, `host-recorded`, and `authenticated`
   labels describe where information came from. None establishes that a claim is true,
   correct, safe, or authorized.
5. **A contributor's PASS is not independent verification.** The contributor's own passing
   report, its own validator success, and its self-reference are not independent
   verification (`INV-PASS-NOT-INDEPENDENT`). Acceptance requires a reviewer who is not the
   contributor and who does not self-approve, bound to a specific revision.
6. **No self-approval or self-merge.** A contributor MUST NOT approve, accept, or merge its
   own contribution, enable auto-merge for it, declare it accepted, or record a trust
   verdict. The protocol introduces no field, status, or workflow that lets an evidence
   package approve its own contribution. Approval, trust, and merge decisions belong to the
   repository's governance; this slice does not change them.
7. **Skipped or missing required checks are not success.** A skipped, not-run, or failed
   required check MUST be represented as such and disclosed; it cannot be converted to
   successful verification (`INV-SKIP-NOT-SUCCESS`).
8. **No silent scope expansion.** Out-of-scope or ambiguous work stops and requests
   authorization. Disclosure of a deviation does not authorize it. Unsupported or ambiguous
   constraints are surfaced explicitly rather than resolved by assumption.

## Non-goals of this slice

This contribution-protocol slice does not:

- grant repository access, credentials, tokens, or permissions to any human or agent;
- provide runtime sandboxing or enforce task permissions, scope, or expiry;
- define a universal contributor identity, key management, signing, or authentication
  protocol;
- make contributor-generated evidence an attestation, cryptographic proof, trust verdict,
  or merge authorization;
- introduce automatic merge, automatic approval, or self-approval;
- replace repository instructions, normative specifications, branch protection, CODEOWNERS,
  or human governance;
- define all federation roles or Skills, agent-to-agent delegation, or reusable role
  workflows;
- implement PAP packaging or verifier integration, Contract Builder compilation, or gateway
  runtime enforcement;
- change CI workflows, validators, `compat-spec.json`, schema registries, or any
  repository's authority, review, or merge model in this task;
- establish that any existing repository conforms to this protocol merely because its files
  are referenced here.

## What the protocol does not establish

Even when a contribution follows this slice:

- the contributor's identity or authority is not thereby proven;
- the code, documentation, or specification is not thereby proven correct or safe;
- a green validator does not prove that the work stayed within scope in the actual diff;
- a host-recorded or authenticated provenance label does not prove the underlying claim;
- independent review does not create a general trust verdict or authorize future work;
- acceptance of one task does not authorize another task or amend any contract, pin, gate,
  or policy.

## Abuse and failure cases and their mitigations

| Failure or abuse | Mitigation in this slice |
| --- | --- |
| Contributor puts an "approved" or "trusted" field in the evidence package. | The package MUST NOT contain verdict-like keys; the reference validator rejects forbidden approval fields. Approval is recorded outside the package by a reviewer. |
| Contributor relies on its own passing tests as acceptance. | Evidence is explicitly a claim; `INV-PASS-NOT-INDEPENDENT`; independent verification must be by a non-contributor at a specific revision. |
| Contributor changes files outside the contract and merely discloses them. | Scope deviations are mandatory disclosures, but disclosure does not authorize; a reviewer must treat them as unauthorized or require a new contract. |
| Task contract is edited to fit the work already done. | The evidence embeds the exact contract snapshot and digest; changing scope requires authorization; reviewers compare against the contract, not a revised one. |
| Skipped or unrun required check is reported as passing. | Status vocabulary distinguishes passed, failed, skipped, and not-run; required skipped/not-run items are not success and must be disclosed in limitations. |
| Stale repository knowledge artifact is treated as current. | Freshness metadata and update rules; stale facts must be checked against authoritative sources and reported; reviewers compare against the reviewed revision. |
| Self-declared owner in a map is mistaken for authority. | Ownership points to live governance; discovery metadata is self-asserted and grants no authority. |
| Validator exit 0 is read as a trust verdict. | Validation scope and limits are stated normatively; acceptance requires separate independent verification. |

## Authority precedence

This protocol adds no new authority. If this document or any artifact produced under it
conflicts with a repository's governance, the repository's governance wins: branch
protection, `CODEOWNERS`, merge policy, decision records, and normative specifications at
their pinned revision remain authoritative. A reviewer or contributor who finds such a
conflict MUST report it rather than resolve it silently.

Questions whose answers would require new authority are listed in
[open-questions.md](open-questions.md); they are deliberately not decided here.
