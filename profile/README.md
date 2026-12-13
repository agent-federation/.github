# agent-federation

> **Identity ≠ authority. Provenance ≠ proof. PASS ≠ truth.**

Agent delegation cannot rest on opaque trust scores. It requires **verifiable contracts**, **lineage**, and **offline assurance** — so that any decision can be replayed, audited, and rejected without trusting the producer.

## Why

When an agent delegates work to another agent, the consumer must be able to answer three questions without trusting the producer:

1. **What contract** governs the interaction? (a machine-readable spec, not a prose policy)
2. **Where did the evidence come from?** (provenance and lineage, not a single score)
3. **Can I verify it offline?** (deterministic verification, no network, no service dependency)

`agent-federation` is the umbrella for five repositories that together provide specification, offline assurance, and runtime enforcement.

## Architecture

```mermaid
flowchart LR
  subgraph Spec["Specification"]
    CB["contract-builder\n(CORE-000 spec, PAP v0.1 packer)"]
    UIA["uia\n(UIA-CORE-001@0.3.3 ref impl)"]
  end
  subgraph Assure["Offline Assurance"]
    PAP["pap-verifier\n(Tier B verifier)"]
    IND["contract-builder-independent\n(Phase 2a blind interop harness)"]
  end
  subgraph Runtime["Runtime Enforcement"]
    GW["trust-aware-agent-gateway\n(MCP evaluate_delegation /\n discover_agents, demo.strict@0.1)"]
  end

  CB -->|engine lock| UIA
  CB -->|PAP v0.1 packages| PAP
  CB -->|PAP v0.1 packages| IND
  PAP -->|verification verdicts| IND
  UIA -->|CORE-001 engine| GW
  CB -->|pinned revision| GW
  GW -->|hosted demo| DEMO["https://gateway.zae.life"]
  GW -->|MCP endpoint| MCP["POST https://gateway.zae.life/mcp"]
```

## Domain topology

| Node | Origin | Status | Role |
|---|---|---|---|
| root witness (`zae.life`) | https://zae.life | live | observer-map (telemetry-only) |
| `node:gateway` | https://gateway.zae.life | live | runtime enforcement |
| `node:verify` | https://zae.life | planned | stateless offline PAP v0.1 verification |
| `node:registry` | https://zae.life | planned | public index of compat-spec and assessor keys |
| `node:spec` | https://zae.life | planned | normative specs and `/llms.txt` |

## Repository index

| Repository | Role | Status | Link |
|---|---|---|---|
| [contract-builder](https://github.com/agent-federation/contract-builder) | Specification — CORE-000 spec, PAP v0.1 packer, trust policy | Active | — |
| [uia](https://github.com/agent-federation/uia) | Specification — UIA-CORE-001@0.3.3 reference implementation | Active | — |
| [pap-verifier](https://github.com/agent-federation/pap-verifier) | Offline Assurance — Tier B PAP v0.1 verifier | Active | — |
| [contract-builder-independent](https://github.com/agent-federation/contract-builder-independent) | Offline Assurance — Phase 2a blind interop harness | Active | — |
| [trust-aware-agent-gateway](https://github.com/agent-federation/trust-aware-agent-gateway) | Runtime Enforcement — MCP `evaluate_delegation` / `discover_agents`, `demo.strict@0.1` | Live | [Demo](https://gateway.zae.life) |

## Live demo

- Hosted demo: [https://gateway.zae.life](https://gateway.zae.life)
- MCP endpoint: `POST https://gateway.zae.life/mcp`

## Control plane

This repository (`.github`) is the workspace control plane: `compat-spec.json` pins cross-repo revisions, `scripts/check-pins.ts` detects drift, and `scripts/verify-federation.ts` runs the three integration gates (`GATE-1`, `GATE-2`, `GATE-3`).
