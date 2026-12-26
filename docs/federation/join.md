# Join the federation

Three tracks: read, contribute, or join as a participant. They have different entry points and different levels of commitment, so pick the one that matches what you want to do.

Being listed is not an endorsement. The federation has no trust authority: identity is not authority, provenance is not proof, and a local policy decision is contextual. The [map](README.md) explains the boundaries and where each project fits.

## Before you start

Read the [map](README.md) and the [integration status](status.md). They take a few minutes and answer most of the questions a new participant asks: what exists, what is pinned, what is only planned, and which documents are canonical.

## Track 1: read and try

You do not need an account or a checkout to see the federation work.

1. Open the [hosted gateway demo](https://gateway.zae.life) and run one of the three scenarios. Each runs a real contract-builder build in the container.
2. Read the [organization profile](https://github.com/agent-federation) for the thesis and the boundaries.
3. Pick the project closest to your question and read its README, especially the section that says what it does **not** claim.
4. If something is inconsistent or a claim does not reproduce, open an issue in the owning repository with the command, the expected result and what you saw. An inconsistency report is a useful contribution.

## Track 2: contribute code or docs

1. Pick a repository and read its `AGENTS.md` (or `CLAUDE.md`) and `CONTRIBUTING.md` first. They carry the local build rules, the commands and the invariants.
2. Branch from `main`; use Conventional Commits; write the pull request in English and link the issue with `Closes #N`.
3. Run the repository's checks before you open the pull request. For this control plane: `bun run typecheck`, `bun run lint`, `bun run check:pins`, `bun run validate:compat-spec`, `bun run validate:contribution`, and `bun run doctor`; add `bun run verify:full` when a pin or a gate is touched. For `dsh-superagent-prototype`: `pnpm check`.
4. A cross-repo contract change must update [`compat-spec.json`](../../compat-spec.json) in the same pull request. Never edit generated views or a sibling repository's lock files by hand.
5. Docs-only pull requests are welcome. Keep claims in the status vocabulary, link a new page from its index, use relative links inside a repository and absolute `https://github.com/...` links across repositories.

The exhaustive version of the control-plane workflow is in [`AGENTS.md`](../../AGENTS.md) and the [control-plane checklist](../../.agent/control-plane-checklist.md).

## Track 3: join as a participant

A **participant** is a repository or an agent instance that publishes a declaration and, if accepted, joins the ecosystem inventory. It is not a trust anchor, and acceptance is not a claim that its capabilities are verified.

The path has six steps. The compatibility manifest and the gate are optional; the rest are what makes the participant visible.

### 3.0 An agent instance is admitted without a pull request

An agent instance does not need an inventory record to be admitted by a gateway. The hosted gateway resolves two documents from the participant's own domain, verifies a proof of possession and stores a local acceptance — with no operator token and no GitHub account:

The whole path is served as one document: `GET https://gateway.zae.life/join` (`text/markdown` regardless
of the `Accept` header, `HEAD` supported). Two read-only helpers make the documents and the proof checkable before
anything is published or registered:

- `POST https://gateway.zae.life/join/init` builds `identity.json` and `profile.json` from **public
  inputs only** — the domain, the ed25519 **public** key and the profile. It never generates, accepts,
  stores or returns a private key.
- `POST https://gateway.zae.life/join/validate` dry-runs an assembled set (`mode: "lint"`) or the
  signed v2 statement (`mode: "registration"`) with the same parsers and verifier this gateway uses
  for admission. It fetches nothing, writes nothing and returns a closed set of finding codes.


1. `GET https://gateway.zae.life/federation/challenge` returns a single-use nonce with a 120 s TTL.
2. `POST https://gateway.zae.life/federation/register` with the v2 resolved body — `participant_id`, `identity_version_id`, `nonce`, `idempotencyKey` and `signature`. The gateway derives `home_domain` from `participant_id`, fetches `https://<home_domain>/.well-known/agent-federation/identity.json` (the UIA `ParticipantRecord` and `IdentityVersionDescriptor`) and `https://<home_domain>/.well-known/agent-federation/profile.json` (the profile from 3.2), verifies the `ed25519` signature over the v2 statement and the profile hash, and records a UIA `LocalAcceptanceRecord` under the `probation` scope.

The contract, the binding rule, the exact request shapes and the full refusal vocabulary are in [`FEDERATION-ADMISSION.md`](https://github.com/agent-federation/trust-aware-agent-gateway/blob/main/docs/FEDERATION-ADMISSION.md) in `trust-aware-agent-gateway`.

What admission is, and is not:

- it is a **local acceptance by one gateway**; it issues no authority, token or credential and invokes no target agent;
- it is **not** an endorsement, a trust score, a membership or a record in the ecosystem inventory;
- the hosted gateway is a **demo** at `https://gateway.zae.life`: availability is not guaranteed and the acceptance lives in that deployment's data volume;
- an agent instance that also wants an inventory record follows 3.3, and a repository participant follows the whole path.

If you would rather hand the preparation to the federation, open a [join request](https://github.com/agent-federation/.github/issues/new?template=join.yml) instead of running the calls yourself.

### 3.1 Decide what the participant is

Two vocabularies are different and must not be collapsed:

- **Ecosystem classification** — `core`, `research` or `experimental` — and **maturity** — `implemented`, `experimental`, `proposed`, `research`, `blocked` or `deprecated`. These describe where the project sits in the inventory. Maturity is project maturity only; it is not specification, conformance, release or deployment status.
- **Participant Profile role** — `worker`, `orchestrator`, `assessor` or `gateway` — describes the role the participant declares for delegation. It is a declaration, not a grant.

The domain is a short lower-kebab label such as `assurance`, `control-plane`, `runtime`, `specification`, `conformance-research` or `external-research`; it groups projects in the profile but is not a trust boundary.

### 3.2 Publish a Participant Profile

The profile is a strict JSON declaration, described by [Participant Profile v0](../../specs/participant-profile.md) and [`specs/profile.schema.json`](../../specs/profile.schema.json).

- At minimum it carries `profile_version`, `role`, `capabilities`, `interfaces` and optional `constraints`. It must **not** carry an identity, keys, credentials, authority claims, signatures or acceptance state.
- A declared capability is a claim, not a grant. An interface is declared, not probed.
- The canonical form is RFC 8785 JCS; the digest is SHA-256 over the canonical UTF-8 bytes. The document is capped at 16,384 bytes and eight containers of nesting.
- A consumer fetches it from the fixed path `https://<home_domain>/.well-known/agent-federation/profile.json`, with HTTPS only, no redirects, resolve-then-pin, blocked address ranges, a five-second budget and `application/json`.

**Attachment has a migration boundary.**

- **Normative target:** `profile_ref` on a UIA `IdentityVersionDescriptor` (UIA-CORE-001 Rev 0.4.0 §3.2.1).
- **Currently pinned compatibility path:** the compatibility manifest pins `UIA-CORE-001@0.3.3`. A 0.3.3 consumer fails closed on a descriptor that carries `profile_ref` (unknown field). Publishers targeting 0.3.3-compatible integrations must use the legacy `urn:agent-federation:profile:sha256:<hash>` alias in `declared_protocols` during the deprecation window. This does not imply that generic UIA 0.3.3 consumers understand or process the federation-specific URN; profile-aware consumers must explicitly implement its migration semantics.
- **Not yet implied by this documentation:** gateway/control-plane adoption of `profile_ref`, the Projection v2 reference-library runtime implementation, and upgrading the federation compatibility pin. Those are separate follow-up work ([UIA #95](https://github.com/agent-federation/uia/issues/95), [UIA PR #98](https://github.com/agent-federation/uia/pull/98)).
- **What to do today:** publish the profile and attach through `profile_ref` when you target 0.4.0. If you need a 0.3.3-compatible integration, use the legacy URN during the deprecation window and do not assume a generic 0.3.3 consumer will understand or process it; profile-aware consumers must implement the migration semantics. Do not present `profile_ref` as a capability that every currently pinned integration already accepts.

Validate your profile, and hash it if you need the digest:

```bash
bun scripts/validate-participant-profile.ts path/to/profile.json
bun scripts/validate-participant-profile.ts --hash path/to/profile.json
```

`bun run validate:profile` checks the committed fixtures and the example profile.

The example [`specs/examples/superagent-agent-federation.profile.json`](../../specs/examples/superagent-agent-federation.profile.json) shows the shape, and the known-answer fixtures are in [`specs/profile/fixtures/`](../../specs/profile/fixtures/).

The **v0 pilot** retrieval gate was demonstrated on 2026-12-21 on the legacy URN path: `https://agents.zae.life/.well-known/agent-federation/profile.json` returned `200 application/json`, the gateway and an independent JCS + SHA-256 calculation agreed on `urn:agent-federation:profile:sha256:cfa775de058fe8ed4d1849532353716035768f83f40aa04eb268db9e76459aee`, a wrong hash returned `422 profile_hash_mismatch`, and an unknown field returned `422 profile_schema_invalid` ([#78 evidence](https://github.com/agent-federation/.github/issues/78#issuecomment-7921871176)). This does not demonstrate the normative `profile_ref` path under UIA-CORE-001 Rev 0.4.0, Projection v2, or a 0.3.3 consumer accepting the newer descriptor shape; the compatibility pin remains `UIA-CORE-001@0.3.3`.

### 3.3 Add the participant to the ecosystem inventory

Add one record to [`architecture-registry.json`](../../architecture-registry.json): a stable lower-kebab `id`, `name`, `purpose`, `classification`, `domain`, `maturity`, `location` and `provenance`. Relationships are optional, but every relationship needs evidence of kind `compat-spec`, `repository` or `issue`.

Do not restate compat-spec fields (`pinnedSha`, `provides`, `consumes`, `contractVersion`, `papVersion`, `checkout`, `trackingRef`) in the registry record. Reference them with evidence instead.

```bash
bun run registry:generate
bun run registry:check
bun run test:registry
```

### 3.4 Join the compatibility manifest (optional)

If the participant's revisions must be pinned for cross-repo verification, add a `repositories` record to [`compat-spec.json`](../../compat-spec.json): `slug`, `role`, `checkout`, `pinnedSha`, `contractVersion`, `provides`, `consumes` and `trackingRef`. Align the top-level `provides`/`consumes`, bump `compat-spec.json.version`, and sync the `compatSpecDigest` in [`specs/examples/gateway.agent-federation.json`](../../specs/examples/gateway.agent-federation.json).

```bash
bun run validate:compat-spec
bun run validate:specs
bun run check:pins
```

CI also enforces the version bump with `bun run check:compat-version --base <ref>`.

This is a **human decision point**: the owner decides whether the repository joins the pinned manifest and approves its role, pin and classification before merge.

### 3.5 Add an integration gate (optional)

If the boundary needs a cross-repo check, add a gate to `integrationGates`: a unique `GATE-N` id, `name`, `description`, `command` and a non-empty `repos` list. Every named repository must already exist in `repositories`. Bump the compat-spec version, sync the example digest, and wire CI if the gate needs a repository that the integration workflow does not clone and install yet.

```bash
bun run validate:compat-spec
bun run validate:specs
bun run doctor
bun run verify:full
```

This is a **human decision point** too: the owner decides whether the check belongs in the shared integration gates.

### 3.6 Leave evidence

A participant change is complete when the pull request carries the evidence, not only the files:

- the issue it closes and the acceptance criteria it meets;
- the checks that ran, with their results;
- the limitations that remain, named;
- if the change touches a contribution contract, a contribution evidence package in the format of [`.agent/contribution/README.md`](../../.agent/contribution/README.md).

The full checklist, including the stop conditions, is in [`AGENTS.md`](../../AGENTS.md). The [operating model](../operating-model.md) explains the roles and the merge policy.

## What you get, and what you do not

| You get | You do not get |
|---|---|
| A record in the ecosystem inventory, and a place in the [map](README.md) | An endorsement, a trust score, or a promise that your claims are true |
| A pin, and a gate if the boundary needs one | Authority over other participants, or a federation-wide trust verdict |
| A profile listing if the repository is public | Availability, conformance or security guarantees |

## Who decides

The owner (`@zaebee`) keeps the human decision points named in [`AGENTS.md`](../../AGENTS.md): a pin advance, a new repository in the compatibility manifest, a new integration gate, and anything that changes what the organization promises. The PM triages and shapes work; workers implement; reviewers review. The [operating model](../operating-model.md) has the full flow and the merge policy.

## Canonical links

- [Federation map](README.md)
- [Integration status](status.md)
- [`compat-spec.json`](../../compat-spec.json)
- [`architecture-registry.json`](../../architecture-registry.json)
- [Participant Profile v0](../../specs/participant-profile.md)
- [Operating model](../operating-model.md)
- [Control-plane checklist](../../.agent/control-plane-checklist.md)
- [Contribution evidence package](../../.agent/contribution/README.md)
