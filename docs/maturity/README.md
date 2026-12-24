# Federation project maturity and status vocabulary

Status: **normative** (vocabulary version 0.1)

- Machine-readable schema: [`project-status.schema.json`](./project-status.schema.json)
- Valid example: [`examples/implemented-proposed-release-blocked.json`](./examples/implemented-proposed-release-blocked.json)
- Validator: `bun run validate:maturity`; tests: `bun run test:maturity`

This document is the canonical definition of **project maturity** and the
orthogonal status dimensions for `agent-federation` projects. It implements
[#35](https://github.com/agent-federation/.github/issues/35) and is the
definition the architecture registry ([#36](https://github.com/agent-federation/.github/issues/36))
consumes. It assigns no status to any project by itself and is not evidence
that a status claim is true.

Machine identifiers are lower-kebab-case (`implemented`, `experimental`, ...),
matching the `maturity` field in [`architecture-registry.json`](../../architecture-registry.json)
and the enum in the schema. Prose and generated views display the same values
in Title Case (`Implemented`, `Experimental`, ...). No other casing, synonym,
or composite label is valid in machine-readable records.

A label is a descriptive claim about a project, not a trust, quality, security,
or conformance verdict. Validating a status record proves only that the
required evidence references are present and structurally valid, not that the
underlying claims are true.

## Project maturity

Project maturity is one required dimension with exactly one of six values. It
describes what the project currently is; it never substitutes for
specification, conformance, release, or deployment status.

| Machine ID / display | Definition | Required evidence | Non-implications |
|---|---|---|---|
| `implemented` / Implemented | A concrete implementation exists and its documented scope is available for use or inspection. | At least one link to the implementation at a stated revision or artifact, plus a scope statement saying what is available (`maturityEvidence`). | Does not imply a ratified or even proposed specification, conformance, a release, deployment, production readiness, support, interoperability, or adoption. |
| `experimental` / Experimental | A working prototype or demonstrator exists, but its behavior, interfaces, or intended use remain exploratory. | At least one link to the prototype or demo and its stated exploratory scope or limitations. | Does not imply stability, compatibility, conformance, release readiness, production support, or a committed roadmap. |
| `proposed` / Proposed | A project or initiative has a defined proposal or design, but the relevant implementation is not yet delivered. | At least one link to the proposal or design and a statement that implementation is not delivered. | Does not imply an implementation, a delivery schedule, acceptance, ratification, or active development. This is not the specification status `proposed`. |
| `research` / Research | Exploratory investigation, analysis, or reference material; not necessarily intended as a shippable implementation. | At least one link to the research artifact (report, study, notebook, or dataset) and its question or scope. | Does not imply an implementation, product commitment, conformance, release, or deployment. |
| `blocked` / Blocked | Project progress or adoption is explicitly blocked by an unresolved dependency, decision, or prerequisite. The blocker is traceable. | The root `blocker` field MUST link to the unresolved blocker (issue, decision record, or dependency) and identify what is blocked. `maturityEvidence` is also required. | Does not imply that no implementation exists, that the project is low quality, or that the blocker cannot be resolved. Not a synonym for another maturity value. |
| `deprecated` / Deprecated | No longer recommended for new use. Existing use may continue. Replacement or migration guidance is provided where applicable. | A deprecation notice or decision link in `maturityEvidence`, and the root `migration` field MUST contain replacement or migration guidance, or an explicit statement that no replacement exists. | Does not imply the code is deleted, the release is yanked, the project is unmaintained, a security incident occurred, or historical evidence is invalid. |

### Choosing between adjacent values

- `proposed` means no implementation is delivered yet; a working prototype is
  `experimental`; an available implementation with documented scope is
  `implemented`.
- `research` is chosen when the primary output is investigation or reference
  material. When the primary output is a working prototype or demonstrator,
  use `experimental` even if it was built for research.
- `blocked` is used when the project's own progress or adoption is blocked. If
  only one orthogonal dimension is blocked (for example a pending release),
  keep `maturity` at the underlying value and set that dimension's state to
  `blocked` with the blocker as its `ref`.
- `deprecated` is chosen when new use is no longer recommended. If a published
  artifact is withdrawn from recommended use while the project continues, use
  release status `yanked`, not maturity `deprecated`.
- Do not infer one dimension from another, and do not upgrade a label in
  anticipation of future work. A generator may render a declared value; it
  must not infer or change one.

## Orthogonal status dimensions

These four dimensions are separate from project maturity and from each other.
A record may assert any combination of them. Each dimension that applies is
represented in the schema as an entry under `status`:

```json
"status": {
  "release": { "state": "blocked", "ref": "https://example.org/blocker" }
}
```

An entry has exactly `state` (required) and `ref` (required in this schema): a
canonical state value and an `https://` evidence reference. A dimension that
does not apply is omitted, never filled with `"unknown"`, `"none"`, or a
placeholder. Omitting a dimension means "not asserted", not "not applicable".
State meanings are scoped by their dimension: a word that also appears
elsewhere, such as `proposed` (specification) or `blocked` (conformance,
release), gets its meaning from its dimension and is not a project maturity
value.

### Specification status — `specification`

The status of the normative specification associated with the project. It is
never a statement about an implementation.

| State | Definition | Evidence in `ref` | Non-implications |
|---|---|---|---|
| `draft` | Under active authoring; not yet published for adoption. | A revision of the draft. | Not rejected; no implementation implied. |
| `proposed` | Published for review or adoption; not yet ratified. | The proposal or review record. | Does not imply ratification, implementation, or conformance. |
| `ratified` | Adopted as normative by the responsible governance process. | The ratification decision and ratified revision. | Does not imply implementation, conformance, release, or deployment. |
| `superseded` | Replaced by a later specification or revision. | The replacement specification or decision record. | Existing implementations are not automatically non-conformant until assessed. |
| `withdrawn` | Retracted by the owner or abandoned before ratification, with no designated replacement. | The withdrawal notice or decision record. | Not a failure verdict; no implementation implication. If a successor exists, use `superseded`. |

### Implementation/conformance status — `conformance`

Whether an implementation conforms to a cited specification version and
scope. Use the cited specification's own test and conformance vocabulary for
detail and record that detail at the `ref`; the normalized states below are
for navigation only and never replace the specification's own terms.

| State | Definition | Evidence in `ref` | Non-implications |
|---|---|---|---|
| `conformant` | Passes all required conformance checks defined by the cited specification version for the cited scope. | The specified version/profile and the passing run or results. | Does not prove correctness outside the cited scope, security, independent verification, production readiness, or adoption. Self-reported results remain self-reported. |
| `partially-conformant` | Passes a documented subset of required checks; missing required checks are listed in the evidence. | The specified version/profile, results, and list of missing checks. | Checks not run are not passed; partial conformance is not full conformance. |
| `non-conformant` | At least one required check fails or the implementation contradicts a normative requirement. | The specified version/profile and failing results. | Does not imply the project is useless or deprecated. |
| `not-covered` | The cited specification version defines no conformance criteria for the project's scope. | The specification revision showing no coverage. | Not a failure and not conformance. |
| `unverified` | No conformance assessment has been established. | The status record or tracking note showing no assessment exists (or omit the dimension). | Not a pass and not a failure. |
| `blocked` | Conformance assessment cannot proceed because of a linked prerequisite, such as a missing fixture, clarification, or environment. | The unresolved blocker. | Not evidence of non-conformance. |

### Release status — `release`

The availability of a distributable release artifact. Implementation does not
imply a release.

| State | Definition | Evidence in `ref` | Non-implications |
|---|---|---|---|
| `unreleased` | No release artifact is published. | Project documentation, issue, or roadmap stating that no release exists. | Does not imply that no implementation exists. |
| `pre-release` | A release artifact is published for testing, but it is not recommended for general or stable use and may change. | The pre-release artifact or tag and its notice. | Does not imply stability, conformance, or support. |
| `released` | A release artifact is published at the cited version. | The release artifact, tag, or release record. | Does not imply conformance, production readiness, support, or continued maintenance. |
| `blocked` | A planned or expected release cannot proceed because of an unresolved linked blocker. | The unresolved blocker. | Does not imply that implementation is absent or that conformance failed. |
| `yanked` | A previously published artifact is withdrawn from recommended use or distribution (also called withdrawn). | The withdrawal notice or decision, and migration guidance where applicable. | Does not imply the project is deprecated or that no implementation exists. |

### Operational/deployment status — `deployment`

What is deployed and reachable for use or demonstration. The schema uses the
field name `deployment`, matching the architecture registry; this is the
operational/readiness dimension.

| State | Definition | Evidence in `ref` | Non-implications |
|---|---|---|---|
| `local` | Runnable only locally from source; no shared deployed instance exists. | Local run instructions or artifact. | Does not imply unavailability of the code or a failed project. |
| `demo` | A deployed demonstrator or sandbox instance is reachable, not intended for production use. | The demo endpoint or notice. | Does not imply availability guarantees, production readiness, conformance, or support. |
| `hosted` | A deployed instance or service is reachable. | The deployment endpoint or health record. | Does not imply production readiness, an SLO, support, compliance, security, conformance, or trust. |
| `unavailable` | No operational deployment is currently available (planned, never deployed, suspended, or down). | A status record or notice distinguishing the reason. | Does not imply the project is not implemented, deprecated, or yanked. |

`production-ready` is intentionally **not** a maturity value or a dimension
state. Any such claim needs separately defined criteria and evidence; do not
invent a composite status.

## Combining dimensions

Any combination is valid when each dimension is separately evidenced. A
project can be implemented while its specification is still proposed and its
release is blocked; conformance can be unverified and deployment local. The
valid example
([`implemented-proposed-release-blocked.json`](./examples/implemented-proposed-release-blocked.json))
demonstrates exactly that combination:

```json
{
  "schema": "agent-federation/project-status/0.1",
  "project": "example-implemented-project",
  "repository": "https://github.com/agent-federation/example-project",
  "maturity": "implemented",
  "maturityEvidence": ["https://example.org/agent-federation/example-project/implementation"],
  "status": {
    "specification": {
      "state": "proposed",
      "ref": "https://example.org/agent-federation/example-project/specification-proposal"
    },
    "conformance": {
      "state": "unverified",
      "ref": "https://example.org/agent-federation/example-project/conformance-status"
    },
    "release": {
      "state": "blocked",
      "ref": "https://example.org/agent-federation/example-project/release-blocker"
    },
    "deployment": {
      "state": "local",
      "ref": "https://example.org/agent-federation/example-project/run-locally"
    }
  },
  "notes": "Illustrative fixture only; it does not assert the status of any real agent-federation project."
}
```

The example is a synthetic fixture. It does not map or relabel any existing
project.

## Evidence and change review

- Every asserted maturity claim requires at least one `https://` reference in
  `maturityEvidence` that directly supports the value. Every asserted status
  dimension requires a `state` and an `https://` reference in `ref`. For
  `blocked` dimension states, `ref` MUST identify the blocker. For a `blocked`
  maturity, the root `blocker` is required; for a `deprecated` maturity, the
  root `migration` guidance is required.
- The schema rejects unknown maturity values, unknown dimension names, states
  outside the allowed list for that dimension, missing evidence, and an empty
  `status` object. Structural validity is not proof that the evidence is true.
- Project maintainers and control-plane contributors may propose a status
  change in a pull request that cites the evidence. Reviewers check that the
  evidence supports the exact value and that no dimension was collapsed into
  another. Changes are reviewed and recorded in git history and the pull
  request; in `architecture-registry.json`, also update `provenance.lastVerified`
  as described in [`docs/architecture/README.md`](../architecture/README.md).
- Generators, bots, and CI may validate or render a declared value but must
  not infer, upgrade, or automatically relabel a project. A status change is an
  explicit, separately evidenced change.
- Do not relabel existing projects as part of defining this vocabulary. The
  existing `architecture-registry.json` maturity values remain unchanged, and
  its provisional status states (`hosted-demo`, `operating`, `blind-snapshot`)
  are not automatically remapped.
- Current project mappings remain in `architecture-registry.json` with their
  existing provenance and evidence; this vocabulary does not duplicate or alter
  them.

## Integration status and scope

- The architecture registry already consumes the canonical maturity identifiers
  (`implemented`, `experimental`, `proposed`, `research`, `blocked`,
  `deprecated`) and links this document as the normative definition.
- Adopting the canonical dimension state enums in
  [`scripts/architecture-registry.ts`](../../scripts/architecture-registry.ts)
  and relabeling existing provisional registry status states requires
  per-record evidence and is **out of scope** for this change. The current
  registry validator also rejects status states that repeat a maturity word
  (including `proposed` and `blocked`); that provisional restriction must be
  revisited when the registry consumes the dimension vocabularies defined here.
- Each repository keeps its own internal status model. This vocabulary does not
  rewrite those models, does not require a project to expose every dimension,
  and makes no trust or quality assessment.
- No downstream repository changes are part of this definition.
