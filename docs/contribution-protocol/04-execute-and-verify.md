# Stages 4 and 5 — Execute and Verify

**Protocol:** `AGENT-FEDERATION-CONTROL-PLANE-002`, slice version `0.1.0`  
**Normative:** yes, for adopters of this slice.  
**Outputs:** a bounded change made under granted permissions (`execute`), and an independent
reviewer's assessment at a specific revision (`verify`).

## Execute

### What the contributor may do

A contributor MAY read, run, or change only what the task permits and the host actually
grants. The task contract's declared operations are descriptive, not a grant: permissions
come from the execution environment, repository access rules, and CI or branch-protection
configuration.

The contributor MUST:

- change only paths that match `allowedPaths` and do not match `forbiddenPaths`;
- keep the change focused on the objective and avoid unrelated refactoring or reformatting;
- run only the verification commands needed for the task and permitted by the host;
- record the revision tested, commands run, exit codes, outputs, and any deviations;
- stop and request authorization if a needed change falls outside scope, if a constraint is
  ambiguous or unsupported, or if a required prerequisite is missing.

The contributor MUST NOT:

- expand scope silently or edit the task contract, acceptance criteria, or invariant
  registry to make its work appear in scope;
- weaken, skip, delete, or hide a failing required check;
- edit generated or locked artifacts by hand where the owning repository requires
  regeneration or a sibling-repository change;
- commit sibling checkouts, credentials, tokens, `.env` values, or private content;
- claim permissions that were not granted, or treat a declarative permission entry as
  permission to act;
- present its own verification as independent verification.

### Out-of-scope changes

Before touching an out-of-scope path, the contributor MUST stop and request authorization.
If an out-of-scope change happens accidentally, the contributor MUST disclose it in the
report's scope-deviation disclosures and limitations. Disclosure does not make the change
authorized; a reviewer may require it to be reverted or a new contract to be issued.

### Fail-closed behavior

When needed information is missing, the safe behavior is to record the concrete question
and pause the affected work. The contributor MUST NOT invent an owner, a permission, a
command, an invariant, or an acceptance result. If only part of the task is blocked, the
contributor may finish the unambiguous part and state exactly what remains undone and why.

## Verify

### Four distinct things

| Concept | What it is | What it is not |
| --- | --- | --- |
| Contributor self-verification | The contributor's record of commands run, results, changed paths, and invariant checks in the evidence package. | Independent verification, correctness, or approval. |
| Structural validation | Schema or semantic validation of the contract or evidence package by a tool. | Execution of the work, diff comparison, or a trust verdict. |
| Independent verification | A reviewer who is not the contributor assessing the contribution against the contract at a specific revision. | A trust verdict, authorization beyond the task, or merge. |
| Trust / merge decision | The repository's governance decision to accept, merge, or trust the change under its own policy. | Something produced by the evidence package or by this protocol. |

### Independent verification requirements

Independent verification MUST be performed by an actor who is not the contributor or
controlled by the contributor. The exact independence criteria (for example a different
human, a different account, or an independent model family) are set by the repository's
review policy; the protocol's minimum is a distinct reviewer who does not self-approve.
What counts as sufficient independence for agent contributors is an
[open question](open-questions.md).

The verification MUST be bound to a specific revision (for example a head commit SHA) and
to the task contract version/snapshot it was performed against. A review of another
revision, or of a later edit made after review, does not verify the new revision.

A reviewer MUST:

1. Confirm the task contract is present and valid for the task, and identify the objective,
   scope, invariants, acceptance criteria and required evidence it names.
2. Inspect the actual diff against the declared scope: every touched path must match
   `allowedPaths` and not match `forbiddenPaths`. A disclosed deviation is still not
   authorized. Check that no file outside scope, generated artifact, or contract/CI change
   slipped in.
3. Evaluate every acceptance criterion in its declared mode:
   - for `machine-checkable` criteria, confirm the check ran and passed at the reviewed
     revision, either by running it independently or by relying on CI/execution records
     bound to that revision;
   - for `human-reviewed` criteria, make the reviewer's own assessment. A contributor's
     PASS, a schema pass, or an automated validator result does not satisfy a human-reviewed
     criterion.
4. Confirm every required verification-plan item has a passing result; a skipped,
   not-run, or failed required item is not success. Confirm invariant checks cover every
   invariant named by the contract and are consistent with the evidence references.
5. Inspect limitations, scope deviations, failed or skipped checks, provenance assurance
   labels, and unavailable evidence. Check that evidence references are plausible and
   accessible; external references are not fetched or trusted automatically.
6. Confirm the package contains no approval, attestation, trust verdict, or claim of
   independent verification, and that the contributor did not self-approve.
7. Record the review outcome in the repository's review channel (for example a pull-request
   review or decision record) naming the reviewed revision, findings, required changes, and
   conditions. The outcome MUST NOT be written into the evidence package as a self-issued
   verdict.

A reviewer MUST NOT:

- approve based only on the contributor's evidence package, a green validator, or a
  self-reported PASS;
- accept a contributor's assertion of independence or self-approval;
- rewrite the contract to fit the contribution, or silently widen scope;
- approve their own work or act as the sole reviewer of a contribution they authored;
- treat a review outcome as a trust verdict or as authority this protocol does not grant.

### Acceptance

A task is **accepted** only when an independent reviewer confirms that the reviewed
revision satisfies every acceptance criterion and that every required verification item
passed, subject to the repository's own approval and merge policy. Acceptance is scoped to
that task and revision. It is not a general trust verdict, does not authorize other work,
and does not replace the repository's merge decision. A failure, a required skipped or
not-run check, an uncovered human-reviewed criterion, or an undisclosed deviation means the
task is not yet accepted.

If a fix moves the work outside the original scope, a new or amended contract
authorization is required before proceeding.

## Reference binding commands in `agent-federation/.github`

- Task contract validation: `bun run validate:agent-tasks`,
  `bun run test:agent-tasks`.
- Evidence package validation: `bun run validate:contribution`,
  `bun run test:contribution`.
- Repository checks: `bun run typecheck`, `bun run lint`, `bun run check:pins`,
  `bun run ci:static`; full cross-repository gates use `bun run verify:full` when pins,
  gates, or sibling checkouts are involved.

All of these commands check structure, declared semantics, or repository tests. None of
them performs independent review or issues an acceptance or trust verdict. Independent
verification is recorded in the repository's review channel.

The control plane's governance (`AGENTS.md`, `.github/CODEOWNERS`, the operating model) and
each sibling repository's own governance (for example `pap-verifier`'s
`docs/governance.md`) remain authoritative for who reviews and who merges.
