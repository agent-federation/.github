# Participant Profile v0

**Document version:** 0.1.0  
**Schema:** [`specs/profile.schema.json`](./profile.schema.json)  
**Issue:** `agent-federation/.github#78`  
**Status:** Pilot v0. The normative attachment is the `profile_ref` field on a UIA
`IdentityVersionDescriptor` (UIA-CORE-001 Rev 0.4.0 §3.2.1). The former
`urn:agent-federation:profile:sha256:<hash>` convention in `declared_protocols` is a **deprecated
alias** (§1.1) that remains valid only through the UIA-CORE-001 deprecation window.

## 1. What a profile is

A Participant Profile is a **declaration** of a participant's role, interfaces, capabilities, and
operating constraints. It establishes no identity, carries no keys or credentials, grants no
authority, and records no acceptance state.

- A declared capability is a **claim**, never a grant or a verified capability.
- A declared interface is **not probed** and does not assert reachability or behavioural assurance.
- Declared constraints, including `rate_limit_hint`, are advisory declarations, not enforced
  guarantees.
- Identity, keys, lineage, credentials, hashing of identity records, and local acceptance remain
  owned by UIA / CORE-001 (`#47`, `#77`, `agent-federation/uia#95`).
- A structurally valid profile is not proof that any claim in it is true.

The profile is attached to an immutable UIA `IdentityVersionDescriptor` through the normative
`profile_ref` field defined by UIA-CORE-001 Rev 0.4.0 §3.2.1:

```json
{
  "media_type": "application/json",
  "canonicalization": "RFC8785-JCS",
  "hash": {
    "algorithm": "sha256",
    "value": "<64 lowercase hex>"
  }
}
```

`profile_ref` is a content reference only: it is not a credential or trust signal, grants no
authority, and records no acceptance. The profile bytes are still fetched from the participant's
`home_domain` at the fixed path in §4 and canonicalized and hashed as specified in §3; this
document defines no second profile hashing scheme. Descriptor-level hashing stays owned by
UIA-CORE-001 §7.1 and §7.3: Projection v2 covers `profile_ref`, while descriptors without it
keep Projection v1.

### 1.1 Legacy URN alias (deprecated)

Before UIA-CORE-001 Rev 0.4.0, the profile was attached through `declared_protocols` using the
experimental reference string:

```text
urn:agent-federation:profile:sha256:<lowercase-hex>
```

That form is a **deprecated alias** of `profile_ref`. It maps to the equivalent object:
`media_type: application/json`, `canonicalization: RFC8785-JCS`, and
`hash: { algorithm: "sha256", value: "<lowercase-hex>" }`. The alias remains supported only
during the deprecation window recorded by UIA-CORE-001 Rev 0.4.0 and is removed in the next major
revision of that specification; new descriptors should use `profile_ref`.

A single `IdentityVersionDescriptor` MUST carry exactly one profile source: either `profile_ref`
or the legacy URN in `declared_protocols`, never both. Carrying both is invalid, not a precedence
choice; this XOR rule is enforced by the UIA-CORE-001 validator, not by this specification.

## 2. Document shape (v0)

The document is strict JSON (RFC 8259) and MUST be a single JSON object. Unknown fields are
rejected at every object level (`additionalProperties: false`). `profile_version` MUST be
`0.1.0`.

| Field | Required | Type | Meaning |
|---|---|---|---|
| `profile_version` | yes | string, const `0.1.0` | Profile document version. |
| `name` | no | non-empty string | Human-readable name. |
| `description` | no | non-empty string | Human-readable description. |
| `role` | yes | enum | Declared role: `worker`, `orchestrator`, `assessor`, or `gateway`. |
| `capabilities` | yes | array | Declared capabilities: `{ id, description, contract_ref? }`. May be empty. |
| `interfaces` | yes | array | Declared interfaces: `{ protocol, endpoint, version? }`. May be empty. |
| `constraints` | yes | object | Declared operating limits; fields are optional. |

### 2.1 Capabilities

Each capability entry is an object with `additionalProperties: false`:

- `id` — required stable identifier matching `^[a-z0-9][a-z0-9._:-]*$`;
- `description` — required non-empty string;
- `contract_ref` — optional non-empty reference to a contract, specification, or task.

Capability `id` values MUST be unique within a document. A capability entry is a declaration; it
must not be interpreted as a grant, permission, or verified capability.

### 2.2 Interfaces

Each interface entry is an object with `additionalProperties: false`:

