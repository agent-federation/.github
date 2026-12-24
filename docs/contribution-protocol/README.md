# AGENT-FEDERATION-CONTROL-PLANE-002 — Contribution Protocol

**Protocol identity:** `AGENT-FEDERATION-CONTROL-PLANE-002`  
**Slice:** contribution protocol, version `0.1.0`  
**Status:** Normative slice proposed for adoption. It changes no CI, no validator, no
`compat-spec.json` entry, and no repository's authority or merge model.  
**Issue:** [`agent-federation/.github#8`](https://github.com/agent-federation/.github/issues/8)  
**Normative language:** MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used as defined in
RFC 2119 and RFC 8174.

## Purpose

This slice defines how a human or agent contributor moves through six stages without relying
on private chat history or implicit trust:

```
discover -> understand -> contract -> execute -> verify -> report
```

The protocol is deliberately implementation-neutral. It states what information and
behavior each stage requires; it does not require a particular agent vendor, model,
runtime, CI provider, or file layout. A repository may satisfy the requirements with its own
formats. The formats already present in `agent-federation/.github` are the **reference
binding** for this slice, not a mandatory shape for every adopter.

The protocol's goal is to make contributions legible, bounded, reproducible, and
independently reviewable. It does not make an agent trustworthy, grant it authority, or
convert its claims into an approval. Those boundaries are stated in
[Trust boundary and non-goals](trust-boundary.md).

## Documents in this slice

| Document | Stage | What it defines |
| --- | --- | --- |
| [01-discover.md](01-discover.md) | `discover` | What a contributor must be able to find in repository files alone, and the precedence when sources disagree. |
| [02-understand.md](02-understand.md) | `understand` | The minimum repository knowledge artifact, its quality rules, and how it is kept fresh. |
| [03-contract.md](03-contract.md) | `contract` | The task-contract content, scope and glob semantics, acceptance modes, and the evidence the contract requires. |
| [04-execute-and-verify.md](04-execute-and-verify.md) | `execute`, `verify` | What the contributor may run or change, fail-closed behavior, and how acceptance is independently checked. |
| [05-report.md](05-report.md) | `report` | The Contribution Evidence Package shape and the rule that self-reported claims are not a verdict or self-approval. |
| [trust-boundary.md](trust-boundary.md) | all | Explicit trust boundary, non-goals, and the absence of a self-approval path. |
| [worked-example.md](worked-example.md) | all | One worked example against `agent-federation/pap-verifier`, resolving to concrete fields and commands. |
| [open-questions.md](open-questions.md) | all | Normative decisions that are not made here, with the interim safe behavior. |

The optional binding schema and its reference example are under
[`schema/`](schema/contribution-protocol-binding-0.1.0.schema.json) and
[`schema/examples/`](schema/examples/control-plane.binding.json).

## Normative model

Each stage has one normative output. A stage may be revisited when a fact or decision is
missing; it must not be skipped by silently inventing an answer.

| Stage | Question | Normative output |
| --- | --- | --- |
| `discover` | Where do I find purpose, owners, interfaces, invariants and verification commands without chat history? | A repository entry point and discoverable facts; gaps are explicit. |
| `understand` | What is the minimum repository knowledge artifact, and is it current? | A versioned repository knowledge artifact that references canonical sources and records freshness. |
| `contract` | What work is requested, within which boundaries, and how will it be accepted? | A task contract with objective, permitted/forbidden scope, invariants, permissions, acceptance criteria, verification plan, required evidence, and constraints. |
| `execute` | What may the contributor read, run or change? | A bounded change made only within granted permissions and declared scope, or a stop with a concrete question. |
| `verify` | How is acceptance independently checked? | An independent reviewer's assessment against the contract at a specific revision. |
| `report` | What evidence is handed back, and what does it not prove? | A Contribution Evidence Package of contributor claims, with limitations and no verdict. |

## Conformance

This slice defines the following conformance subjects:

- **Repository knowledge artifact** — conforms when it contains every minimum element in
  [02-understand.md](02-understand.md) and its freshness metadata is honest.
- **Task contract** — conforms when it contains every required element in
  [03-contract.md](03-contract.md) and its scope matches the stated semantics. A valid
  contract does not authorize the work by itself.
- **Contribution** — conforms when a compliant task contract exists, the change stayed
  within granted permissions and declared scope (or the stop rule was followed), a compliant
  evidence package was produced, and an independent reviewer confirmed acceptance criteria
  at a specific revision.
- **Contributor / reviewer practice** — conforms when the actor followed the stage rules and
  the trust boundary, including not treating self-reported claims as a verdict and not
  self-approving.

Structural validation of any artifact is separate from conformance of the contribution.
A schema validator can show that a document has the required shape; it cannot show that the
work was correct, safe, within scope in the actual diff, or independently verified.

## Reference binding in `agent-federation/.github`

The control plane already contains concrete formats and commands that satisfy this slice.
They are the reference encoding, not a universal requirement.

| Protocol artifact | Reference binding | Validation command |
| --- | --- | --- |
| Discovery entry points | [`AGENTS.md`](../../AGENTS.md), [`README.md`](../../README.md), [`.agent/README.md`](../../.agent/README.md), [`.agent/control-plane-checklist.md`](../../.agent/control-plane-checklist.md), [`.github/CODEOWNERS`](../../.github/CODEOWNERS) | `bun run docs:guard` checks local links |
| Repository knowledge artifact | [`.agent/manifest.json`](../../.agent/manifest.json), [`.agent/map.json`](../../.agent/map.json), [`.agent/invariants.json`](../../.agent/invariants.json), [`.agent/workflows.json`](../../.agent/workflows.json), schemas under `.agent/schemas/` | `bun run validate:agent-map` |
| Task contract | [`.agent/tasks/README.md`](../../.agent/tasks/README.md), [`.agent/tasks/task.schema.json`](../../.agent/tasks/task.schema.json), examples under `.agent/tasks/examples/` | `bun run validate:agent-tasks`, `bun run test:agent-tasks` |
| Evidence package | [`.agent/contribution/README.md`](../../.agent/contribution/README.md), schemas and examples under `.agent/contribution/` | `bun run validate:contribution`, `bun run test:contribution` |
| Optional stage binding | [`schema/examples/control-plane.binding.json`](schema/examples/control-plane.binding.json) | Not yet validated in CI; see [open questions](open-questions.md) |

Protocol alignment with the Trust-Aware Agent Gateway is documented separately in
[`specs/CP-002.4.0-protocol-alignment.md`](../../specs/CP-002.4.0-protocol-alignment.md);
that document does not authorize gateway implementation and does not change this slice.

## Contributor and reviewer path

A contributor using this slice SHOULD:

1. Complete `discover` and `understand`, writing down the source paths and revision used.
2. Obtain a task contract whose scope and evidence requirements are explicit; if the task is
   ambiguous, stop and ask instead of widening scope.
3. Execute only within granted permissions and declared scope.
4. Run the required verification commands and produce an evidence package that states what
   was run, what changed, what remains unknown, and what was not run.
5. Hand the work and package to someone who is not the contributor for independent review.

A reviewer using this slice SHOULD:

1. Confirm the task contract identifies scope, invariants, acceptance criteria, and required
   evidence.
2. Check the actual diff against the declared scope and forbid paths; verify the review is
   bound to a specific revision.
3. Evaluate each acceptance criterion in its declared mode; do not accept a contributor's
   PASS as independent verification.
4. Inspect the evidence package for status accuracy and disclosures, treating it as claims
   that must be checked.
5. Record the review outcome in the repository's review channel. The protocol does not grant
   merge authority, and a reviewer must not approve their own contribution.

## What this slice does not do

- It does not modify CI workflows, validators, `compat-spec.json`, CODEOWNERS, branch
  protection, or any merge policy.
- It does not grant repository access, credentials, permissions, or a sandbox.
- It does not turn an evidence package into an attestation, trust verdict, approval, or
  merge authorization.
- It does not make any existing repository conform merely by referencing these documents.
- It does not define a universal contributor identity, key management, or authentication
  protocol.
- It does not implement PAP packaging, Contract Builder compilation, or Gateway enforcement.

See [Trust boundary and non-goals](trust-boundary.md) for the full statement, and
[open questions](open-questions.md) for decisions that must be made by the owning
repository or maintainer rather than assumed here.
