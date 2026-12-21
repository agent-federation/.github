# Operating model

How work moves through `agent-federation`: who decides, where the truth lives, and which
pull requests may merge without a human.

Status: draft, adopted 2026-12-21. Update it in the same PR that changes the process.

## Roles

| Role | Who | Owns |
|---|---|---|
| Owner | `@zaebee` | Final authority: contract and pin changes, integration gates, releases, security. |
| AI-PM / architect | the assistant working in the owner's workspace | Roadmap, triage, issue shaping, dispatch, pre-review coordination, merges inside the merge policy. |
| Worker | `@it-start` superagent instances (organization scope and Ownima scope) | Implements shaped issues, opens pull requests, answers in the originating thread. |
| Reviewer | cross-family model plus the owner where required | Independent pre-review; contract and gate checks. |

The owner keeps the human decision points named in [`AGENTS.md`](../AGENTS.md): drift that
advances a pin, a new repository in `compat-spec.json`, a new gate, and anything that changes
what the organization promises.

## Surfaces

| Surface | Holds |
|---|---|
| `.github` (this repository) | `compat-spec.json` pins and gates, `architecture-registry.json`, this model, the roadmap, org-wide governance. |
| Repository `AGENTS.md` and `CODEOWNERS` | Local build rules and required reviewers. |
| Issues | One unit of intended work: context, acceptance criteria, affected gates, labels. |
| Pull requests | One unit of change: Conventional Commits, green checks, pre-review note. |
| `agent-federation/memory` | Durable lessons (cue / lesson / evidence), facts, preferences. |
| `cost-meter` and the superagent panels | Token and cost history, queue and health of the workers. |

## Flow

1. **Intake.** A new issue, discussion, or incident lands in a repository.
2. **Triage.** The PM labels it (`role:*`, `size:*`, `gate:*`), links related issues, and decides
   whether the owner must decide something first (`needs-human`).
3. **Shaping.** The issue is written so a worker can finish it without design decisions:
   context, acceptance criteria, affected gates, commands to run.
4. **Dispatch.** The PM adds `ready-for-agent` and mentions `@it-start` in the issue. In
   organization scope the Source observes notifications and subscribed threads, not new issues
   by label, so the mention is the dispatch signal until label admission lands.
5. **Execution.** The worker works in its own checkout and branch and opens a pull request.
6. **Checks.** The repository's CI must be green, including `verify:full` when a gate or pin is
   touched.
7. **Pre-review.** An independent model reviews the diff before merge; the note records the
   model and the reviewed head SHA.
8. **Merge.** Per the merge policy below.
9. **Retro.** A lesson worth keeping goes to `agent-federation/memory` with evidence; a tail
   becomes an issue labelled `tail`.

## Merge policy

A pull request may merge without the owner when **all** of these hold:

- the `automerge` label is set by the owner or the PM;
- every required check is green, including `verify:full` when the repository runs it; a missing,
  skipped, or neutral check is not a pass;
- **every review thread is resolved**; an unresolved conversation blocks the merge, even when the
  checks are green;
- the diff touches none of the protected paths below;
- the branch is up to date with `main` and the author is not the approver of their own change
  (the PM's approval counts as a second pair of eyes for worker PRs).

Protected paths — always need the owner:

- `compat-spec.json`, `architecture-registry.json`, `specs/`, `contracts/`, engine locks;
- `.github/` (workflows, CODEOWNERS), release configuration, `SECURITY.md`;
- migrations, credentials, deployment scripts, anything under `infra/`;
- any change that adds, removes, or advances a pin or a gate.

Eligible classes: documentation, changelog, dependency patch updates, formatting, and small
fixes covered by existing tests.

Mechanism in phase 1: the PM merges with `gh pr merge --squash` once the criteria hold; GitHub
auto-merge is enabled on the active repositories so a green PR can be queued instead of polled.
Phase 2 is implemented by the reusable
[`.github/workflows/automerge.yml`](../.github/workflows/automerge.yml) workflow (this
repository's caller: [`automerge-caller.yml`](../.github/workflows/automerge-caller.yml)). It
enforces the eligibility list above mechanically, merges eligible `automerge` pull requests with
squash and branch deletion using `GITHUB_TOKEN`, and refuses protected paths, unresolved review
threads, missing or non-green checks, drafts, `needs-human`, and out-of-date branches. A
`workflow_dispatch` with `dry_run: true` reports eligibility and refusal reasons without merging.
Sibling repositories opt in with one thin caller each; see
[`.github/workflows/README.md`](../.github/workflows/README.md). The manual path remains available.

## Labels

| Label | Meaning |
|---|---|
| `ready-for-agent`, `agent-ready` | Shaped enough to dispatch to a worker. |
| `automerge` | Meets the merge policy; merge when green. |
| `needs-human` | The owner must decide before work continues. |
| `gate:compat-spec`, `gate:uia`, `gate:gateway` | Which integration gate the change can affect. |
| `role:spec`, `role:assurance`, `role:runtime`, `role:research` | Project area. |
| `size:S`, `size:M`, `size:L` | Rough effort. |
| `tail` | Follow-up that must not be forgotten after the merge. |

## Cadence

- **Weekly (Monday):** triage new issues and pull requests, refresh
  [`roadmap.md`](./roadmap.md), dispatch the shaped work, review the queue and health of the
  worker instances.
- **Monthly:** token and cost report, memory consolidation (`memory doctor`, supersede stale
  lessons), review of the protected-path list.

## Escalation

- A worker that cannot finish an issue says so in the issue and adds `needs-human`; it does not
  widen the mandate.
- A failing gate is reported, not skipped; a skip is not a pass.
- Any doubt about a pin, a contract, or a gate stops at the owner.