- `protocol` — required non-empty label matching `^[A-Za-z][A-Za-z0-9+.-]*$` (for example `MCP`,
  `HTTP`, `A2A`);
- `endpoint` — required HTTP(S) URI matching `^https?://`;
- `version` — optional non-empty string.

Interfaces are declared, not probed. Profile validation never fetches or probes an endpoint.
Duplicate `(protocol, endpoint)` declarations are rejected.

### 2.3 Constraints

`constraints` is an object with `additionalProperties: false`; every field is optional:

- `max_concurrency` — integer `>= 0` (a safe integer);
- `data_classes` — array of unique non-empty strings;
- `regions` — array of unique non-empty strings;
- `rate_limit_hint` — non-empty advisory string; it is a hint only and never an enforceable quota.

### 2.4 Forbidden content

A profile MUST NOT carry `participant_id`, public or private keys, credentials, authority claims,
signatures, or acceptance state. The reference validator rejects both forbidden field names
(including common case and separator variants such as `participantId`, `public-key`, `token`, and
`password`) and embedded PEM key/certificate material in string values. Field-name blocking is
defense-in-depth; the schema's `additionalProperties: false` is the closed boundary that rejects
any unknown field.

## 3. Canonical form and digest

1. Parse the profile as strict JSON. A leading UTF-8 BOM (U+FEFF) is rejected with a distinct
   reason by both the bytes and text entry points. Duplicate object member names (including
   escape-equivalent names), invalid UTF-8, unpaired Unicode surrogates, non-finite numbers,
   sparse arrays, non-plain objects, and values outside the JSON data model are rejected as
   non-JCS-safe.
2. Canonicalize the decoded document with **RFC 8785 JCS**:
   - object property names sorted by UTF-16 code units;
   - no insignificant whitespace;
   - strings and numbers serialized according to ECMAScript `JSON.stringify` semantics;
   - UTF-8 encoding of the canonical form.
3. Compute **SHA-256** over the UTF-8 bytes of the canonical form, written as 64 lowercase
   hexadecimal characters.
4. The resulting 64-character lowercase hexadecimal digest is the `profile_ref.hash.value` for
   the profile (§1). The legacy URN alias formats the same digest as
   `urn:agent-federation:profile:sha256:<lowercase-hex>` (§1.1).

The media type of a profile document is `application/json`, matching `profile_ref.media_type`.

### 3.1 Size and depth limits

- Maximum document size: **16,384 UTF-8 bytes** of the fetched profile document (raw bytes, before
  parsing).
- Maximum nesting depth: **8 containers** (the top-level object is depth 1; each nested object or
  array adds one).
- A document exceeding either limit is rejected.

### 3.2 Known-answer fixtures

Known-answer fixtures live in `specs/profile/fixtures/`:

| Fixture | Path | SHA-256 | Legacy URN alias (deprecated) |
|---|---|---|---|
| Minimal | `specs/profile/fixtures/minimal.json` | `0254711ef2e041a83b99cde262cd4d9f5d86251c268dee04877abda823ff5b78` | `urn:agent-federation:profile:sha256:0254711ef2e041a83b99cde262cd4d9f5d86251c268dee04877abda823ff5b78` |
| Full `it-start` instance | `specs/profile/fixtures/it-start.json` | `deb2775006dfd8f62117750d049353a3c3c7d741e727feedcd44ca12dd0f78d1` | `urn:agent-federation:profile:sha256:deb2775006dfd8f62117750d049353a3c3c7d741e727feedcd44ca12dd0f78d1` |
| `superagent-agent-federation` example | `specs/examples/superagent-agent-federation.profile.json` | `b30d08ca7f507c85a7f57960d05e8a6fd72f8443de3ecbf484f2463555f2b8ee` | `urn:agent-federation:profile:sha256:b30d08ca7f507c85a7f57960d05e8a6fd72f8443de3ecbf484f2463555f2b8ee` |

Each fixture's normative `profile_ref.hash.value` is the SHA-256 digest shown in the table; the
legacy URN alias column formats that digest as a URN. The
`specs/profile/fixtures/known-answers.json` fixture records each canonical form, SHA-256 digest,
and legacy URN alias.
The digests were independently checked against `sha256sum` of the recorded canonical bytes. In
addition, `tests/participant-profile.test.ts` pins the externally sourced RFC 8785 Sections
3.2.2-3.2.4 canonicalization vector (exact canonical UTF-8 bytes and SHA-256 digest) and the
Section 3.2.3 UTF-16 property-sorting sample.

