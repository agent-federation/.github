# Federation map

Where the projects sit, what they give each other, and what is actually integrated today.

`agent-federation` is an evolving open infrastructure initiative, not a finished universal trust protocol. Its projects sit at different maturity levels, and being listed here is not a claim that a project is integrated with the others, endorsed by them, or trusted by them. The public landing page is the [organization profile](https://github.com/agent-federation); this page is the map behind it.

## The question

When an agent delegates work to another agent, the consumer must be able to answer three questions without trusting the producer:

1. **What contract governs the interaction?** A machine-readable spec, not a prose policy.
2. **Where did the evidence come from?** Provenance and lineage, not a single score.
3. **Can I verify it offline?** Deterministic verification, with no network and no service dependency.

No single project here answers all three. The map says where each one fits.

## Boundaries that hold across projects

- Identity is not authority.
- Provenance is not proof.
- Verification is not authorization.
- A local policy decision is contextual, not a universal trust verdict.

## The map

```mermaid
flowchart LR
  subgraph spec["Specification"]
    CB["contract-builder<br/>CORE-000, PAP v0.1"]
    UIA["uia<br/>UIA-CORE-001"]
  end

  subgraph assurance["Offline assurance"]
    PV["pap-verifier<br/>offline PAP verifier"]
    CBI["contract-builder-independent<br/>blind interop harness"]
  end

  subgraph runtime["Runtime"]
    GW["trust-aware-agent-gateway<br/>evaluate_delegation"]
    SA["dsh-superagent<br/>operations agent"]
  end

  LAB["blind-lab<br/>blind conformance runs"]

  CB -->|"PAP packages"| PV
  CB -->|"engine lock"| UIA
  CB -->|"contracts, pinned"| GW
  UIA -->|"identity versions, profile_ref"| GW
  CB -->|"PAP packages"| CBI
  PV -->|"verifier"| CBI
  LAB -.->|"runs on request"| CBI
  GW -.->|"delegation decisions, planned"| SA
```

Solid edges are pinned dependencies or an implemented flow. Dashed edges are planned, conceptual, or run on request. The control plane (`.github`) pins the five repositories in [`compat-spec.json`](../../compat-spec.json) and runs `GATE-1`, `GATE-2` and `GATE-3`; [status.md](status.md) is the current view of what those pins and gates cover.

## Roles

The groups describe where a project fits. They are not a pipeline, not a maturity ladder, and not a trust hierarchy: a project can be useful on its own.

| Role | Projects | Question it answers |
|---|---|---|
| Specification | contract-builder, uia | What contract governs the interaction? |
| Offline assurance | pap-verifier, contract-builder-independent | Can the evidence be verified without trusting the producer? |
| Runtime enforcement | trust-aware-agent-gateway | Can this delegation be justified from the evidence the consumer actually holds? |
| Operations agent | dsh-superagent | Who does the work in the repositories, under which local policy? |
| Control plane | .github | Which revisions are pinned, and which cross-repo gates pass? |
| Research | tagw-conformance-blind, independent v2 and p2b implementations, p-e, blind-lab | Do independent implementations agree, and what is still open? |

`blind-lab` runs blind conformance experiments on request; it is named in the [roadmap](../roadmap.md) but is not in the pinned compatibility manifest. `p-e` is developed outside the organization and is listed for context, not as an integrated participant.

## What is integrated today

- Five repositories are pinned in [`compat-spec.json`](../../compat-spec.json): contract-builder, uia, pap-verifier, contract-builder-independent and trust-aware-agent-gateway.
- Three integration gates run in `bun run verify:full`: `GATE-1` (UIA CORE-001), `GATE-2` (contract-builder to PAP pack and verify roundtrip) and `GATE-3` (gateway end-to-end).
- The gateway consumes the pinned contract-builder and uia revisions; pap-verifier verifies PAP v0.1 and v0.2 offline; contract-builder-independent consumes both the PAP packages and the verifier.
- `dsh-superagent` is not in `compat-spec.json` yet. It operates the repositories under local policy, but it has no UIA identity, Gateway delegation evaluation, PAP verification or registry client. Its own [federation boundary audit](https://github.com/agent-federation/dsh-superagent-prototype/blob/main/docs/012-federation-boundary.md) records the exact gap.
- Participant Profile v0 exists as a schema, a validator and fixtures. Its `PROFILE-STAGING-RETRIEVAL` v0 pilot gate was met on 2026-12-21 on the legacy URN path: staging retrieval, digest agreement, wrong-hash rejection and unknown-field rejection are recorded in [#78](https://github.com/agent-federation/.github/issues/78#issuecomment-7921871176).
- The normative `profile_ref` path under UIA-CORE-001 Rev 0.4.0 is not demonstrated or deployed yet. The compatibility pin is still `UIA-CORE-001@0.3.3`: a 0.3.3 consumer fails closed on a descriptor that carries `profile_ref`, so publishers targeting 0.3.3 keep the legacy URN, and a generic 0.3.3 consumer may ignore that federation-specific URN. Gateway/control-plane adoption and the pin upgrade remain follow-up work ([UIA #95](https://github.com/agent-federation/uia/issues/95), [UIA PR #98](https://github.com/agent-federation/uia/pull/98)).

[status.md](status.md) has the per-repository table, the gate list and the open items.

## What this map is not

- **Not a pipeline.** A project does not have to pass through every other project to be useful.
- **Not a maturity ladder.** Maturity is project maturity, not specification, conformance, release or deployment status.
- **Not an endorsement.** Being listed here says where a project fits, not that it is trusted by the others.
- **Not the full workspace inventory.** The [architecture registry](../../architecture-registry.json) is the ecosystem inventory; private repositories are not listed on the public profile.

## Start here

| If you want to... | Go to |
|---|---|
| See something work in five minutes | [the hosted gateway demo](https://gateway.zae.life) — three scenarios, each running a real contract-builder build |
| Understand the thesis | the [organization profile](https://github.com/agent-federation) and the boundaries above |
| Verify a package offline | [pap-verifier](https://github.com/agent-federation/pap-verifier) |
| See runtime enforcement | [trust-aware-agent-gateway](https://github.com/agent-federation/trust-aware-agent-gateway) |
| Run the operations agent | [dsh-superagent](https://github.com/agent-federation/dsh-superagent-prototype) and its `SETUP.md` |
| Know what is pinned and gated | [status.md](status.md) |
| Join as a reader, contributor or participant | [join.md](join.md) |

## Canonical sources

This page is a narrative, not a new source of truth. If this page and the files below disagree, the files win and this page is a bug.

| File | Holds | Note |
|---|---|---|
| [`compat-spec.json`](../../compat-spec.json) | Pins, `provides`/`consumes`, integration gates, topology | Canonical for the compatibility manifest. Do not restate its pins in prose or in the registry. |
| [`architecture-registry.json`](../../architecture-registry.json) | One record per ecosystem project: purpose, classification, domain, maturity, relationships, provenance | Canonical for the inventory. It must not duplicate compat-spec fields. |
| [`docs/maturity/README.md`](../maturity/README.md) | Canonical project maturity vocabulary and orthogonal status dimensions, with schema and example | Normative definitions; the registry consumes the maturity identifiers. |
| [`specs/participant-profile.md`](../../specs/participant-profile.md) | The declaration a participant publishes, its canonical form and retrieval | A declaration, never a credential or an authority. |
| [`docs/operating-model.md`](../operating-model.md) | Roles, flow, merge policy, labels and escalation | A process, not a trust verdict. |
| [`profile/README.md`](../../profile/README.md) | The public landing page; the project groups and repository index are generated | Do not hand-edit the generated blocks. |
| [`llms.txt`](../../llms.txt) | A compact machine-readable entry point; its marked repository inventory block is generated from `compat-spec.json` via `bun run docs:generate` | Keep it aligned with the inventory; preserve the hand-curated sections and pointer lines outside the block. |

## Maintaining this map

- Update this page in the same change that changes [`compat-spec.json`](../../compat-spec.json) or [`architecture-registry.json`](../../architecture-registry.json).
- Run `bun run registry:check`, `bun run docs:check` and `bun run validate:specs`; the control-plane checks are the gate, not this page.
- When a relationship becomes real, change the edge in the diagram and the row in [status.md](status.md) in the same pull request. A solid edge that only exists in prose is exactly the kind of claim this federation is trying to avoid.
