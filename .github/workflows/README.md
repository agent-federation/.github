# Workflows

- [`control-plane.yml`](control-plane.yml) — static validation, typecheck, lint, and aggregate checks on pushes and pull requests. It must stay in parity with `bun run ci:static`.
- [`integration.yml`](integration.yml) — strict pin verification and the cross-repository integration gates (`GATE-1`, `GATE-2`, `GATE-3`).
- [`release-please.yml`](release-please.yml) — release-please manifest-mode releases and the `compat-spec.json` digest refresh.
- [`automerge.yml`](automerge.yml) — reusable merge-policy enforcement workflow. It has `workflow_call` and `workflow_dispatch` (dry-run) triggers.
- [`automerge-caller.yml`](automerge-caller.yml) — this repository's thin caller for `automerge.yml`.

## Auto-merge eligibility

The reusable workflow merges a pull request with squash, deletes the branch, and uses
`GITHUB_TOKEN` (`contents: write`, `pull-requests: write`, plus read access to actions, checks,
and statuses). Every condition below must hold; otherwise it reports the reason and leaves the
pull request untouched:

- the pull request is open, not a draft, and its head is in the same repository;
- the `automerge` label is present and the `needs-human` label is absent;
- every required status check from repository rules or branch protection is green, and every
  check run and commit status on the head commit is complete and successful — a missing,
  pending, skipped, or neutral check is not a pass (this includes `verify:full` when a repository
  runs it);
- every review thread is resolved (`reviewThreads.nodes[].isResolved` through GraphQL);
- the head branch is up to date with the base branch and has no merge conflicts;
- no changed file (including a rename's previous path) matches the protected paths.

Protected paths:

- `compat-spec.json`, `architecture-registry.json`, `CODEOWNERS`, `SECURITY.md`;
- `specs/**`, `contracts/**`, `.github/**`;
- migrations and migration directories (`migrations/**`, `migrate/**`, `migration.*`);
- `infra/**`;
- release configuration (`release-please-config.json`, `.release-please-manifest.json`,
  `.releaserc*`, `release.config.*`, `.goreleaser*`, `release.toml`);
- engine locks (`engine.lock.json`, `engine.lock`, and `engine-lock*` variants).

The workflow ignores its own check run when it evaluates checks, so a queued or running
auto-merge workflow does not block itself. The manual merge path is unchanged: a person can
still merge any pull request.

### Dry run

Run the reusable workflow directly with a pull request number and `dry_run: true` (the dispatch
default). It reports eligibility and every refusal reason without merging:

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
