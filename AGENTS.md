# AGENTS.md — agent-federation control plane

## Scope

This repository is the organization showcase and workspace control plane for
`agent-federation`. It owns:

- `profile/README.md` — public organization landing page.
- `compat-spec.json` — single source of truth for cross-repo pins, normative profiles, and integration gates.
- `scripts/` — cross-repo verification tooling (Bun 1.4+, zero runtime deps).
- Governance files inherited by org repos lacking their own.

## Repository boundaries

- Do not commit sibling checkouts (`../contract-builder`, `../uia`, etc.) here;
  they are separate repositories.
- Cross-repo contract changes **must** update `compat-spec.json` (pins, provides/
  consumes, or integration gates) in the same change.
- Never edit generated/locked artifacts in sibling repos from here; open PRs there.

## Federation surfaces

Discovery in this organization has more than one surface, and each answers a different question:

- **declared** — the Participant Profile v0 (`.github#47`): role, interfaces, capabilities, constraints. A claim.
- **announced** — the signed announcement v1 (`dsh-superagent-prototype#162`), moved by a transport
  (`#172`): freshness of a self-assertion. Not admission.
- **admitted** — a UIA §9.1 `LocalAcceptanceRecord` under `probation`, written by one gateway. Not
  membership.
- **dormant or present** — presence, checkpoint and habitat kinds (`dsh-superagent-prototype#223`,
  design only). Not authority.

A new directory, index or registry surface states which of these it shows, and never merges them
into one list, one score or one membership rule. The machine-readable form is
`INV-SURFACES-NOT-MERGED` in [`.agent/invariants.json`](.agent/invariants.json); the design that
motivated it is `docs/MEMBER-DISCOVERY.md` in `trust-aware-agent-gateway`.

### When to read the knowledge files

The [`.agent/`](.agent/) knowledge map is normative, not decoration, and `bun run validate:agent-map`
keeps it schema-valid. Read the right file before the change, not after:

| Before you | Read |
|---|---|
| change a component, a script or its wiring | [`.agent/map.json`](.agent/map.json) — components and repository relationships |
| add or change a workflow, a check or a gate | [`.agent/workflows.json`](.agent/workflows.json) and `.github/workflows/` |
| claim a rule, or add one | [`.agent/invariants.json`](.agent/invariants.json) — and record the new rule there |
| plan a cross-repository change | `compat-spec.json` and [`.agent/map.json`](.agent/map.json) |

## Control-plane checklist

Read [`.agent/control-plane-checklist.md`](.agent/control-plane-checklist.md) before
changing the control plane. It lists where things live, the mandatory checks, pin
discipline, and the never-do list.

## Decision tree

Start from the evidence below; restore a local checkout when the pin is right, and
stop at the human decision point before changing shared contract data. Never edit
generated or locked artifacts by hand — regenerate them or open a PR in the owning
sibling repository.

### Drift (`check:pins` fails)

**Evidence:** run `bun run check:pins` and `bun run doctor`. Read the failing lines
against `compat-spec.json` (`repositories.<name>.pinnedSha`,
`enginePins.uia-core-001.commit`), the sibling's git HEAD and status, the gateway's
`docs/pins.json` (`contract-builder.sha`, `uia.sha`), and the UIA
`contracts/core-001/engine.lock.json` commit.

**Commands:** `bun run check:pins`, `bun run doctor`, `bun run validate:compat-spec`,
`bun run validate:specs`, `bun run ci:static`, `bun run verify:full`.

- **Moved checkout, pin still correct:** restore the sibling working tree to its
  `pinnedSha` (fetch the commit if necessary). Do not edit `compat-spec.json`.
- **Moved pin (intended advance):** confirm the target commit in the sibling repo,
  update `compat-spec.json` (`pinnedSha` and any affected `contractVersion`,
  `provides`/`consumes`, or `enginePins`), bump `compat-spec.json.version`, and
  update `specs/examples/gateway.agent-federation.json` (`pinnedContracts`
  `compatSpecDigest` plus any changed engine/identity values) so
  `bun run validate:specs` passes. If registry relationships or generated views
  change, regenerate with `bun run registry:generate` and `bun run docs:generate`.
  Version/changelog automation is tracked in #60; until it lands the version bump
  is enforced by review.
