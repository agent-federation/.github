# Illustrative examples

Everything in this directory is instructional. It is **not** an issued task, an
authorization, evidence of an actual contribution, or an approval. The worked example is
documented in [../worked-example.md](../worked-example.md).

- `pap-verifier-docs-schema-index-example.task.json` — a task contract targeting
  `agent-federation/pap-verifier` at the pinned revision. Validate with
  `bun run validate:agent-tasks docs/contribution-protocol/examples/pap-verifier-docs-schema-index-example.task.json`.
- `pap-verifier-evidence/` — an illustrative six-document Contribution Evidence Package for
  that task. Its result values, timestamps and environment are illustrative, not actual
  runs. Validate structure with
  `bun run validate:contribution docs/contribution-protocol/examples/pap-verifier-evidence`.

The package intentionally remains in a pre-review state: the required independent review
item is `not-run`, the human-reviewed acceptance criterion has no reviewer assessment, and
the limitations disclose both. Structural validation succeeds without implying acceptance,
correctness, or trust.