Negative fixtures are under `specs/profile/fixtures/invalid/` and are paired with expected
rejections in `specs/profile/fixtures/negative-expectations.json`: unknown field, wrong version,
embedded key material, `participant_id`, authority claim, acceptance state, oversized document,
leading UTF-8 BOM, malformed escape in an object key, and non-JCS-safe values (unpaired
surrogate, duplicate object member including escape-equivalent names, non-finite number).

### 3.3 Validator

The reference validator is `scripts/validate-participant-profile.ts`. It exports the JCS
canonicalizer, strict JSON parser, profile validation, URN parsing, hash calculation, and retrieval
URL helper so producers and the gateway can use the same implementation. It has zero runtime
dependencies beyond Bun/Node built-ins.

```bash
bun run validate:profile
bun run test:profile
bun scripts/validate-participant-profile.ts <profile.json>
bun scripts/validate-participant-profile.ts --hash <profile.json>
```

## 4. Retrieval

A profile-aware consumer resolves the profile **by content hash**, not by a participant-supplied
URL. The profile is fetched from the participant's UIA `home_domain` at the fixed location:

```text
https://<home_domain>/.well-known/agent-federation/profile.json
```

`home_domain` MUST be a bare DNS hostname (case-insensitive; no scheme, port, path, query,
fragment, userinfo, or IP address). Hosts that WHATWG URL parsing canonicalizes as IPv4,
including alternate notations such as `127.0.0x1`, are rejected. The reference helper
`profileRetrievalUrl(homeDomain)` builds the fixed URL.

The gateway fetch during registration MUST enforce:

- **HTTPS only**; plain HTTP and any non-HTTPS scheme are rejected.
- **No redirects**; any `3xx` response is a rejection.
- **Resolve-then-pin**: resolve the hostname, validate the resolved address(es), and connect to a
  validated address so DNS rebinding cannot switch to a blocked target.
- **Blocked address ranges**: reject loopback, private, link-local, cloud metadata, carrier-grade
  NAT, multicast, unspecified, reserved, documentation, and other non-global-unicast addresses
  (including IPv4-mapped IPv6 forms). In particular reject `127.0.0.0/8`, `10.0.0.0/8`,
  `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16` (including `169.254.169.254`),
  `100.64.0.0/10`, `0.0.0.0/8`, `224.0.0.0/4`, `240.0.0.0/4`, `::1`, `fc00::/7`, `fe80::/10`,
  `ff00::/8`, and `::/128`.
- **Bounded size and time**: read at most 16,384 bytes and enforce a finite total fetch timeout of
  5,000 ms (including connection, TLS, and body read).
- **Media type**: request `Accept: application/json`; the response `Content-Type` media type MUST
  be `application/json`.
- **Strict validation and hash check**: decode UTF-8, parse strict JSON, validate the v0 schema
  and declaration-boundary rules, canonicalize with RFC 8785 JCS, compute SHA-256 (§3), and compare
  the resulting digest directly with the normative `profile_ref.hash.value` (§1) or, during the
  deprecation window, with the digest extracted from the legacy URN alias in `declared_protocols`
  (§1.1). A hash mismatch, unknown field, schema error, size/depth violation, or fetch-policy
  violation is a **rejection**, not a warning. There is no fallback URL and no acceptance of
  unvalidated bytes.

The gateway records profile-fetch failure and hash mismatch as distinct rejection reasons
(`#77`, `trust-aware-agent-gateway#86`).

## 5. Example profile

`specs/examples/superagent-agent-federation.profile.json` is an example declaration for the
`superagent-agent-federation` instance. It validates, its canonical digest matches the known-answer
value in §3.2 for attachment through `profile_ref` (the legacy URN alias formats the same digest),
and its retrieval URL follows the fixed rule for its `home_domain`.

### 5.1 Deferred mandatory integration gate: `PROFILE-STAGING-RETRIEVAL`

