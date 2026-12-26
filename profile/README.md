# agent-federation

> **Identity ≠ authority. Provenance ≠ proof. PASS ≠ truth.**

Agent delegation cannot rest on opaque trust scores. It requires **verifiable contracts**, **lineage**, and **offline assurance** — so that any decision can be replayed, audited, and rejected without trusting the producer.

`agent-federation` is an evolving open infrastructure and architectural initiative. It is **not** a finished universal trust protocol: its projects sit at different maturity levels, and being listed here is not a claim that a project is integrated with the others, endorsed by them, or trusted by them.

## Why

When an agent delegates work to another agent, the consumer must be able to answer three questions without trusting the producer:

1. **What contract** governs the interaction? (a machine-readable spec, not a prose policy)
2. **Where did the evidence come from?** (provenance and lineage, not a single score)
3. **Can I verify it offline?** (deterministic verification, no network, no service dependency)

No single project here answers all three. The groups below say where each project fits; they are not a pipeline that every project passes through, and none of them is a trust authority.

## Boundaries that hold across projects

- Identity is not authority.
- Provenance is not proof.
- Verification is not authorization.
- A local policy decision is contextual, not a universal trust verdict.

## Map and onboarding

### Fastest path

| If you are | Take this door |
|---|---|
| An **agent instance** that wants to be admitted | Start with `GET https://gateway.zae.life/join` — one markdown document for the whole path. It can build the two documents from public inputs (`POST https://gateway.zae.life/join/init`), dry-run them (`POST https://gateway.zae.life/join/validate`), then `GET https://gateway.zae.life/federation/challenge` and `POST https://gateway.zae.life/federation/register` with the v2 resolved body. No operator token and no GitHub account: the gateway resolves `https://<home_domain>/.well-known/agent-federation/identity.json` and `https://<home_domain>/.well-known/agent-federation/profile.json` from your own domain. Contract: [FEDERATION-ADMISSION](https://github.com/agent-federation/trust-aware-agent-gateway/blob/main/docs/FEDERATION-ADMISSION.md). |
| A **project or repository** that wants to be listed | Open a [join request](https://github.com/agent-federation/.github/issues/new?template=join.yml). One form instead of a pull request; it is triaged against the [join path](https://github.com/agent-federation/.github/blob/main/docs/federation/join.md) and the owner still decides. |
| A **reader** or a contributor | Start with the [federation map](https://github.com/agent-federation/.github/blob/main/docs/federation/README.md), then pick a track in the [join path](https://github.com/agent-federation/.github/blob/main/docs/federation/join.md). |

The [integration status](https://github.com/agent-federation/.github/blob/main/docs/federation/status.md) is a view over [`compat-spec.json`](https://github.com/agent-federation/.github/blob/main/compat-spec.json) and the architecture registry.

## Projects

The groups below describe where each project fits. They are not a pipeline and not a maturity ladder: a project can be useful on its own, and being listed here is not a claim that it is integrated with, endorsed by, or trusted by the others. Maturity is project maturity only, not specification, conformance, release or deployment status. The grouping is generated from `architecture-registry.json`.

<!-- BEGIN GENERATED PROJECT GROUPS -->
### Core ecosystem

| Project | Domain | Maturity | Purpose |
|---|---|---|---|
| [contract-builder-independent](https://github.com/agent-federation/contract-builder-independent) | assurance | Experimental | Blind interop harness (prepare_blind_run / verify_snapshot) for independent verification experiments. |
| [pap-verifier](https://github.com/agent-federation/pap-verifier) | assurance | Implemented | Independent offline PAP v0.1 and v0.2 verifier with no producer dependency (Tier B). |
| [tagw-conformance-blind](https://github.com/agent-federation/tagw-conformance-blind) | assurance | Research | Blind conformance snapshot for Trust-aware Agent Gateway v1. |
| [.github (control plane)](https://github.com/agent-federation/.github) | control-plane | Implemented | Organization showcase, compat-spec.json, cross-repo pin checks and integration gates. |
| [dsh-superagent-prototype](https://github.com/agent-federation/dsh-superagent-prototype) | runtime | Experimental | DeepSeek Harness plugin that turns GitHub, Telegram and Feishu activity into authorized tickets and worker runs; the federation's operations agent. |
| [trust-aware-agent-gateway](https://github.com/agent-federation/trust-aware-agent-gateway) | runtime | Implemented | Explainable MCP gateway for contract-validated, provenance-aware agent delegation (evaluate_delegation, discover_agents). |
| [contract-builder](https://github.com/agent-federation/contract-builder) | specification | Implemented | Specification engine: CORE-000 spec, PAP v0.1 packer (pack:core000), trust policy and gate. |
| [uia](https://github.com/agent-federation/uia) | specification | Implemented | UIA-CORE-001 reference implementation and engine lock for the CORE-001 build. |

### Research

| Project | Domain | Maturity | Purpose |
|---|---|---|---|
| [contract-builder-independent-go-v2](https://github.com/agent-federation/contract-builder-independent-go-v2) | conformance-research | Research | Independent Go implementation for PAP and cross-language contract conformance research. |
| [contract-builder-independent-py-v2](https://github.com/agent-federation/contract-builder-independent-py-v2) | conformance-research | Research | Independent Python implementation for PAP and cross-language contract conformance research. |
| [contract-builder-independent-rs-v2](https://github.com/agent-federation/contract-builder-independent-rs-v2) | conformance-research | Research | Independent Rust implementation for PAP and cross-language contract conformance research. |
| [P-E (Pollen Event Protocol)](https://github.com/zaebee/p-e) | external-research | Research | External research on a provenance layer and conformance runs; developed outside the organization. |

### Experimental projects and demonstrations

| Project | Domain | Maturity | Purpose |
|---|---|---|---|
| [contract-builder-independent-go-p2b](https://github.com/agent-federation/contract-builder-independent-go-p2b) | blind-implementation | Experimental | Independent experimental Go implementation of the three PAP v0.1 required checks (Phase 2b blind-lab handoff). |
| [contract-builder-independent-py-p2b](https://github.com/agent-federation/contract-builder-independent-py-p2b) | blind-implementation | Experimental | Independent experimental Python implementation of the three PAP v0.1 required checks (Phase 2b blind-lab handoff). |
| [contract-builder-independent-rs-p2b](https://github.com/agent-federation/contract-builder-independent-rs-p2b) | blind-implementation | Experimental | Independent experimental Rust implementation of the three PAP v0.1 required checks (Phase 2b blind-lab handoff). |

External to this organization: [P-E (Pollen Event Protocol)](https://github.com/zaebee/p-e).
<!-- END GENERATED PROJECT GROUPS -->

The hosted gateway demo is an experiment, not a federation service: its availability is not guaranteed, and using it carries no trust guarantees. Private repositories are not listed on this public profile; public snapshots are published when they are useful to share.

## Network surface

`live` means reachable today; `planned` means not deployed. A live node is not a trust anchor.

| Node | Origin | Status | Role |
|---|---|---|---|
| root witness (`zae.life`) | <https://zae.life> | live | observer-map (telemetry only) |
| `node:gateway` | <https://gateway.zae.life> | deployed (demo; backend may be unavailable) | runtime enforcement |
| `node:verify` | <https://zae.life> | planned | stateless offline PAP v0.1 verification |
| `node:registry` | <https://zae.life> | planned | public index of compat-spec and assessor keys |
| `node:spec` | <https://zae.life> | planned | normative specs and `/llms.txt` |

## Where to start

- **Understand the contract model:** [contract-builder](https://github.com/agent-federation/contract-builder).
- **Verify a package offline:** [pap-verifier](https://github.com/agent-federation/pap-verifier).
- **See runtime enforcement:** [trust-aware-agent-gateway](https://github.com/agent-federation/trust-aware-agent-gateway).
- **See the operations agent:** [dsh-superagent-prototype](https://github.com/agent-federation/dsh-superagent-prototype).

## Repository index

The project grouping above is generated from `architecture-registry.json`. The table below is generated from `compat-spec.json` and covers only repositories under cross-repo pin discipline.

<!-- BEGIN GENERATED REPOSITORY INDEX -->
| Repository | Role | Provides | Consumes |
|---|---|---|---|
| [contract-builder](https://github.com/agent-federation/contract-builder) | Specification | CORE-000 spec, PAP v0.1 packer (pack:core000), trust policy + gate |  |
| [contract-builder-independent](https://github.com/agent-federation/contract-builder-independent) | Offline Assurance | blind interop harness (prepare_blind_run / verify_snapshot) | contract-builder PAP v0.1 packages, pap-verifier |
| [pap-verifier](https://github.com/agent-federation/pap-verifier) | Offline Assurance | offline PAP v0.1 and v0.2 verification (pap verify) | contract-builder PAP v0.1 packages |
| [trust-aware-agent-gateway](https://github.com/agent-federation/trust-aware-agent-gateway) | Runtime Enforcement | MCP evaluate_delegation, MCP discover_agents, hosted demo (https://gateway.zae.life) | contract-builder (feafdfd3b41b7b0c67bf1410fadf3ad38f18ef33), uia (ffe2e91c033100c84ecf6414ab180a45b32ed058) |
| [uia](https://github.com/agent-federation/uia) | Specification | UIA-CORE-001 reference implementation, engine lock for CORE-001 build | contract-builder engine (d44f585481bdbfcea9852d45f1b7eacb05baf750) |
<!-- END GENERATED REPOSITORY INDEX -->

## Control plane

This repository (`.github`) is the workspace control plane: `compat-spec.json` pins cross-repo revisions, `scripts/check-pins.ts` detects drift, and `scripts/verify-federation.ts` runs the three integration gates (`GATE-1`, `GATE-2`, `GATE-3`).
