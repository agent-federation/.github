# Repository Knowledge Map

This directory contains descriptive, machine-readable metadata for `agent-federation/.github`.

## Purpose

The Repository Knowledge Map helps humans and coding agents discover repository structure, important contracts, invariants, and verification workflows before making changes.

It is discovery metadata. It is not a source of authority, permission system, identity system, or trust decision mechanism.

## Files

- `manifest.json` — entry point and authoritative source references.
- `map.json` — repository components and relationships.
- `invariants.json` — important repository invariants and their evidence status.
- `workflows.json` — existing contributor and verification workflows.
- `schemas/` — JSON Schemas for the four knowledge files.

## Authoritative sources

The Knowledge Map references, but does not replace, authoritative sources:

- `compat-spec.json` for pins, contracts, topology, and integration gates.
- `package.json` for commands and dependencies.
- `AGENTS.md` for contributor instructions.
- CI workflow files for actual CI execution.

## Validation

Run:

```bash
bun run validate:agent-map
```

Bounded contribution task specifications are documented in [tasks/README.md](tasks/README.md)
and validated with `bun run validate:agent-tasks`.

This validates the four JSON documents against their schemas and performs basic semantic checks.

## Updating

Update the Knowledge Map when repository structure, commands, invariants, or workflows change. Keep statements evidence-backed and mark unknown information explicitly. Do not claim enforcement or verification that is not implemented.
EOF
