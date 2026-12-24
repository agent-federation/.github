# agent-federation/.github

Organization showcase and workspace control plane for [`agent-federation`](https://github.com/agent-federation).

- Public landing page: [`profile/README.md`](./profile/README.md)
- Compatibility matrix: [`compat-spec.json`](./compat-spec.json)
- Cross-repo verification: [`scripts/`](./scripts)

## Quick start

```bash
bun install
bun run typecheck
bun run lint
bun run check:pins
bun run doctor        # local-environment preflight before verify:full
bun run verify:full   # strict pins + GATE-1/GATE-2/GATE-3
```

## Key files

- `compat-spec.json` — single source of truth for pins, normative profiles, contract boundaries, and integration gates.
- `specs/profile.schema.json` / `specs/participant-profile.md` — Participant Profile v0 schema, canonical hash, retrieval rules, and fixtures.
- `specs/profiles/skill-manifest.v0.1.schema.json` / `docs/profiles/skill-manifest-v0.1.md` — skill-manifest.v0.1 schema, semantics, fixtures, and package-inventory validator.
- `scripts/check-pins.ts` — detects pin drift across sibling checkouts.
- `scripts/doctor.ts` — diagnoses the local environment before `verify:full` (siblings, pins, dependencies, Bun version, engine worktree).
- `scripts/verify-federation.ts` — runs the cross-repo integration gates.
- `docs/federation/` — the [federation map](./docs/federation/README.md), [integration status](./docs/federation/status.md) and [join path](./docs/federation/join.md).
- [`docs/contribution-protocol/`](./docs/contribution-protocol/README.md) — AGENT-FEDERATION-CONTROL-PLANE-002 contribution protocol slice: discover, understand, contract, execute/verify, report, trust boundary, worked example and open questions.
- [`docs/maturity/README.md`](./docs/maturity/README.md) — canonical project maturity vocabulary, orthogonal status dimensions, and the [project status schema](./docs/maturity/project-status.schema.json) with a valid example; validated by `bun run validate:maturity`.
- `.agent/contribution/README.md` — Contribution Evidence Package format (claims, checks, provenance, limitations).
- `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md` — org-wide governance defaults.
- `.github/workflows/` — static validation and integration workflows.

## Links

- Hosted demo: https://gateway.zae.life
- MCP endpoint: `POST https://gateway.zae.life/mcp`
