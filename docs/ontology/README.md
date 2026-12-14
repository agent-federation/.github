# Federation ontology inventory (Spike 0)

A generated, read-only view of the semantics the federation already has. It does
not introduce a normative ontology: it records what exists, where it is
declared, and how it was observed.

- **Sources:** `compat-spec.json`, `engine.lock.json`, env-root references in
  code, CI wiring in `scripts/`, `semantics.json` (token aliases and explicitly
  declared external nodes such as the `p-e` relay), and tracked file contents at
  pinned SHAs.
- **Output:** `inventory.json` is canonical, deterministic and committed.
  Working-tree state is a separate diagnostics report and is never committed.
- **Authority:** none. The inventory makes no trust, authorization, conformance
  or acceptance decision. Source repositories remain the owners of their
  declarations.

## Model

| Element | Meaning |
| --- | --- |
| `node` | A repository (or later a contract, gate, component, external tool). |
| `relation` | One semantic edge: `from`, `type`, `to`, normalized `qualifiers`. |
| `observations` | How the edge was seen: `measured` (a fact read from an artifact) or `inferred` (a hypothesis from code analysis). |
| `declarations` | Where the edge was declared: `machine` or `prose`. |
| `recognitions` | Who recognized the edge, under which scope and version. Multiple domains may disagree; that is preserved, never auto-resolved. |

### Machine vs prose

A declaration is `machine` only when structured fields resolve a node id and,
when applicable, a pin without parsing natural language (`enginePins`,
`pinnedSha`). A free-text string inside JSON is still `prose`: today
`compat-spec.repositories[*].consumes` entries such as `"uia (ffe2e91...)"` are
prose, while `enginePins.uia-core-001` is machine.

### Relation identity

Relation ids are semantic, not methodological:

1. `rel:<from>:<type>:<to>` plus `@<k=v,...>` when normalized qualifiers exist.
2. Qualifiers are sorted; only semantic qualifiers belong in the id.
3. Extraction method, source path, locator, SHA and time never change the id.
4. Symmetric types (`duplicates`) order endpoints lexicographically.
5. Direction is fixed per type: `consumes` consumer→provider, `verifies`
   verifier→contract, `derived-from` derivative→origin.
6. Adding an observation or declaration extends the existing edge; it does not
   create a second one.

Evidence ids are content-addressed: `obs:`/`decl:`/`rec:` followed by
`sha256(JCS(body))[:12]`. They are stable under key reordering and may be shared
by several relations when the same artifact witnesses both.

## Canonical vs environment

`inventory.json` reads tracked content from the git object database at pinned
SHAs (`git ls-tree` / `git cat-file` / `git grep <sha>`), never the working
tree: a missing blob is a missing input, not a reason to substitute checkout
contents. It contains no timestamps, so equal inputs give byte-identical output.

Because evidence ids hash their refs, `--check --full` normalizes the
control-plane SHA, recomputes the affected evidence ids and rewrites findings'
references before comparing. The check therefore stays stable across
control-plane commits while still detecting content changes.

A mismatching engine lock is never attached to the declared edge: the declared
target keeps its declaration, the lock's actual target gets the measurement,
and a `pin-mismatch` finding names both.

`--environment` prints ephemeral diagnostics instead: checkout paths, HEAD,
dirty state, pin status, nested `.agents/` checkouts and undeclared sibling
repositories. This is where `stale-pin`, `pin-mismatch`, `unavailable-checkout`
and `nested-checkout` findings live.

Note the federation mixes git object formats: sibling repositories use SHA-1
(40 hex), the control plane uses SHA-256 (64 hex). References accept both.

## Commands

```bash
bun run ontology:generate      # regenerate docs/ontology/inventory.json
bun run ontology:check         # validate the committed artifact (CI-safe, no checkouts needed)
bun run ontology:check:full    # regenerate and byte-compare (needs sibling checkouts)
bun run ontology:environment   # print working-tree diagnostics (never committed)
bun run test:ontology          # unit tests
```

## Scope limits of Spike 0

- `provides` entries are prose descriptions and are not yet resolved into nodes.
- Only env-root wiring and engine lock files produce observations today; imports,
  spawned CLIs and package dependencies are not extracted.
- `p-e` appears as an explicitly declared external node; repositories that are
  not declared anywhere are reported only by the environment diagnostics.
- Duplicate detection compares tracked blobs at pinned SHAs, ignores boilerplate
  (licenses, dotfiles, agent state) and needs at least 5 shared files.
- `phase` (build vs runtime) is not yet a relation qualifier; it is recorded in
  evidence locators until the semantics are decided.
- Hash equality produces `duplicates` only. `derived-from` is never inferred
  from content equality.
