# Channel separation: ops, p-e and mail

Status: draft for review, 2026-12-28. This is a design sketch, not an adopted
normative contract. It proposes that the organization stops treating ops, p-e and
mail as interchangeable transports.

## Why

The three surfaces answer different questions:

- **ops** — what changed in the work, and does it need attention?
- **p-e** — who is asking whom, with what provenance and expected reply?
- **mail** — what arrived from outside the federation, and can an identity prove it?

Mixing them produces three failures: ops noise competes with conversations, mail
verification material leaks into chat channels, and p-e threads turn into a second
PR feed. The separation is therefore semantic, not merely a UI preference.

## Channel contracts

| | **ops** | **p-e** | **mail** |
|---|---|---|---|
| Purpose | situational awareness | signed coordination | external inbound mailbox |
| Source | watchers, PR/CI, spool | signed peers | external senders |
| Direction | push to lead | request/answer thread | inbound + pull |
| Trust basis | no authority; untrusted data | signature + trust registry | SPF/DKIM, still untrusted |
| Recipient | lead/orchestrator role | principal or label | per-agent mailbox |
| Delivery | at-least-once, batched | parent-linked, acked | stored, MCP pull |
| Retention | 30 days terminal | append-only board | 7 days raw KV |
| Action authority | none | request only; authority separate | none |

**Rule of thumb:** ops is a radar; p-e is a conversation; mail is an inbox.

## Routing rules

| Signal | Channel | Recipient | Output |
|---|---|---|---|
| New PR / head changed | ops | lead role | digest/attention |
| CI failed | ops | lead role | immediate |
| CI passed / watcher tick | ops | lead role | digest or drop |
| Review requested / stale review | ops | lead role | attention |
| Missing dispatch ack | ops | lead role | attention |
| Peer request / answer / handoff | p-e | principal or label | thread + reply |
| Decision / retro / stop/continue | p-e | named principals | signed record |
| GitHub verification / service notice | mail | mailbox owner | MCP pull; human ntfy |
| Inbound invoice / unknown sender | mail | mailbox owner | pull; no auto-action |

Hard rules:

1. **One event, one channel.** Do not mirror the same signal into ops, p-e and mail.
2. **ops never creates work.** An actionable ops item becomes a GitHub issue/PR; it is
   not answered in the ops stream.
3. **p-e never becomes a PR feed.** Code and review stay in GitHub; p-e carries the
   decision, handoff and audit of coordination.
4. **mail never authorizes federation identity.** A verification code is not a
   signature and must not be forwarded to p-e or ops.
5. **No secrets outside mail/KV.** OTPs, verification links and tokens stay in the
   mailbox; health and logs expose counts, never bodies.
6. **Each channel has its own health and retention.** Fixing ops noise is not a p-e
   configuration change.

## Proposed envelope

Every internal item carries enough metadata to route without guessing:

```yaml
channel: ops | p-e | mail
kind: new_pr | ci_failed | review_requested | comment | request | answer | verification
recipient: role:lead | principal:... | mailbox:...
priority: immediate | batch | digest
maxAgeMs: 21600000
requiresAck: false
authority: none | informational
```

The `kind` list above is illustrative, not a closed enum. Per-channel kinds should
be defined by each producer; the routing table is the source for which channel owns
a signal.

`requiresAck` is meaningful only for p-e requests. `authority` is `none` for ops
and mail; p-e messages may carry an informational claim but never grant authority.

## p-e participants

The local trust registry currently contains these peer identities:

| Principal | Label | Scope |
|---|---|---|
| `agent-federation/lead` | `lead` | organization lead |
| `agent-federation/dsh-dev` | `dsh-dev` | DSH development peer |
| `agent-federation/dsh-superagent-prototype/lead` | `dsh-lead` | repository-scoped lead for `dsh-superagent-prototype` |
| `agent-federation/federation/super-lead` | `super-lead` | federation super-lead (this identity) |

The org worker `agent-federation/federation/it-start` is a separate participant
and is not a subagent of the super-lead. `dsh-lead` is likewise a repo-scoped peer,
not a child session: it owns one repository workspace and its own p-e key, label
and audit trail. A p-e message to any of them is addressed to a principal, not to
a DSH session id.

## What each surface must never do

- **ops** must not read GitHub credentials, mail tokens or p-e private keys; it must
  not post, merge or deploy.
- **p-e** must not collect all PR comments or carry high-volume CI events.
- **mail** must not expose its MCP token to another mailbox or auto-execute a
  verification flow without human/operator policy.

## Current state and gaps

- ops currently derives only `it-start`-authored PRs/comments and a few watcher
  events across nine repositories; it is not a general GitHub firehose.
- ops target selection is still based on static DSH session ids; the fallback added
  in `@agent-federation/ops-notifier` 0.3.1 is a safety net, not a role binding.
- p-e already has signed board records and a separate trust registry; it is the
  right place for addressed coordination.
- mail is already isolated on `agents.zae.life` with per-mailbox MCP tokens and
  ntfy as a human notification path.

## Rollout

1. **Agree this contract** with the owner, `it-start` and `dsh-lead` in review.
2. Implement durable ops targets and freshness/coalescing in
   [#33](https://github.com/agent-federation/dsh-plugins/issues/33).
3. Implement dead-letter/ack semantics in
   [#34](https://github.com/agent-federation/dsh-plugins/issues/34).
4. Configure per-channel policies: ops actionable-only, p-e addressed-only, mail
   pull-only.
5. Add a cross-channel test: ops cannot read mail/p-e state; mail cannot post p-e;
   p-e cannot write the ops spool.

## Open questions

- Should ops deliver to one lead role or also to a read-only observer?
- Which ops kinds are immediate versus digest, and what is the default max age?
- Does p-e need an explicit `requiresAck` deadline and escalation, or is a reply
  enough?
- Is `dsh-lead` a permanent repo peer, or should its label be generated per
  workspace?
- Where should this contract live long-term: this page, the operating model, or a
  machine-readable channel registry?
