# Contributing

Thanks for contributing to `agent-federation`. This repository is the organization
showcase and control plane; most feature work happens in the sibling repositories.

## Getting started

1. Fork or branch from `main`.
2. Install Bun 1.4+: `curl -fsSL https://bun.sh/install | bash`.
3. Run checks: `bun run typecheck && bun run lint && bun run check:pins`.

## Pull requests

- Use Conventional Commits (`type(scope): subject`).
- Keep PRs focused and small.
- Update `compat-spec.json` when changing cross-repo pins or contracts.
- Link issues with `Closes #N`.

## Code style

- TypeScript, strict mode.
- Format with Biome (`bun run format`).
- No external runtime dependencies in `scripts/`.

## Reporting issues

Open an issue in the relevant repository with reproduction steps.
