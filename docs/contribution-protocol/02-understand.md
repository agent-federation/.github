# Stage 2 — Understand

**Protocol:** `AGENT-FEDERATION-CONTROL-PLANE-002`, slice version `0.1.0`  
**Normative:** yes, for adopters of this slice.  
**Output:** a versioned Repository Knowledge Artifact, with explicit freshness metadata and
gaps.

## Definition

A **Repository Knowledge Artifact** is the minimum, versioned, machine-readable description
of repository-local boundaries that a contributor needs before accepting a task. It is
discovery metadata: it references canonical specifications and explains repository-local
implementation boundaries. It MUST NOT replace normative specifications, contributor
instructions, governance records, or live CI.

A repository MAY store it as one file, several files, or a directory. File names and format
are implementation choices; the required content, versioning and freshness rules are not.

## Minimum content

A conformant artifact MUST contain the following. Where a fact is genuinely unknown, it MUST
be marked as unknown or as a gap; an omission that hides uncertainty is not conformant.

| Element | Minimum requirement |
| --- | --- |
| Identity and format | Format identity, format version, and repository identity (`owner/name`). |
| Purpose and scope | Repository purpose, role, in-scope responsibilities, and explicit boundaries/non-goals. |
| Owners and review routes | Pointer to live ownership/review governance, or the owner/review route when no separate governance file exists. A self-declared owner is descriptive, not authority. |
| Components and interfaces | Major components and public interfaces with repository paths; identify which source is authoritative for each. |
| Dependencies and contracts | Consumed/provided repositories, specifications, contract versions, and pinned revisions, referenced rather than copied. |
| Invariants | Stable IDs, normative statements, scope, rationale, source, enforcement/detection mechanism, verification reference, and status (for example normative/advisory or enforced/documented/proposed). Every invariant MUST point to an actionable check, review step, or explicit detection limitation. |
| Workflows | Supported contribution and verification workflows with prerequisites, steps, commands, expected outcomes, failure conditions, and authoritative references. |
| Verification commands | Canonical test/verification commands that exist in package metadata or CI, with expected results and known environment requirements. |
| Known gaps and limits | Stale areas, unautomated guarantees, unavailable checks, and open questions. |
| Freshness | When and at which revision the artifact was last confirmed accurate, and what must trigger an update (see below). |

The artifact MUST be machine-readable: a structured document with a declared format and
version, or several such documents. Prose MAY explain it, but prose alone does not satisfy
this minimum unless the repository records the machine-readability gap explicitly.

## Quality rules

- Keep the artifact short and accurate. Prefer a small artifact that links to canonical
  sources over a large speculative ontology.
- Do not duplicate normative specifications; cite the source path and version or pin.
- Every statement MUST be evidence-backed or marked unknown/unverified. Do not claim
  enforcement or verification that is not implemented.
- Commands listed in the artifact MUST exist in package metadata or CI. Names of commands
  that do not exist are defects.
- Invariants without an actionable check or an explicit detection limitation are slogans,
  not registry entries.
- If the repository uses a schema or validator for the artifact, run it and record the
  result. Passing validation proves structure only.

## Keeping the artifact fresh

The artifact MUST be updated when a change affects any of the following: component layout,
public interfaces, dependencies or consumed contract versions, invariants, ownership or
review routes, verification commands, workflows, or CI. When a change affects the artifact
and the update cannot be included in the same change, the change MUST mark the affected
artifact section stale or record the gap in its report/limitations.

Freshness metadata MUST record a last-reviewed date and/or revision and MUST be updated only
when the content was actually checked. A file timestamp is not freshness evidence. The
protocol does not define an expiry threshold; a reviewer checks staleness by comparing the
artifact's claims with the reviewed revision, package metadata, CI, and governance files.

A contributor who finds a stale or conflicting statement MUST verify the fact against the
authoritative source before acting on it, MUST NOT treat the stale statement as permission or
truth, and SHOULD report the stale section. A reviewer MUST NOT rely on a stale artifact as
evidence that scope, commands, or invariants are current.

## Optional machine-readable binding

A repository MAY publish a **contribution protocol binding** so tooling and contributors can
locate each stage's artifacts and commands without guessing. The optional binding format is
defined by
[`contribution-protocol-binding-0.1.0.schema.json`](schema/contribution-protocol-binding-0.1.0.schema.json);
[`control-plane.binding.json`](schema/examples/control-plane.binding.json) is a concrete
example for this repository. A binding is descriptive: it does not establish conformance,
authority, or freshness, and an empty stage entry with a `knownGaps` record is preferable to
an invented reference.

## Reviewer checks

A reviewer SHOULD confirm that:

- every minimum element is present or explicitly recorded as a gap;
- the artifact has a version and freshness metadata, and the metadata is honest for the
  reviewed revision;
- the artifact references canonical contracts instead of copying them, and the references
  resolve;
- invariants have stable IDs and actionable checks or detection limitations;
- listed commands exist in package metadata or CI and match the actual workflow;
- no statement claims enforcement or verification that does not exist.

## Reference binding in `agent-federation/.github`

- [`.agent/manifest.json`](../../.agent/manifest.json) — format identity/version, repository
  role and purpose, knowledge-file pointers, authoritative sources and `lastReviewed`.
- [`.agent/map.json`](../../.agent/map.json) — components, interfaces, verification commands
  and repository relationships.
- [`.agent/invariants.json`](../../.agent/invariants.json) — stable invariant IDs, scope,
  rationale, source, enforcement, verification and status.
- [`.agent/workflows.json`](../../.agent/workflows.json) — workflows, prerequisites, steps,
  commands, expected outcomes, failure conditions and authoritative references.
- Schemas under [`.agent/schemas/`](../../.agent/schemas); documentation in
  [`.agent/README.md`](../../.agent/README.md).
- Validation: `bun run validate:agent-map`.

Known gaps recorded for this binding: the knowledge-map schemas have no owner/review-route
field, so that fact is satisfied by a pointer to [`.github/CODEOWNERS`](../../.github/CODEOWNERS);
ownership and schema extension are listed in [open-questions.md](open-questions.md).
