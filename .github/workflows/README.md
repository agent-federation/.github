# Workflows

- [`control-plane.yml`](control-plane.yml) — static validation, typecheck, lint, and aggregate checks on pushes and pull requests. It must stay in parity with `bun run ci:static`.
- [`integration.yml`](integration.yml) — strict pin verification and the cross-repository integration gates (`GATE-1`, `GATE-2`, `GATE-3`).
- [`release-please.yml`](release-please.yml) — release-please manifest-mode releases and the `compat-spec.json` digest refresh.
- [`automerge.yml`](automerge.yml) — reusable merge-policy enforcement workflow. It has `workflow_call` and `workflow_dispatch` (dry-run) triggers.
- [`automerge-caller.yml`](automerge-caller.yml) — this repository's thin caller for `automerge.yml`.

## Auto-merge eligibility

The reusable workflow reports exactly one of three outcomes:

- **ELIGIBLE** — every required piece of evidence is available and all policy conditions hold;
- **INELIGIBLE** — evidence is available and a policy condition is violated;
- **NEEDS_REVIEW** — required evidence is unavailable, incomplete, ambiguous, or cannot be
  verified (for example an inaccessible branch-protection endpoint, a malformed or missing
  status rollup, an unverifiable App identity, or an ambiguous self-workflow identity).

Only **ELIGIBLE** reaches the merge step. The workflow merges a pull request with squash, deletes
the branch, and uses `GITHUB_TOKEN` (`contents: write`, `pull-requests: write`, plus read access
to actions, checks, and statuses). Every condition below must hold; otherwise it reports the
outcome, the reason, and leaves the pull request untouched:

- the pull request is open, not a draft, and its head is in the same repository;
- the `automerge` label is present and the `needs-human` label is absent;
- every required status check from repository rules or branch protection is green, and every
  check run and commit status on the head commit is complete and successful — a missing,
  pending, skipped, or neutral check is not a pass (this includes `verify:full` when a repository
  runs it). Required checks bound to an integration/App identity must be satisfied by a check
  from that same App; an unreadable branch-protection source or unverifiable App identity is
  NEEDS_REVIEW rather than an empty required-check set;
- every review thread is resolved (`reviewThreads.nodes[].isResolved` through GraphQL);
- the head branch is up to date with the base branch (`ahead` or `identical` with
  `behind_by == 0`; `behind`/`diverged` are INELIGIBLE, while unknown, missing, or malformed
  comparison data is NEEDS_REVIEW) and has no merge conflicts;
- no changed file (including a rename's previous path) matches the protected paths.

Protected paths:

- `compat-spec.json`, `architecture-registry.json`, `CODEOWNERS`, `SECURITY.md`;
- `specs/**`, `contracts/**`, `.github/**`;
- migrations and migration directories (`migrations/**`, `migrate/**`, `migration.*`);
- `infra/**`;
- release configuration (`release-please-config.json`, `.release-please-manifest.json`,
  `.releaserc*`, `release.config.*`, `.goreleaser*`, `release.toml`);
- engine locks (`engine.lock.json`, `engine.lock`, and `engine-lock*` variants).

The workflow excludes its own check run by exact current workflow identity (workflow ID and
full workflow resource path), not by filename alone, so a queued or running auto-merge workflow
does not block itself while an unrelated workflow with a similar filename still counts as a
normal check. The manual merge path is unchanged: a person can still merge any pull request.

### Base-branch movement

Eligibility compares the pull-request head against its base, and immediately before merging a
second gate re-fetches the pull request and comparison. If the head or base SHA changed since
evaluation, or the comparison is no longer `ahead`/`identical` with `behind_by == 0`, the
pre-merge gate refuses with `NEEDS_REVIEW` (or `INELIGIBLE` for a known behind/diverged result)
and the merge step does not run.

A residual time-of-check/time-of-use window remains between that second API check and GitHub's
merge call; `--match-head-commit` pins only the pull-request head. Where repository rules enable
"Require branches to be up to date before merging" (classic branch protection
`required_status_checks.strict` or ruleset `strict_required_status_checks_policy`), GitHub
enforces the up-to-date condition atomically at merge and closes the remaining window. This
repository's current `main` ruleset does not configure that required-status-check rule, so here
the workflow's second check narrows the window but does not eliminate it.

### Dry run

Run the reusable workflow directly with a pull request number and `dry_run: true` (the dispatch
default). It reports the outcome (`ELIGIBLE`, `INELIGIBLE`, or `NEEDS_REVIEW`) and every reason
without merging:

```bash
gh workflow run automerge.yml --repo agent-federation/.github \
  -f pr_number=123 -f dry_run=true
```

### Sibling repository opt-in

Each active repository adds one thin caller workflow, for example
`.github/workflows/automerge.yml`, that triggers on pull-request, review, and CI workflow
completion events and calls the reusable workflow at `@main`:

```yaml
name: automerge

on:
  pull_request:
    types:
      - opened
      - reopened
      - synchronize
      - labeled
      - unlabeled
      - ready_for_review
      - converted_to_draft
  pull_request_review:
    types: [submitted, dismissed]
  pull_request_review_comment:
    types: [created]
  workflow_run:
    # Replace with the repository's pull-request CI workflow names.
    workflows: [control-plane, integration]
    types: [completed]

permissions: {}

concurrency:
  group: automerge-${{ github.repository }}-${{ github.event.pull_request.number || github.event.workflow_run.pull_requests[0].number || github.run_id }}
  cancel-in-progress: false

jobs:
  automerge:
    uses: agent-federation/.github/.github/workflows/automerge.yml@main
    permissions:
      actions: read
      checks: read
      contents: write
      pull-requests: write
      statuses: read
```

The calling repository must allow workflows to request write access to contents and pull
requests, and its CI must create check runs or commit statuses on pull request head commits.
The caller lists the repository's pull-request CI workflow names under `workflow_run`
(GitHub's `check_suite` event does not fire for check suites created by GitHub Actions); list
every workflow whose check can block or satisfy the merge. GitHub Actions has no
review-thread-resolution event, so a thread resolved after the last run is picked up on the next
pull-request event (or a manual dispatch). No other setup is needed: repository rules/branch
protection supply required contexts, and the workflow enforces review-thread resolution
explicitly even when native conversation resolution is not enabled.