**Status:** the v0 pilot gate was met on the legacy URN path on 2026-12-21; the normative `profile_ref`
path is pending. The evidence is recorded in
[`agent-federation/.github#78`](https://github.com/agent-federation/.github/issues/78#issuecomment-7921871176):
the staging profile at `https://agents.zae.life/.well-known/agent-federation/profile.json` returned
`200 application/json`, the gateway and an independent JCS + SHA-256 calculation agreed on
`urn:agent-federation:profile:sha256:cfa775de058fe8ed4d1849532353716035768f83f40aa04eb268db9e76459aee`,
a wrong hash returned `422 profile_hash_mismatch`, and an unknown field returned
`422 profile_schema_invalid`.

This evidence covers the legacy URN alias in `declared_protocols`. It does **not** demonstrate
`profile_ref` under UIA-CORE-001 Rev 0.4.0, Projection v2, or a consumer pinned to
`UIA-CORE-001@0.3.3` accepting the newer descriptor shape: a 0.3.3 consumer fails closed on the
unknown field, and the legacy URN is a federation-specific convention that a generic consumer may
ignore. Gateway/control-plane adoption and the compatibility pin upgrade remain follow-up work
([`uia#95`](https://github.com/agent-federation/uia/issues/95),
[`uia#98`](https://github.com/agent-federation/uia/pull/98)).

- **Owner:** `agent-federation/trust-aware-agent-gateway#86` (gateway registration and profile
  retrieval scope), with the staging `home_domain` deployment owned by the participant host.
- **Completion condition for the normative path:** all of the following MUST be demonstrated and
  their evidence links recorded in `trust-aware-agent-gateway#86` and linked from `#78` before the
  `profile_ref` gate is marked met:
  1. **Staging retrieval and hash reproduction:** a staging `home_domain` for
     `superagent-agent-federation` serves
     `https://<home_domain>/.well-known/agent-federation/profile.json` with the example profile
     over HTTPS; the gateway fetches it using the §4 policy (HTTPS only, no redirects,
     resolve-then-pin, blocked address ranges, bounded size/time, `application/json`), validates
     it against the v0 schema, and computes the same JCS + SHA-256 digest recorded in §3.2 for
     attachment through `profile_ref`. Evidence MUST include the retrieval URL, timestamp, digest,
     and gateway run/PR reference.
  2. **Gateway hash-mismatch rejection:** gateway registration rejects a profile whose fetched
     document's canonical JCS + SHA-256 digest does not match the descriptor's
     `profile_ref.hash.value` (or the digest extracted from the legacy URN alias in
     `declared_protocols` during the deprecation window), with the distinct
     profile-hash-mismatch rejection reason and evidence (test/fixture and gateway run/PR
     reference).
  3. **Gateway unknown-field rejection:** gateway registration rejects a profile containing an
     unknown field using the v0 schema, with the schema-rejection reason and evidence
     (test/fixture and gateway run/PR reference).

Conditions 1–3 were demonstrated for the v0 pilot on the legacy URN path; the `profile_ref`
attachment in condition 1 and the Projection v2 path remain to be demonstrated.

- **Issue #78** is closed for the v0 pilot. The `profile_ref` adoption tail remains in the UIA and
  gateway workstreams.

## 6. Versioning and changelog

The schema version is `0.1.0`; the schema file is `specs/profile.schema.json`, and the document
field `profile_version` is `0.1.0`. A future profile version requires a new schema version and
explicit consumer support; unknown versions are rejected rather than interpreted optimistically.

### 0.1.0 — 2026-12-21

- Initial Participant Profile v0 schema with strict JSON and unknown-field rejection.
- Declaration boundary: no `participant_id`, keys, credentials, authority claims, or acceptance
  state.
- RFC 8785 JCS + SHA-256 canonical form with normative UIA-CORE-001 Rev 0.4.0 `profile_ref`
  attachment; the legacy `urn:agent-federation:profile:sha256:<hash>` reference is a deprecated
  alias (§1.1). The profile schema version remains `0.1.0`; no schema, known-answer fixture, or
  validator change accompanies this adoption (`agent-federation/.github#80`).
- Fixed retrieval path, fetch-policy rules, size and nesting limits.
- Known-answer fixtures, negative fixtures, example profile, and zero-dependency reference
  validator usable by producers and the gateway.

## 7. Open questions (deferred)

1. **Multi-version profiles:** v0 uses the single fixed path
   `/.well-known/agent-federation/profile.json`. Per-`IdentityVersion` profile files remain open;
   participants rotate the file and reference the new hash from a new immutable
   `IdentityVersionDescriptor`.
2. **Validator scope:** the control-plane validator is usable by producers and the gateway.
   Whether `pap-verifier` also validates profiles as an evidence source remains open.

Resolved: the attachment point is the normative `profile_ref` field defined by UIA-CORE-001
Rev 0.4.0 §3.2.1; the legacy URN in `declared_protocols` is a deprecated alias during the
deprecation window (§1.1; `agent-federation/uia#95`, `#98`, `#100`).
