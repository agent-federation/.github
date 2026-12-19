# Architecture registry (prototype)

`architecture-registry.json` is the federation ecosystem inventory: one record per project with a
stable id, purpose, classification, domain, maturity, location, optional specifications,
documentation, typed relationships and metadata provenance.

`compat-spec.json` remains canonical for compatibility pins, normative profiles and integration
gates. Registry records **reference** it and must not restate its values (`pinnedSha`, `provides`,
`consumes`, `contractVersion`, `trackingRef`); the validator rejects those fields.

## Generated views

Do not edit these by hand:

- [`projects.md`](projects.md) — human-readable inventory grouped by classification.
- [`projects.json`](projects.json) — website-consumable project artifact.

## Commands

```sh
bun run registry:generate   # validate, then rewrite both views
bun run registry:check      # validate and fail on invalid data or stale views
```

## Updating the registry

- **Add a project:** add one record with a stable lower-kebab-case `id`, set
  `provenance.status` to `verified` (checked against the repository) or `declared` (taken from the
  repository's own description), and run `registry:generate`.
- **Remove a project:** set maturity to `deprecated` and keep the record with replacement guidance
  in `purpose` until the project is actually gone; deleting the record silently breaks inbound
  relationship targets (the validator reports them).
- **Supersede a project:** point the old record at the new one with a `planned-integration` or
  `conceptual` relationship and mark the old one `deprecated`.
- **Relationships:** `technical-dependency`, `integration-gate` and `blocked-by` require evidence
  (a `compat-spec.json` path or a primary source). `conceptual` and `planned-integration` are never
  rendered as implemented dependencies.

## Status dimensions

Project maturity uses the vocabulary proposed in #35 (`implemented`, `experimental`, `proposed`,
`research`, `blocked`, `deprecated`). It is deliberately **not** specification status, conformance,
release or deployment status; those dimensions are orthogonal and are not collapsed into this
field. A record may reference them through `documentation` until a dedicated status block is
designed.