- **Lock/pins file disagrees:** do not edit `engine.lock.json` or `docs/pins.json`
  here. Open a PR in the owning sibling repo to regenerate/update it, or update
  `compat-spec.json` only when the pin decision is to follow it.
- **Missing checkout or pin input:** restore/clone the sibling at `pinnedSha`;
  strict verification fails on missing or skipped inputs.

**Stop conditions:** a non-zero `check:pins` is a hard failure, and a skip is not a
pass. Never hand-edit generated or locked artifacts (sibling locks/pins or local
generated views) or `lib/`-style build output. Never commit sibling checkouts into
this repository; open PRs in the sibling repo.

**Human decision point:** a person decides whether drift is an intended pin advance
— including any contract-boundary, gate, or version change — before
`compat-spec.json` changes. Restoring a checkout to the existing pin needs no
decision. CODEOWNERS covers `compat-spec.json` and `.github/`.

### New repository

**Evidence:** read the sibling repository's README, package metadata, and contract
docs; confirm its slug, role, `contractVersion`, `provides`/`consumes`, tracking
ref, and the commit to pin. Check whether any existing gate or topology node
references it.

**Commands:** `bun run registry:generate`, `bun run docs:generate`,
`bun run validate:compat-spec`, `bun run validate:specs`,
`bun run validate:agent-map`, `bun run registry:check`, `bun run docs:check`,
`bun run check:pins`, `bun run doctor`, `bun run ci:static`, and
`bun run verify:full` when gates are affected.

1. Clone the sibling beside this checkout at the path recorded in its `checkout`
   field and check out the chosen `pinnedSha`. Do not commit it here.
2. Add its `repositories` record in `compat-spec.json` (`slug`, `role`,
   `checkout`, `pinnedSha`, `contractVersion`, `provides`, `consumes`,
   `trackingRef`), align top-level `provides`/`consumes` and any affected
   `enginePins` or `integrationGates[].repos`, bump `compat-spec.json.version`,
   and sync `specs/examples/gateway.agent-federation.json` (`pinnedContracts`
   digest and values).
3. Add its project record in `architecture-registry.json` (stable lower-kebab
   `id`, `name`, `purpose`, `classification`, `domain`, `maturity`, repository
   `location`, and `provenance`). Do not restate compat-spec fields (`pinnedSha`,
   `provides`, `consumes`, `contractVersion`, `papVersion`, `checkout`,
   `trackingRef`) in the registry record; reference compat-spec values with
   evidence instead.
4. Do not hand-edit generated views. `profile/README.md` project groups come
   from the architecture registry via `bun run registry:generate`; its repository
   index and the marked repository inventory block in `llms.txt` come from
   `compat-spec.json` via `bun run docs:generate`. Preserve the hand-curated
   `llms.txt` sections and non-compat-spec repository pointers outside the marked
   block. Update any gate that uses the repository and wire CI if
   `.github/workflows/integration.yml` must clone and install the new sibling.
5. Run the validators above; `registry:check` requires every compat-spec
   repository to appear in the registry.

**Stop conditions:** `validate:compat-spec` rejects unknown or duplicate
references, and `registry:check`/`docs:check` reject stale or invalid views. Never
hand-edit generated profile or registry views, duplicate compat-spec pins in the
registry, or commit the sibling checkout.

**Human decision point:** a person decides whether the repository joins the pinned
compatibility manifest and approves its role, pin, and profile
classification/maturity before merge (CODEOWNERS review).

### New gate

**Evidence:** identify the cross-repo contract boundary the gate proves, the
sibling repositories and commands it needs, and whether each repository already
exists under `repositories` in `compat-spec.json`. Read
`scripts/verify-federation.ts` and `.github/workflows/integration.yml`: gates run
in order, stop at the first failure, and fail closed on any output containing a
skip signal.

**Commands:** `bun run validate:compat-spec`, `bun run validate:specs`,
`bun run doctor`, `bun run registry:generate`, `bun run registry:check`,
`bun run ci:static`, `bun run verify:full`.

1. Add the gate to `compat-spec.json` `integrationGates` with unique `id`
   (`GATE-N`), `name`, `description`, `command`, and non-empty `repos`. Every repo
   named in `repos` must exist in `repositories`; bump `compat-spec.json.version`
   and sync the example manifest digest.
