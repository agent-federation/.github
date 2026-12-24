# Stage 1 — Discover

**Protocol:** `AGENT-FEDERATION-CONTROL-PLANE-002`, slice version `0.1.0`  
**Normative:** yes, for adopters of this slice.  
**Output:** a repository entry point and a contributor's recorded discovery facts, with any
missing fact stated as a gap.

## Requirement

A contributor MUST be able to find the repository's purpose, owners, interfaces, invariants
and verification commands from tracked repository files, without private chat history,
direct messages, prior session memory, or an agent's latent assumptions. A repository that
adopts this protocol MUST make those facts reachable from a top-level contributor entry
point (for example `AGENTS.md`, `CONTRIBUTING.md` or `README.md`) and MUST link the
repository knowledge artifact required by [02-understand.md](02-understand.md).

Discovery is read-only. It creates no permission and changes no repository state.

## Required discoverable facts

| Fact | Minimum content | Where it should be found |
| --- | --- | --- |
| Purpose and boundaries | What the repository is for, what it does not own, and its role in the federation. | Root README, contributor instructions, knowledge artifact. |
| Owners and review routes | Who decides protected changes, who reviews, and which review/merge rules apply. A pointer to live governance (for example `CODEOWNERS`, `docs/governance.md`, branch protection) is acceptable; a bare self-declared name is not proof of authority. | Contributor instructions, `CODEOWNERS`, governance documents. |
| Public interfaces | Packages, CLI surfaces, schemas, endpoints, file formats, or APIs others depend on, with the paths that define them. | README, knowledge artifact components/interfaces, package metadata, schemas. |
| Authoritative contracts | Which external or local specification owns each interface, and the version or pinned revision in force. Canonical specs MUST be referenced, not duplicated. | `compat-spec.json` or equivalent pin source, package metadata, specification links. |
| Invariants | Stable IDs where available, normative statements, scope, rationale, enforcement/detection mechanism, verification reference, and whether each is normative or advisory. | Invariant registry, knowledge artifact, contributor instructions. |
| Verification commands | Executable commands with prerequisites, expected outcomes, and failure conditions, matching what CI actually runs. | Package metadata (`package.json` or equivalent), CI workflow files, workflow documentation. |
| Known gaps and limits | Unverified claims, missing automation, stale artifacts, and out-of-scope work. | Knowledge artifact, issues, limitations sections. |
| Knowledge artifact location and freshness | Where the minimum knowledge artifact lives and when it was last confirmed accurate. | Entry point link, manifest/knowledge artifact metadata. |

## Source precedence

When sources disagree, the contributor MUST prefer the more authoritative source and MUST
report the conflict rather than silently choosing:

1. Repository governance and owner decisions (branch protection, `CODEOWNERS`, governance
   records, accepted decision records).
2. Normative specifications and contracts at their pinned revisions.
3. Repository contributor instructions (`AGENTS.md`, `CONTRIBUTING.md`) and package metadata.
4. Repository knowledge artifact (`map`, `invariants`, `workflows`, binding).
5. README prose, indexes, and generated summaries.

Discovery metadata is self-asserted. Its presence does not establish identity, authority,
correctness or trust (`INV-SELF-ASSERTED-NOT-AUTHORITY`). The contributor MUST NOT infer
ownership, permission, or review authority from the absence of a statement, from a
self-declared owner field, or from a green link alone.

## Contributor procedure

A contributor SHOULD perform discovery in this order and record the source path and revision
for each fact:

1. Read the top-level contributor instructions and README.
2. Read the repository knowledge artifact (manifest, map, invariants, workflows, or their
   equivalent), including its freshness metadata.
3. Read the canonical specifications and pins named by the artifact instead of trusting a
   summary copy.
4. Confirm candidate verification commands against package metadata and the CI workflow
   files; a command that does not exist in either is not a verification command.
5. Check ownership and review route against live governance files (`CODEOWNERS`,
   governance records).
6. Record any missing, contradictory, or stale fact as a gap with the source path and the
   question that must be answered.

If a required fact is missing or contradicts another source, the contributor MUST pause the
affected work and request the missing decision from the repository's owner or review route.
The contributor MUST NOT invent an owner, a permission, a command, an acceptance criterion,
or an invariant to fill the gap.

## Reviewer checks

A reviewer checking discovery SHOULD confirm that:

- an unfamiliar contributor can answer the required-fact questions from repository files
  alone;
- links from the entry point resolve, and verification commands exist in package metadata
  and CI;
- the owner/review route points to live governance rather than an unverifiable claim;
- the knowledge artifact names its freshness and discloses known gaps;
- no private chat history or external login was required.

## Reference binding in `agent-federation/.github`

- Entry points: [`AGENTS.md`](../../AGENTS.md), [`README.md`](../../README.md),
  [`CONTRIBUTING.md`](../../CONTRIBUTING.md),
  [`.agent/control-plane-checklist.md`](../../.agent/control-plane-checklist.md).
- Ownership and review route: [`.github/CODEOWNERS`](../../.github/CODEOWNERS), governance
  sections in [`AGENTS.md`](../../AGENTS.md), and generated
  [federation status](../federation/status.md).
- Interfaces, contracts and pins: [`compat-spec.json`](../../compat-spec.json),
  [`package.json`](../../package.json), [`specs/`](../../specs), [`docs/`](../../docs).
- Invariants and verification commands: [`.agent/invariants.json`](../../.agent/invariants.json),
  [`.agent/workflows.json`](../../.agent/workflows.json), and
  [`.github/workflows/control-plane.yml`](../../.github/workflows/control-plane.yml).
- Knowledge artifact: [`.agent/README.md`](../../.agent/README.md) and its JSON files.

Known gap recorded for this binding: owners and review routes live in
`.github/CODEOWNERS` and governance prose, not in the machine-readable knowledge map. The
interim rule is to point to `CODEOWNERS`; adding owner fields to the knowledge-map schema is
an [open question](open-questions.md).
