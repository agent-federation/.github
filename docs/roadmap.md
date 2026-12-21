# Roadmap

Outcomes, not a promise. One line per outcome, linked to its issue; the PM refreshes it at the
weekly triage. Repositories outside this list are frozen or run on request.

## Now

| Outcome | Repository | Issue | Note |
|---|---|---|---|
| Operating model, labels and merge policy in the control plane | `.github` | this PR | roles, surfaces, eligibility list |
| Keep the federation gates green | `.github` | — | `bun run verify:full`: pins, UIA CORE-001, CB→PAP roundtrip, Gateway end-to-end |
| Organization-scope worker operational | `dsh-superagent-prototype` | — | dispatch by `@it-start` mention; health and queue checked weekly |
| Auto-merge for eligible pull requests | active repositories | — | phase 1: PM merges green PRs under the policy |

## Next

| Outcome | Repository | Note |
|---|---|---|
| Label admission for organization issues | `dsh-superagent-prototype` | remove the need to mention the worker in every issue |
| Shared memory on the worker host | `agent-federation/memory` | workers read lessons before shaping and record evidence after |
| Cost and token aggregation for the worker instances | `cost-meter` | one report across instances and models |
| Auto-merge phase 2 | `.github` | workflow that enforces the eligibility list mechanically |

## Later / on request

| Outcome | Repository | Note |
|---|---|---|
| Blind conformance experiment runs | `blind-lab` | started on request, one run at a time |
| Federated execution proof | `fer-poc` | after the gate work settles |

## Frozen

- The p2b and v2 blind-implementation repositories, and the demo repositories, stay untouched
  until a concrete experiment needs them.