2. If the gate establishes a dependency in the architecture registry, update the
   relationship with `integration-gate` evidence that resolves to the gate in
   `compat-spec.json`, then run `bun run registry:generate`.
3. Wire CI if needed: `.github/workflows/integration.yml` clones and installs a
   fixed sibling list before `bun run verify:all`, so add any new repository there.
4. Run `bun run verify:full` locally (strict pins + all gates) and
   `bun run ci:static`; `bun run verify:all` runs only gates and assumes strict pin
   verification has already passed.

**Stop conditions:** any failing gate or missing checkout fails verification; a
skip signal fails closed. Never bypass strict pin verification, suppress a skip,
or edit sibling generated outputs to make a gate pass.

**Human decision point:** a person decides whether the check belongs in the shared
integration gates and approves the `compat-spec.json`/workflow change before merge
(CODEOWNERS review).

## Worktree + PR workflow

1. Branch from `main`: `feat/<slug>` or `fix/<slug>`.
2. Make focused changes; keep commits atomic.
3. Run locally before opening a PR:
   - `bun run typecheck`
   - `bun run lint`
   - `bun run check:pins`
   - `bun run validate:compat-spec`
   - `bun run validate:contribution`
   - `bun run doctor` (local preflight before `bun run verify:full`)

   `bun run doctor` diagnoses sibling checkouts, pinned HEADs, dependencies, the
   Bun version, and engine worktree availability. It does not replace strict pin
   verification or the integration gates; in a partial checkout without the pinned
   siblings it fails by design, so restore the checkouts before treating the
   environment as ready.
4. Open a PR against `main` with a Conventional Commits title and `Closes #N`.

Static aggregates reuse the scripts above:
- `bun run check:all` — `typecheck`, `lint`, `check:pins`, and `validate:specs`.
- `bun run ci:static` — the static validation workflow (`.github/workflows/control-plane.yml`).
- `bun run verify:full` remains the complete local entrypoint (strict pins + integration gates).

## Conventional Commits

Use `type(scope): subject` (e.g. `chore(control-plane): ...`, `feat(gateway): ...`).
Reference issues with `Closes #N` in the PR body.

## Version discipline

- Any change to `repositories` (including per-repository `provides`/`consumes`),
  `profiles`, `provides`, `consumes`, `enginePins`, `integrationGates`, `links`, or
  `topology` must increase `compat-spec.json.version` in the same PR. `bun run check:compat-version`
  enforces this in CI against the PR base SHA, naming the changed sections and the
  current version; `bun run test:compat-version` covers its pure helpers.
- Run `bun run check:compat-version --base <ref>` locally. `bun run ci:static` also
  runs it and resolves the base ref from `--base`, then `COMPAT_BASE_REF`, then
  `origin/main`, then `main`; make sure one is available (or set `COMPAT_BASE_REF`)
  before running `ci:static`.

## Pin discipline

- `compat-spec.json` pins are authoritative for this control plane.
- `scripts/check-pins.ts` must exit 0; any drift is a hard failure.
- Integration gates (`GATE-1`, `GATE-2`, `GATE-3`) are defined in `compat-spec.json`
  and executed by `scripts/verify-federation.ts`; a skip counts as a failure.
- `verify:all` runs only the integration gates and assumes strict pin verification
  has already passed. Use `verify:full` for the complete cycle (strict pins + gates).

## Release automation

- `compat-spec.json` is versioned with release-please in manifest mode (`release-please-config.json`, `.release-please-manifest.json`, and `.github/workflows/release-please.yml`). The release PR updates `CHANGELOG.md`, the manifest, and `compat-spec.json.version` through the `extra-files` JSON updater (`jsonpath: "$.version"`). It also refreshes `pinnedContracts.compatSpecDigest` in `specs/examples/gateway.agent-federation.json` so `bun run validate:specs` stays green.
- The release workflow mints a GitHub App installation token from repository variable `RELEASE_PLEASE_APP_ID` and secret `RELEASE_PLEASE_APP_PRIVATE_KEY` (contents, pull-requests and issues write access) and uses it for release-please, the digest-refresh checkout, and the push, so the Release PR and digest commit trigger normal CI.
