# AGENTS.md — agent-federation control plane

## Scope

This repository is the organization showcase and workspace control plane for
`agent-federation`. It owns:

- `profile/README.md` — public organization landing page.
- `compat-spec.json` — single source of truth for cross-repo pins and integration gates.
- `scripts/` — cross-repo verification tooling (Bun 1.4+, zero runtime deps).
- Governance files inherited by org repos lacking their own.

## Repository boundaries

- Do not commit sibling checkouts (`../contract-builder`, `../uia`, etc.) here;
  they are separate repositories.
- Cross-repo contract changes **must** update `compat-spec.json` (pins, provides/
  consumes, or integration gates) in the same change.
- Never edit generated/locked artifacts in sibling repos from here; open PRs there.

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
   verification or the integration gates.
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
  `provides`, `consumes`, `enginePins`, `integrationGates`, `links`, or `topology`
  must increase `compat-spec.json.version` in the same PR. `bun run check:compat-version`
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
