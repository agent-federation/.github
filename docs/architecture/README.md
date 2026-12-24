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
- [`projects.json`](projects.json) — website-consumable artifact. It carries each project's
  `location` (`kind` distinguishes `repository` from `external`), `relationships` with their
  evidence, and `provenance`, so a consumer can rebuild the architecture graph and explain the
  basis of every record without reading the source registry.
- [`profile/README.md`](../../profile/README.md) project groups (between the generated markers) —
  the organization profile's project inventory.

## Commands

```sh
bun run registry:generate   # validate, then rewrite the three views
bun run registry:check      # validate and fail on invalid data or stale views
bun run test:registry       # validator and generated-view tests
```

CI runs `registry:check` and `test:registry`, so a stale view or an invalid record fails the
control-plane workflow.

## Relationships and evidence

Every relationship carries evidence; an asserted edge without a traceable basis is rejected.
Evidence is structured:

| `kind` | `ref` | Checked by the validator |
|---|---|---|
| `compat-spec` | dot path into `compat-spec.json`; numeric segments index arrays, `key[ID]` selects the array element with that `id` | the path resolves |
| `repository` | `https://` URL | must be an https URL |
| `issue` | `owner/repo#N` or a GitHub URL | must match that shape |

`integration-gate` relationships require `compat-spec` evidence that resolves to an object whose
`id` starts with `GATE-`, and both endpoints must be listed in that gate's `repos`. `technical-dependency`, `integration-gate` and `blocked-by` are the
dependency-bearing types; `conceptual` and `planned-integration` are never rendered as implemented
dependencies.

## Provenance

`provenance` describes the basis of the record's metadata, not the project's quality:

- `verified` — the named source was inspected in this change (file, API response or command) and
  directly supports the record's metadata.
- `declared` — the value comes from the project's own self-description or an in-repo declaration;
  it was read, but the claim was not independently checked.
- `provisional` — a tentative value that still needs review.

None of these assert that an implementation exists, conforms or is secure. `verified` metadata
does not mean verified behaviour or conformance.

## Updating the registry

- **Add a project:** add one record with a stable lower-kebab-case `id`, set
  `provenance.status` to `verified` (checked against the repository) or `declared` (taken from the
  repository's own description), and run `registry:generate`.
- **Remove a project:** set maturity to `deprecated` and keep the record with replacement guidance
  in `purpose` until the project is actually gone; deleting the record silently breaks inbound
  relationship targets (the validator reports them).
- **Supersede a project:** point the old record at the new one with a `planned-integration` or
  `conceptual` relationship and mark the old one `deprecated`.

## Status dimensions

Project maturity uses the canonical vocabulary defined in
[Federation project maturity and status vocabulary](../maturity/README.md)
(`implemented`, `experimental`, `proposed`, `research`, `blocked`, `deprecated`).
That document is normative for project maturity and for the separate
specification, conformance, release and deployment dimensions; it also defines
the allowed dimension values, required evidence, and non-implications. Project
maturity is deliberately **not** specification status, conformance, release or
deployment status; those dimensions are orthogonal and are not collapsed into
this field.

A record may carry an optional `status` block with those orthogonal dimensions, each an entry
`{state, ref?}`:

```json
"status": { "deployment": { "state": "hosted-demo", "ref": "https://gateway.zae.life" } }
```

- Known dimensions are `specification`, `conformance`, `release` and `deployment`; unknown ones
  are rejected.
- `state` is lower-kebab-case and must not repeat a maturity value: the validator rejects
  `"state": "experimental"`, because maturity already says that.
- `ref` is optional evidence, a parsed `https:` URL.
- An entry has exactly `state` and optional `ref`; unknown fields are rejected.
- A dimension that does not apply is omitted, never filled with a placeholder. An empty
  `status: {}` block is rejected: omit the field instead.
- State vocabularies belong to their dimension and are descriptive, not proofs: `operating` or
  `hosted-demo` says what is deployed, not that it conforms or is secure, and never becomes a
  federation-wide trust verdict.

### Vocabulary integration boundary

The registry already consumes the canonical maturity identifiers above. The
registry's current `status` states are provisional and free-form
(`hosted-demo`, `operating`, `blind-snapshot`); they have not been relabeled.
Enforcing the canonical dimension state enums from
[the vocabulary document](../maturity/README.md) in
`scripts/architecture-registry.ts` and migrating existing records with
per-record evidence is **out of scope** for the vocabulary change (#35) and is
left as follow-up. The current rule that rejects any state repeating a maturity
word (including `proposed` and `blocked`) is likewise provisional: the
canonical dimension vocabularies are scoped by dimension and intentionally use
`proposed` for specification status and `blocked` for conformance and release
status.
