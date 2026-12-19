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

## Core ecosystem

Projects that participate in the current engineering ecosystem: specification and contract infrastructure, independent assurance, and the runtime surfaces that evaluate delegation.

### Specification and contract infrastructure

| Project | Role | Maturity |
|---|---|---|
| [contract-builder](https://github.com/agent-federation/contract-builder) | Specification engine: CORE-000 spec, PAP v0.1 packer (`pack:core000`), trust policy and gate | Active |
| [uia](https://github.com/agent-federation/uia) | UIA-CORE-001 reference implementation; engine lock for the CORE-001 build | Reference implementation |

### Independent assurance

| Project | Role | Maturity |
|---|---|---|
| [pap-verifier](https://github.com/agent-federation/pap-verifier) | Offline PAP v0.1 and v0.2 verification (`pap verify`), Tier B | Active |
| [contract-builder-independent](https://github.com/agent-federation/contract-builder-independent) | Blind interop harness (`prepare_blind_run` / `verify_snapshot`) | Research harness |
| [tagw-conformance-blind](https://github.com/agent-federation/tagw-conformance-blind) | Blind conformance snapshot for Trust-aware Agent Gateway v1 (`tagw.conformance/1`) | Archival snapshot |

### Runtime enforcement and evaluation

| Project | Role | Maturity |
|---|---|---|
| [trust-aware-agent-gateway](https://github.com/agent-federation/trust-aware-agent-gateway) | Explainable MCP gateway for contract-validated, provenance-aware agent delegation (`evaluate_delegation`, `discover_agents`); hosted demo at [gateway.zae.life](https://gateway.zae.life) | Runtime service |
| [dsh-superagent-prototype](https://github.com/agent-federation/dsh-superagent-prototype) | DeepSeek Harness plugin that turns GitHub, Telegram and Feishu activity into authorized tickets and worker runs; the federation's own operations agent | Prototype, in operation |

The hosted gateway demo is an experiment, not a federation service: its availability is not guaranteed, and using it carries no trust guarantees.

## Research

Research projects and work that informs or explores federation semantics and architecture. Research repositories are experiment snapshots, not supported products.

| Project | Role | Maturity |
|---|---|---|
| [contract-builder-independent-py-v2](https://github.com/agent-federation/contract-builder-independent-py-v2) | Independent Python implementation for PAP and cross-language contract conformance research | Research snapshot (2026-11) |
| [contract-builder-independent-rs-v2](https://github.com/agent-federation/contract-builder-independent-rs-v2) | Independent Rust implementation for PAP and cross-language contract conformance research | Research snapshot (2026-11) |
| [contract-builder-independent-go-v2](https://github.com/agent-federation/contract-builder-independent-go-v2) | Independent Go implementation for PAP and cross-language contract conformance research | Research snapshot (2026-11) |

Research also happens outside this organization. [P-E](https://github.com/zaebee/p-e) (Pollen Event Protocol) is an external project: it is not maintained or endorsed here, and its results are not federation assurance.

## Experimental projects and demonstrations

Prototypes, hackathon demonstrators and exploratory implementations. Private repositories are not listed on this public profile; public snapshots are published when they are useful to share.

| Project | Role | Maturity |
|---|---|---|
| [contract-builder-independent-py-p2b](https://github.com/agent-federation/contract-builder-independent-py-p2b) | Independent experimental Python implementation of the three PAP v0.1 required checks — Phase 2b blind-lab handoff | Experimental snapshot |
| [contract-builder-independent-rs-p2b](https://github.com/agent-federation/contract-builder-independent-rs-p2b) | Independent experimental Rust implementation of the three PAP v0.1 required checks — Phase 2b blind-lab handoff | Experimental snapshot |
| [contract-builder-independent-go-p2b](https://github.com/agent-federation/contract-builder-independent-go-p2b) | Independent experimental Go implementation of the three PAP v0.1 required checks — Phase 2b blind-lab handoff | Experimental snapshot |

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

The table below is generated from `compat-spec.json` and covers only repositories under cross-repo pin discipline. The grouping above is maintained by hand for now and will move to the architecture registry as it becomes available.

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
