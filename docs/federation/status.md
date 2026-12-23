# Integration status

What is pinned, what is gated, and what is still only a plan.

This page is a **view**, not a source of truth. [`compat-spec.json`](../../compat-spec.json) is canonical for pins, `provides`/`consumes` and gates; [`architecture-registry.json`](../../architecture-registry.json) is canonical for the ecosystem inventory and its relationships. If this page and either file disagree, the file wins and this page is a bug.

## How to read the status

| Term | Meaning |
|---|---|
| **Pinned** | A revision is recorded in `compat-spec.json` and checked by `bun run check:pins` (strict in `verify:full`). The pin says which revision the control plane expects, not that the code is correct or secure. |
| **Gated** | An integration gate in `compat-spec.json` exercises the boundary and runs in `bun run verify:full`. A missing, skipped or neutral check is not a pass. |
| **Planned** | Named in the roadmap, an RFC or a specification, with no implementation wired in. |
| **Conceptual** | A registry relationship that records a direction of travel, not an implemented dependency. |
| **External** | Developed outside the organization and listed for context, not as an integrated participant. |

## Pinned repositories

Five repositories are in the compatibility manifest. The `Provides` and `Consumes` columns are the exact strings from [`compat-spec.json`](../../compat-spec.json), with an empty list shown as `—`; the `Pin` column is shortened for readability and the full values are in that file.

| Repository | Role | Pin | Version | Provides | Consumes | Gates |
|---|---|---|---|---|---|---|
| [contract-builder](https://github.com/agent-federation/contract-builder) | Specification | feafdfd3b41b | 0.1.0 | CORE-000 spec, PAP v0.1 packer (pack:core000), trust policy + gate | — | GATE-2, GATE-3 |
| [uia](https://github.com/agent-federation/uia) | Specification | ffe2e91c0331 | UIA-CORE-001@0.3.3 | UIA-CORE-001 reference implementation, engine lock for CORE-001 build | contract-builder engine (d44f585481bdbfcea9852d45f1b7eacb05baf750) | GATE-1, GATE-3 |
| [pap-verifier](https://github.com/agent-federation/pap-verifier) | Offline assurance | 4cd1d8d2edf5 | PAP v0.1 and v0.2 verifier (Tier B) | offline PAP v0.1 and v0.2 verification (pap verify) | contract-builder PAP v0.1 packages | GATE-2 |
| [contract-builder-independent](https://github.com/agent-federation/contract-builder-independent) | Offline assurance | c568051f6a4b | Phase 2a blind interop harness | blind interop harness (prepare_blind_run / verify_snapshot) | contract-builder PAP v0.1 packages, pap-verifier | — (pinned; no gate) |
| [trust-aware-agent-gateway](https://github.com/agent-federation/trust-aware-agent-gateway) | Runtime enforcement | c27fab7d40b1 | MCP evaluate_delegation / discover_agents, demo.strict@0.1 | MCP evaluate_delegation, MCP discover_agents, hosted demo (https://gateway.zae.life) | contract-builder (feafdfd3b41b7b0c67bf1410fadf3ad38f18ef33), uia (ffe2e91c033100c84ecf6414ab180a45b32ed058) | GATE-3 |

## Integration gates

| Gate | Name | Repositories | Description (from `compat-spec.json`) |
|---|---|---|---|
| GATE-1 | UIA CORE-001 check | uia, contract-builder | Build and verify the UIA CORE-001 draft against the pinned contract-builder engine. |
| GATE-2 | CB->PAP pack & verify roundtrip | contract-builder, pap-verifier | Pack a CORE-000 PAP v0.1 package with contract-builder and verify it with pap-verifier. |
| GATE-3 | Gateway end-to-end demo | trust-aware-agent-gateway, contract-builder, uia | Run the trust-aware-agent-gateway demo against real pinned CB and UIA checkouts. |

Run `bun run verify:full` for strict pins plus all gates. `bun run verify:all` runs only the gates and assumes strict pin verification has already passed. A skip signal fails closed.

## What is not integrated yet

These are the honest gaps. They are listed here so a reader does not have to infer them from the code.

- **dsh-superagent is not in the compatibility manifest.** It operates the repositories under local policy, dispatch and review, but it has no UIA identity, no Gateway `evaluate_delegation` call, no PAP verification and no registry client. Its own [federation boundary audit](https://github.com/agent-federation/dsh-superagent-prototype/blob/main/docs/012-federation-boundary.md) records the exact mapping and the missing boundaries.
- **Participant Profile retrieval is not demonstrated end to end.** The v0 schema, the JCS + SHA-256 canonical form, the reference validator and the fixtures exist. The `PROFILE-STAGING-RETRIEVAL` gate is open: a staging `home_domain` serving the profile, gateway retrieval with the fetch policy, and gateway rejection of a hash mismatch or an unknown field are not yet shown. See [Participant Profile v0 §5.1](../../specs/participant-profile.md#51-deferred-mandatory-integration-gate-profile-staging-retrieval).
- **The planned nodes are not deployed.** `node:verify`, `node:registry` and `node:spec` are `planned` in the topology. The hosted gateway is a demo: it is reachable today, but its availability is not guaranteed and it carries no trust guarantees.
- **`contract-builder-independent` is pinned but not gated.** Its relationship to contract-builder and pap-verifier is an `evidence-flow` in the registry, not an integration gate.
- **The v2 and p2b independent implementations are conceptual relationships.** They point at `contract-builder-independent` as a direction of travel; they are not wired into a gate. The external `p-e` project is listed for context.

## Status dimensions

The registry deliberately keeps several dimensions apart. Do not collapse them into one word:

- **Maturity** (`implemented`, `experimental`, `proposed`, `research`, `blocked`, `deprecated`) is project maturity. It is not specification, conformance, release or deployment status.
- **Provenance** (`verified`, `declared`, `provisional`) describes the basis of the record's metadata, not the quality or behaviour of the project. `verified` metadata does not mean verified behaviour or conformance.
- **Status block** dimensions (`specification`, `conformance`, `release`, `deployment`) are orthogonal and descriptive. `hosted-demo` says what is deployed, not that it conforms or is secure.
- **Pinned and gated** say what the control plane checks. They do not say that a project is trusted, endorsed, or safe to delegate to.

## Refreshing this page

1. Change [`compat-spec.json`](../../compat-spec.json) or [`architecture-registry.json`](../../architecture-registry.json) first, in the same pull request.
2. A change to pins, `provides`/`consumes`, gates or topology must bump `compat-spec.json.version`; `bun run check:compat-version` enforces it.
3. Run `bun run registry:generate` and `bun run docs:generate` if a generated view changes.
4. Run `bun run check:pins`, `bun run validate:compat-spec`, `bun run validate:specs`, `bun run registry:check`, `bun run docs:check`, and `bun run verify:full`.
5. Update this page in the same pull request. Do not mark a pin or a gate current on this page while the JSON says otherwise.
