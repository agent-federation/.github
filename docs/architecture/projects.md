# Architecture registry view

> Generated from `architecture-registry.json` by `scripts/architecture-registry.ts`. Do not edit by hand.

Maturity is project maturity only: it is not specification status, conformance, release or deployment status. Compatibility pins and integration gates live in `compat-spec.json`.

## Core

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

## Research

| Project | Domain | Maturity | Purpose |
|---|---|---|---|
| [contract-builder-independent-go-v2](https://github.com/agent-federation/contract-builder-independent-go-v2) | conformance-research | Research | Independent Go implementation for PAP and cross-language contract conformance research. |
| [contract-builder-independent-py-v2](https://github.com/agent-federation/contract-builder-independent-py-v2) | conformance-research | Research | Independent Python implementation for PAP and cross-language contract conformance research. |
| [contract-builder-independent-rs-v2](https://github.com/agent-federation/contract-builder-independent-rs-v2) | conformance-research | Research | Independent Rust implementation for PAP and cross-language contract conformance research. |
| [P-E (Pollen Event Protocol)](https://github.com/zaebee/p-e) | external-research | Research | External research on a provenance layer and conformance runs; developed outside the organization. |

## Experimental

| Project | Domain | Maturity | Purpose |
|---|---|---|---|
| [contract-builder-independent-go-p2b](https://github.com/agent-federation/contract-builder-independent-go-p2b) | blind-implementation | Experimental | Independent experimental Go implementation of the three PAP v0.1 required checks (Phase 2b blind-lab handoff). |
| [contract-builder-independent-py-p2b](https://github.com/agent-federation/contract-builder-independent-py-p2b) | blind-implementation | Experimental | Independent experimental Python implementation of the three PAP v0.1 required checks (Phase 2b blind-lab handoff). |
| [contract-builder-independent-rs-p2b](https://github.com/agent-federation/contract-builder-independent-rs-p2b) | blind-implementation | Experimental | Independent experimental Rust implementation of the three PAP v0.1 required checks (Phase 2b blind-lab handoff). |
