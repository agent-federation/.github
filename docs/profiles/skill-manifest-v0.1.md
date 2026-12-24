# Skill Manifest v0.1

**Profile:** `skill-manifest.v0.1`  
**Schema:** [`specs/profiles/skill-manifest.v0.1.schema.json`](../../specs/profiles/skill-manifest.v0.1.schema.json)  
**Schema dialect:** `urn:agent-federation:json-schema-subset:0.1`  
**Status:** Published control-plane profile contract (`0.1.0`).  
**Issue:** [`agent-federation/.github#4`](https://github.com/agent-federation/.github/issues/4)  
**Registration:** [`compat-spec.json`](../../compat-spec.json) `profiles["skill-manifest.v0.1"]`

A Skill Manifest is a **self-declared component declaration** for a third-party agent component such
as a Claude Skill, MCP server, or OpenCode plugin. It lists component identity, a static artifact
inventory, and requested capability boundaries. It is not an attestation, security certification,
trust verdict, sandbox, or proof that a component is safe.

Static artifact integrity can be checked against the declared bytes and SHA-256 digests. Runtime
safety, behavior, and trust are not proven by this manifest or by validation of it.

## 1. Epistemic boundary

- A manifest is self-declared data. Its presence, structural validity, artifact hashes, or a
  self-signature MUST NOT by itself produce an `accepted` trust decision.
- This profile does not define assessor authority, signed verdicts, signature verification,
  revocation, or trust-policy outcomes. Do not encode `accepted`, `rejected`, or `needs_review` as
  manifest fields or validation outcomes; those belong to a separately specified trust layer.
- A future detached attestation contract, if needed, MUST separately define subject/package
  binding, profile version, verdict, assessor identity and authority, signature verification,
  validity, and revocation semantics.
- `epistemicDisclaimer` states this boundary explicitly in every manifest:

```json
"epistemicDisclaimer": {
  "selfDeclared": true,
  "staticIntegrityCheckable": true,
  "runtimeSafetyProven": false,
  "statement": "This manifest is a self-declared component declaration, not an attestation or security certification. Static artifact integrity can be checked against the listed bytes and digests, but runtime safety and trust are not proven."
}
```

The three boolean fields and the `statement` text are fixed by the schema. A valid manifest is
still only a declaration; validation does not establish trust or acceptance.

## 2. Schema dialect and validation scope

`skill-manifest.v0.1.schema.json` declares the explicit dialect
`urn:agent-federation:json-schema-subset:0.1`. This is **not** Draft 2020-12 JSON Schema and the
repository does not claim a conforming Draft 2020-12 implementation.

The supported keyword subset is:

`$schema`, `$id`, `title`, `description`, `type`, `required`, `additionalProperties`, `properties`,
`const`, `enum`, `minLength`, `maxLength`, `minimum`, `maximum`, `pattern`, `format`, `items`,
`minItems`, `maxItems`, `uniqueItems`, `if`, `then`, `else`.

Evaluation semantics of the subset:

- `type` is a JSON type name or an array of JSON type names; `integer` means a finite number with an
  integer value. `const` and `enum` compare JSON values structurally and MUST NOT both appear on the
  same schema.
- `required`, `properties`, and `additionalProperties` (boolean or schema) apply to objects.
  `additionalProperties: false` is used at every object level, so unknown fields are rejected.
- `items` is a single schema (no tuple items); `minItems`, `maxItems`, and `uniqueItems` apply to
  arrays. `uniqueItems` compares items structurally.
- `minLength` and `maxLength` count Unicode code points; `pattern` is an ECMAScript regular
  expression (used anchored with `^...$` in this profile); `minimum`/`maximum` compare numbers;
  `format: "uri"` accepts only HTTP(S) URLs.
- `if`/`then`/`else` evaluate the condition schema and apply the matching branch.
- Unsupported keywords (`$ref`, `$defs`, `allOf`/`anyOf`/`oneOf`/`not`, `dependentSchemas`,
  `dependentRequired`, `unevaluatedProperties`, `contains`, `prefixItems`, `propertyNames`, and
  other Draft 2020-12 features) are schema-document errors. The reference validator rejects a
  schema document that uses them rather than silently ignoring them.

Schema validation is kept distinct from semantic validation. The schema enforces document shape,
required fields, enums, constants, digest syntax, and unknown-field rejection. The reference
validator `scripts/validate-skill-manifest.ts` also enforces cross-field and cross-array semantics
from this document and rejects the schema if its declared dialect is not
`urn:agent-federation:json-schema-subset:0.1`. Every validation error names the offending manifest
path (for example `$.artifacts[1].sha256` or `$.declaredCapabilities.networkEgress.allowedHosts[0]`).

## 3. Document shape

The manifest is a single UTF-8 JSON object at the package root named `skill-manifest.json`. It is
parsed as strict JSON: UTF-8 BOM, invalid UTF-8, duplicate object member names, and malformed JSON
are rejected. Unknown fields are rejected at every object level.

| Field | Required | Meaning |
|---|---|---|
| `profile` | yes | Constant `"skill-manifest.v0.1"`. |
| `skill` | yes | Component identity and entrypoint reference. |
| `artifacts` | yes | Non-empty artifact inventory. |
| `declaredCapabilities` | yes | Declared capability boundaries. |
| `epistemicDisclaimer` | yes | Explicit declaration/integrity/safety boundary. |

### 3.1 `skill`

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Stable component identifier, 1–256 characters matching `^[A-Za-z0-9][A-Za-z0-9._:/-]*$`. Compared case-sensitively; no normalization is applied. |
| `version` | yes | Author-declared component version, 1–128 characters matching `^[0-9A-Za-z][0-9A-Za-z._+-]*$`. Treated as an opaque version string, not a trust signal. |
| `kind` | yes | One of `claude-skill`, `mcp-server`, `opencode-plugin`. |
| `entrypoint` | yes | Canonical package-relative path to the component entry artifact. It MUST also appear in `artifacts[].path`. |
| `uiaIdentityVersion` | yes | Version of the UIA identity model/profile, formatted `UIA-CORE-001@MAJOR.MINOR.PATCH` (for example `UIA-CORE-001@0.3.3`). |

`uiaIdentityVersion` is precisely a **version reference to the UIA identity model/profile**; it is
not a hash or digest. A content digest is not defined by this profile. If a content digest is
needed later, it MUST be introduced as a separately named field with an exact specification of the
bytes it hashes. Inputs such as a bare digest or `sha256:<hex>` are rejected.

### 3.2 `artifacts`

`artifacts` is a non-empty array of objects with `additionalProperties: false`:

| Field | Required | Meaning |
|---|---|---|
| `path` | yes | Canonical package-relative POSIX path (see §4.1). |
| `role` | yes | One of `prompt-instruction`, `executable-script`, `mcp-manifest`, `schema`. |
| `sha256` | yes | SHA-256 of the artifact's actual bytes as 64 lowercase hexadecimal characters, without a `sha256:` prefix. |
| `bytes` | yes | Declared byte length of the artifact's actual bytes, a safe integer `>= 0`. |

Artifact paths MUST be unique after Unicode NFC normalization. The manifest file
`skill-manifest.json` MUST NOT appear in `artifacts`; the manifest never hashes itself (no
self-hash ambiguity). `skill.entrypoint` MUST match one of the declared artifact paths.

### 3.3 `declaredCapabilities`

`declaredCapabilities` is required and has no optional fields; declare emptiness explicitly:

```json
"declaredCapabilities": {
  "toolsRequired": [],
  "toolsForbidden": [],
  "networkEgress": { "mode": "none", "allowedHosts": [] },
  "filesystemAccess": { "read": [], "write": [] },
  "envVarsRequired": []
}
```

Capability declarations are **descriptive inputs to host policy**, not enforcement, grants,
sandboxing, or proof that a host will allow or deny anything. Enforcement requires a
host/runtime-specific mapping and policy.

## 4. Canonical paths and artifact inventory

### 4.1 Canonical package-relative path grammar

Every path in the manifest (`skill.entrypoint`, `artifacts[].path`,
`filesystemAccess.read[]`, `filesystemAccess.write[]`) uses one grammar and is validated exactly as
written:

- non-empty string of at most 512 Unicode code points;
- well-formed Unicode with no unpaired surrogates;
- Unicode NFC. Non-NFC input is rejected, not normalized;
- no C0/C1 control characters (including NUL);
- uses `/` separators only; backslash `\` is rejected;
- relative: MUST NOT start with `/`, MUST NOT end with `/`, MUST NOT have a drive prefix such as
  `C:`, and MUST NOT have a URI scheme such as `file:` or `https:`;
- MUST NOT contain empty segments (`//`) or `.` or `..` segments;
- percent-encoding is checked: every `%` MUST be followed by two hexadecimal digits, and
  percent-encoded `.`, `/`, or `\` (`%2e`, `%2f`, `%5c`, in any letter case) is rejected.

The package root is the directory that contains `skill-manifest.json`. A valid path never escapes
that root. Duplicate artifact paths after NFC normalization are rejected; duplicate filesystem
path declarations within `read` or `write` are rejected as well.

### 4.2 Inventory completeness and verification

The verifier MUST compute byte lengths and SHA-256 digests from actual package bytes; it MUST NOT
trust declared values. A conforming verifier applies these deterministic rules:

1. `skill-manifest.json` itself is excluded from the inventory and MUST NOT be listed in
   `artifacts`. It MUST exist as a regular non-symlink file at the package root.
2. Every listed artifact MUST exist at its canonical path under the package root as a regular file,
   reached without traversing a symlink. Missing files, directories, symlinks, and other
   non-regular entries (for example FIFOs, sockets, or device nodes) are rejected.
3. For every listed artifact, actual byte length MUST equal `bytes` and SHA-256 of the actual bytes
   MUST equal `sha256` (64 lowercase hexadecimal characters). A mismatch is rejected; declared
   values are never used as if they were computed.
4. Completeness is strict: every regular file in the package tree other than the root
   `skill-manifest.json` MUST be listed in `artifacts`. Unlisted files are extra inventory and are
   rejected. Directories are allowed as containers; symlinks and non-regular entries anywhere in
   the package tree are rejected.
5. Duplicate entries, missing artifacts, extra files, and mismatched sizes or digests MUST each
   produce deterministic validation failures, naming the offending manifest path and package path.

The reference helper `verifyArtifactInventory()` implements these rules, and
`bun run validate:skill-manifest -- --package <dir>` runs the schema, semantic, and inventory
checks against a package directory. Package validation is still only a statement about the bytes
present at that moment; it does not prove runtime behavior or safety.

## 5. Capability declarations and tools

### 5.1 Capability identifiers

`toolsRequired` and `toolsForbidden` are arrays of namespaced, versioned, platform-neutral
capability identifiers. Vendor-specific tool names such as `Bash`, `Read`, or `WebFetch` are not
portable identifiers and are rejected.

Identifier grammar:

```text
namespace/name@MAJOR.MINOR.PATCH
```

- `namespace` is one or more lower-case labels separated by dots: `[a-z][a-z0-9-]*` per label.
- `name` is one or more lower-case labels separated by dots: `[a-z][a-z0-9-]*` per label.
- The whole identifier is at most 256 characters.
- `MAJOR.MINOR.PATCH` are non-negative decimal integers without leading zeros; this version is
  part of the identifier.

Examples: `agent-federation/filesystem.read@1.0.0`,
`agent-federation/network.http@1.0.0`.

Versioning semantics: a consumer matches the exact identifier, including its version. A consumer
MUST NOT silently map an unknown namespace, name, or version to a host tool or alias. Unknown
capability identifiers MUST fail closed or be explicitly reported as unsupported; they never
acquire meaning by convention. The reference helper `findUnsupportedCapabilities()` reports
declared identifiers absent from a consumer's supported set for exactly this purpose.

### 5.2 Required/forbidden rules

- `toolsRequired` and `toolsForbidden` MUST be disjoint. An identifier appearing in both is a
  deterministic conformance error naming the offending path and the overlapping identifier.
- Duplicate identifiers within either list are also rejected.
- Disjointness is a declaration-consistency rule only. Neither list enforces anything; a host
  policy must map declared identifiers to actual host controls and enforce them. If a consumer
  cannot map a declaration to its host model, it must fail closed or report it unsupported rather
  than silently dropping or weakening it.

## 6. Network egress declarations

### 6.1 Modes and host lists

`networkEgress.mode` is one of `none`, `allowlist`, or `unrestricted` and `allowedHosts` is always
required:

| `mode` | `allowedHosts` requirement | Meaning |
|---|---|---|
| `none` | MUST be empty | The declaration requests no network egress. |
| `allowlist` | MUST be non-empty | Egress is declared only to hosts matching the listed patterns. |
| `unrestricted` | MUST be empty | No host allowlist is declared. This is not a grant; consumers still apply their own host policy. |

Any other combination is a deterministic conformance error naming
`$.declaredCapabilities.networkEgress.allowedHosts`. Consumers that do not support a mode or host
pattern form MUST fail closed or report it unsupported; they MUST NOT weaken `none` or `allowlist`
into `unrestricted`, or drop entries they cannot interpret.

### 6.2 Host entry syntax and normalization

Each `allowedHosts` entry is one of:

- an exact DNS hostname, for example `api.example.com` or `localhost`;
- a leading-label wildcard `*.` followed by a DNS suffix with at least two labels, for example
  `*.cdn.example.com`;
- a canonical IPv4 literal in dotted-decimal form, for example `192.0.2.10`;
- a bracketed canonical IPv6 literal, for example `[2001:db8::1]`.

Entries MUST NOT include a scheme, port, path, query, fragment, userinfo, percent escapes, or
trailing dot. Ports are not part of host matching semantics: this profile declares hostnames only
and never port constraints. Unbracketed IPv6 literals and wildcard forms other than a complete
leading `*.` label are rejected.

Normalization rules:

- Hostnames are converted to lower-case ASCII with IDNA (UTS #46 through the platform URL host
  parser); Unicode hostnames are accepted and compared in their `xn--` A-label form. Invalid
  labels (empty, over 63 characters, leading/trailing hyphen, underscore, or other non-LDH
  characters) are rejected.
- DNS entries are ASCII lower-case after normalization. A trailing root dot is rejected in declared
  entries; an observed request host may have one trailing dot removed before matching.
- IPv4 literals MUST be canonical dotted-decimal with four octets, each `0`–`255`, without leading
  zeros. Alternate IPv4 spellings (for example `127.1`, `0x7f.0.0.1`, or `0177.0.0.1`) are
  rejected. IPv6 literals MUST be bracketed; they are canonicalized to lower-case compressed form
  (for example `[2001:0db8::1]` becomes `[2001:db8::1]`). IPv4-mapped IPv6 literals remain IPv6
  literals in canonical form and do not match IPv4 entries.
- Duplicate host entries after normalization are rejected.

### 6.3 Matching semantics

Matching is host-only and case-insensitive after normalization:

- An exact hostname or IP literal matches only the identical normalized host or address.
- A wildcard `*.suffix` matches any DNS hostname with one or more labels before `.suffix` (strict
  subdomains at any depth). It does NOT match the suffix apex itself, single-label names, or IP
  literals.
- `localhost`, loopback addresses, private-network addresses, link-local addresses, and metadata
  addresses receive no implicit treatment: they match only when explicitly declared as an exact
  entry. A DNS hostname naming a private service may also be covered by a valid wildcard that
  matches that hostname (for example `*.internal.example.com`). IP literals never match wildcard
  entries, `*.localhost` is rejected, and `localhost` requires an exact entry. Consumers remain
  responsible for stricter local network policy, and host declarations do not themselves allow or
  block traffic.
- Matching is against the hostname independent of port; no port rule is implied.

The reference helpers `normalizeHostPattern()`, `matchesAllowedHost()`, and `egressAllowsHost()`
implement these normalization and matching rules for validation and fixture parity. They are
validation/semantics helpers, not runtime policy enforcement.

## 7. Filesystem access and environment variables

`filesystemAccess.read` and `filesystemAccess.write` are arrays of canonical package-relative path
declarations using §4.1. They may be empty; duplicates within either list are rejected. Absolute
system paths are not representable in v0.1: host-specific locations outside the package root need
host policy and are not portable manifest declarations. These paths describe intent only and do
not grant access or enforce a sandbox.

`envVarsRequired` is an array of unique portable environment variable names matching
`^[A-Za-z_][A-Za-z0-9_]*$`. It declares names only; values and secrets MUST NOT appear in the
manifest. A declaration does not supply the variable or grant access to a value.

## 8. Author workflow: publishing a manifest

1. Build the component package so that its entry artifact and all shipped files are final.
2. List every regular file other than the root `skill-manifest.json` in `artifacts`, using canonical
   package-relative paths, accurate roles, byte lengths, and SHA-256 digests computed from the
   actual files. Do not include the manifest itself.
3. Set `skill.id`, `skill.version`, `skill.kind`, `skill.entrypoint`, and
   `skill.uiaIdentityVersion`. Use `UIA-CORE-001@MAJOR.MINOR.PATCH` for the UIA identity model
   version.
4. Declare the minimal capability boundaries explicitly: `toolsRequired` and `toolsForbidden`
   (disjoint), `networkEgress` mode and host list, `filesystemAccess` read/write paths, and
   `envVarsRequired`. Empty arrays and `mode: "none"` mean "declared empty", not an unstated grant.
5. Include the fixed `epistemicDisclaimer` object. Do not add descriptions of trust, certification,
   acceptance, or safety.
6. Write `skill-manifest.json` at the package root next to the component files, UTF-8 without BOM.
7. Validate the manifest and package inventory from the repository root:

```bash
bun scripts/validate-skill-manifest.ts skill-manifest.json
bun scripts/validate-skill-manifest.ts --package <component-package-dir>
```

8. Publish the manifest alongside the component. A minimal valid example is
   [`specs/examples/skills/valid-readonly-skill.json`](../../specs/examples/skills/valid-readonly-skill.json).
   The fixtures under `specs/examples/skills/` demonstrate validity and invalidity of the profile
   only; they do not imply trust, acceptance, or the existence of an attestation.

The existing `pack:core000` command and Contract Builder do **not** package or verify this profile.
PAP packaging, profile compilation in Contract Builder, assessor attestations, and gateway
`skill.strict@0.1` enforcement remain separate downstream work.

## 9. Consumer workflow: validation and independent integrity checking

1. Parse the manifest bytes as strict UTF-8 JSON without BOM or duplicate object member names.
2. Validate the schema document dialect (`urn:agent-federation:json-schema-subset:0.1`) and keyword
   subset, then validate the manifest against the schema and the semantic rules in this document.
   Reject on any error; every error names the offending path.
3. Independently verify the artifact inventory against the actual package bytes using the rules in
   §4.2. Compute SHA-256 and byte lengths from the files; do not trust the declared values. Reject
   missing, extra, duplicate, symlinked, non-regular, or mismatched files.
4. Compare declared capability identifiers against the consumer's supported set and fail closed or
   report unsupported identifiers. Map declared capabilities to host policy only where the host has
   an explicit mapping; declarations never authorize anything by themselves.
5. Interpret `networkEgress` per §6. Consumers that cannot interpret a mode or host form must fail
   closed rather than weakening it. The host still enforces its own network policy.
6. Treat the result as a validated self-declaration with checked static integrity, not as an
   acceptance, trust verdict, or safety certification. Trust assessment belongs to a separately
   specified trust layer.

The control-plane reference validator lives at
[`scripts/validate-skill-manifest.ts`](../../scripts/validate-skill-manifest.ts) and is exposed as
`bun run validate:skill-manifest` (fixtures and schema) and `bun run test:skill-manifest`
(regression suite). It uses the repository's restricted JSON Schema subset rather than a
conforming Draft 2020-12 implementation.

## 10. What this profile guarantees and does not guarantee

**Guarantees (within the stated validator and scope):**

- the manifest conforms to the published schema dialect and semantic rules, with unknown fields
  rejected;
- declared paths are canonical, normalized, relative package paths, and duplicates are rejected;
- capability lists are syntactically valid namespaced/versioned identifiers, disjoint between
  required and forbidden, and egress mode/host-list combinations are internally consistent;
- when a conforming verifier runs §4.2, each listed artifact existed as a regular non-symlink file
  with the declared byte length and SHA-256 at verification time, and unlisted regular files were
  rejected;
- the `epistemicDisclaimer` field states the declaration/integrity/safety boundary.

**Does not guarantee:**

- that the author is who they claim to be, or that the package is trustworthy;
- that the component is safe, correct, malicious-free, or fits any particular runtime;
- that declared capabilities, paths, host lists, or environment requirements are true descriptions
  of runtime behavior;
- that any host grants or enforces the declared capability boundaries;
- that the package was delivered over a trusted channel or remains unchanged after verification;
- any `accepted`/`rejected` trust decision, signature validity, assessor authority, revocation
  status, or compliance certification.

## 11. Downstream and out of scope

This profile and its control-plane validation only define the portable declaration and how to
validate it. The following are explicitly downstream and not delivered by this specification:

- packaging into PAP or `pack:core000`;
- profile compilation in Contract Builder;
- signed assessor attestations, assessor authority, key lifecycle, or revocation;
- gateway `skill.strict@0.1` policy and runtime capability/network/filesystem enforcement;
- probes, runtime monitoring, or claims about component safety or behavior.

A future detached attestation contract must define its own subject/package binding, profile
version coverage, verdict vocabulary, assessor identity and authority, signature verification,
validity window, and revocation semantics.

## 12. Fixtures, registration, and changelog

Reference fixtures under [`specs/examples/skills/`](../../specs/examples/skills):

- [`valid-readonly-skill.json`](../../specs/examples/skills/valid-readonly-skill.json) — minimal
  structurally and semantically valid self-declared manifest. Validity implies neither trust nor
  acceptance.
- [`invalid-contradictory-skill.json`](../../specs/examples/skills/invalid-contradictory-skill.json)
  — overlapping `toolsRequired` and `toolsForbidden`; rejected with a deterministic overlap error.
- [`unverified-network-skill.json`](../../specs/examples/skills/unverified-network-skill.json) —
  valid manifest declaring an egress allowlist; it demonstrates inspectable declaration data, not a
  trust verdict or the existence/absence of an attestation mechanism.

The profile is registered in [`compat-spec.json`](../../compat-spec.json) under
`profiles["skill-manifest.v0.1"]` with its schema, specification, and version. CI runs
`bun run validate:skill-manifest` and `bun run test:skill-manifest`.

### 0.1.0 — 2026-12-24

- Initial `skill-manifest.v0.1` profile with explicit restricted schema dialect
  `urn:agent-federation:json-schema-subset:0.1`.
- Strict schema and semantic validation: unknown fields rejected, canonical package-relative path
  grammar, artifact inventory rules with no self-hash, capability identifier grammar and overlap
  rejection, egress mode/host normalization and matching rules, filesystem path declarations, and
  environment variable names.
- Reference fixtures, package-inventory verifier, tests, CI wiring, and `compat-spec.json`
  registration.
