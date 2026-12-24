# Control-plane checklist

Read with [`AGENTS.md`](../AGENTS.md) before changing `agent-federation/.github`.
This checklist is a quick reference, not a source of authority.

## Layout

- `compat-spec.json` — authoritative cross-repo pins (`repositories`, `enginePins`),
  normative profiles (`profiles`), contract boundaries (`provides`/`consumes`),
  `integrationGates`, `links`, and `topology`. Schema: `specs/compat-spec.schema.json`.
- `architecture-registry.json` — ecosystem inventory behind the profile project
  groups; references `compat-spec.json` and must not restate pin fields. See
  `docs/architecture/README.md`.
- `profile/README.md` — public organization profile; project groups and repository
  index are generated blocks, not hand-edited.
- `specs/` — compat-spec schema, discovery schema and example
  (`specs/examples/gateway.agent-federation.json`), Participant Profile v0
  schema/spec/fixtures (`specs/profile.schema.json`, `specs/participant-profile.md`),
  skill-manifest.v0.1 schema (`specs/profiles/skill-manifest.v0.1.schema.json`) with
  fixtures under `specs/examples/skills/`, protocol alignment spec; skill-manifest
  semantics are documented in `docs/profiles/skill-manifest-v0.1.md`.
- `scripts/` — verification and validation tooling (`check-pins.ts`,
  `verify-federation.ts`, `validate-compat-spec.ts`, `validate-specs.ts`,
  `doctor.ts`, `architecture-registry.ts`, `generate-profile-docs.ts`,
  `validate-agent-map.ts`, `validate-agent-tasks.ts`,
  `validate-contribution-evidence.ts`, `validate-participant-profile.ts`,
  `ontology-*.ts`); Bun 1.4+, zero runtime dependencies.
- `docs/architecture/` — registry documentation and generated views
  (`projects.md`, `projects.json`).
- `docs/maturity/` — normative project maturity vocabulary, orthogonal status
  dimensions, JSON Schema (`project-status.schema.json`) and a valid example;
  validated with `bun run validate:maturity`.
- `docs/ontology/` — generated read-only inventory (`inventory.json`) and ontology
  docs; `ontology:environment` diagnostics are never committed.
- `llms.txt` — machine-readable index; must mention the live gateway, and its
  marked repository inventory block is generated from `compat-spec.json`.
- `.agent/` — repository knowledge map (`manifest.json`, `map.json`,
  `invariants.json`, `workflows.json`), contribution evidence format under
  `.agent/contribution/`, contributor task contracts under `.agent/tasks/`, and
  this checklist.
- `.github/workflows/control-plane.yml` — static CI;
  `.github/workflows/integration.yml` — strict pins and integration gates;
  `.github/workflows/automerge.yml` — reusable merge-policy enforcement workflow;
  `.github/workflows/automerge-caller.yml` — this repository's thin caller;
  `.github/workflows/README.md` — workflow inventory and sibling opt-in notes;
  `.github/CODEOWNERS` — ownership of `compat-spec.json` and `.github/`.
- `package.json` — the source of `bun run` commands; `ci:static` mirrors the static
  workflow's `bun run` steps.

## Mandatory checks

- Before opening a PR: `bun run typecheck`, `bun run lint`, `bun run check:pins`,
  `bun run validate:compat-spec`, `bun run validate:contribution`, and
  `bun run doctor` in a full workspace (`bun run doctor` fails by design when
  required sibling checkouts are missing; restore them before running
  `bun run verify:full`).
- Full static pass (CI equivalent): `bun run ci:static`.
- Before `verify:full`: `bun run doctor`; then `bun run verify:full` (strict pins +
  integration gates) when pins, gates, or sibling checkouts are touched.
  `bun run verify:all` runs only the gates and assumes strict pin verification has
  already passed.
- Quick aggregate: `bun run check:all` (`typecheck`, `lint`, `check:pins`,
  `validate:specs`).
- Generated views: check with `bun run docs:check`, `bun run registry:check`, and
  `bun run ontology:check`; regenerate intended changes with
  `bun run docs:generate`, `bun run registry:generate`, or
  `bun run ontology:generate` instead of editing output by hand.

## Pin discipline

- `compat-spec.json` is authoritative for cross-repo pins; `pinnedSha` and engine
  pin commits are 40-hex SHAs.
- `scripts/check-pins.ts` must exit 0; any drift is a hard failure. Skipped required
  inputs are not success; strict verification runs in `bun run verify:full` and the
  integration workflow.
- `integrationGates` are defined in `compat-spec.json` and run by
  `scripts/verify-federation.ts`; a gate's skip output fails closed and verification
  stops at the first failure.
- Cross-repo contract changes must update `compat-spec.json` in the same change and
  bump `compat-spec.json.version` (see #60; until the automation lands the bump is
  enforced by review). Update `specs/examples/gateway.agent-federation.json`
  `pinnedContracts.compatSpecDigest` to the SHA-256 of `compat-spec.json` (plus any
  changed pinned values), or `bun run validate:specs` fails.
- Keep generated and locked artifacts in sibling repositories (`engine.lock.json`,
  `docs/pins.json`) owned by those repositories; never hand-edit them here — open a
  PR there.

## When `compat-spec.json` may change

- Only when deliberately adopting or updating a cross-repo pin, contract boundary
  (`provides`/`consumes`, `contractVersion`), `profiles`, `enginePins`,
  `integrationGates`, `links`, or `topology` — in the same PR as the corresponding
  sibling change or decision.
- Do not change pins merely to make a local failing check pass; first decide whether
  the pin or the checkout is stale.
- After any change: bump `version`, sync the example manifest digest, regenerate
  affected views (`bun run docs:generate`, `bun run registry:generate`), and run the
  validators above. `compat-spec.json` and `.github/` are co-owned under
  CODEOWNERS.

## Never do

- Never print, commit, or paste secrets, credentials, tokens, `.env` values, or
  private Feishu content in files, logs, issues, or PRs.
- Never hand-edit generated artifacts: `docs/architecture/projects.md`,
  `docs/architecture/projects.json`, `docs/ontology/inventory.json`, or the
  generated blocks in `profile/README.md` and `llms.txt`; regenerate them with
  `bun run registry:generate`, `bun run ontology:generate`, or
  `bun run docs:generate`. Never commit `ontology:environment` diagnostics.
- Never hand-edit `lib/`-style build outputs or generated/locked artifacts in
  sibling repositories; change the source in the owning repository and open a PR
  there.
- Never commit sibling checkouts into this repository.
- Never treat a skipped or missing required check as a pass, or weaken or remove
  strict pin or skip-failure behavior.
- Never name a command that is not in `package.json`; verify it exists before
  writing docs or automation. `bun run ci:static` and
  `.github/workflows/control-plane.yml` must stay in parity.
