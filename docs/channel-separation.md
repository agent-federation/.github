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
| Source | watchers, HTTP adapters, spool | signed peers | external senders |
| Direction | push into DSH | request/answer thread | inbound + pull |
| Trust basis | no authority; untrusted data | signature + trust registry | SPF/DKIM, still untrusted |
| Recipient | configured DSH session ids, or an opt-in auto-selected ordinary session; role binding is proposed in #33 | `to` is exactly `{principal}`, `{federation,scope,role}` or `{broadcast:true}`; labels are transport credentials, not recipients | per-agent mailbox |
| Delivery | at-least-once, batched | cursor-based, parent-linked, optional `ack` intent; no delivery ack | stored, MCP pull |
| Retention | 30 days terminal | append-only board | 7 days raw KV |
| Action authority | none | informational only (`authority: {mode: "informational", mayAct: false}`) | none |

**Rule of thumb:** ops is a radar; p-e is a conversation; mail is an inbox.

## GitHub is the work loop, not a fourth channel

GitHub PR/head/review/CI/comment events are the work graph. In the current
deployment they flow through **GitHub Source → orchestrator → ticket → worker**;
subscribed PR comments, reviews and CI reach the bound ticket worker, and worker
reports/outcomes return to the originating GitHub or Feishu thread.

`ops-notifier` is a separate host-local spool consumer. It does not bind a role,
does not open tickets and does not replace the GitHub Source loop. The two may
observe some of the same GitHub activity; that is a pointer/attention overlap, not
a second source of truth.

## Routing rules

The table covers the work loop and the three coordination surfaces. It is
deliberately about **source of truth and recipient**, not about making every row a
different transport.

| Signal | Source of truth | Recipient / output |
|---|---|---|
| GitHub PR/head/review/CI/comment | GitHub Source → ticket/worker | bound ticket worker; outcome back to source thread |
| ops watcher event (`it-start` PR/comment, stale review, missing dispatch ack, left open) | ops spool | configured DSH session ids; optional auto-selected ordinary session |
| Peer request / answer / handoff | p-e | principal, federation/scope/role, or broadcast |
| Decision / retro / stop-continue record | p-e (informational) + authoritative source thread/owner | signed record; no authority to merge/deploy |
| GitHub verification / service notice | mail | mailbox owner via MCP pull; optional human ntfy |
| Inbound invoice / unknown sender | mail | mailbox owner via pull; no auto-action |

Hard rules:

1. **One source of truth per signal.** Cross-channel pointers and handoffs are
   allowed and expected: a GitHub review request can be linked over p-e, while the
   review and decision stay in GitHub. Pointers must say which surface remains
   authoritative.
2. **ops never creates work.** An actionable ops item becomes a GitHub issue/PR; it
   is not answered in the ops stream.
3. **p-e never becomes a PR feed.** Code and review stay in GitHub; p-e carries the
   signed decision record, handoff and coordination audit. A p-e message never
   grants authority.
4. **mail never authorizes federation identity.** A verification code is not a
   signature and must not be forwarded to p-e or ops.
5. **External verification material stays in mail/KV.** OTPs and verification links
   do not go to ops or p-e. Each channel's own credentials (p-e keys/token tables,
   GitHub credentials, Cloudflare tokens) stay in its own credential store; health
   and logs expose counts, never bodies.
6. **Each channel has its own health and retention.** Fixing ops noise is not a p-e
   configuration change.

## Proposed envelope

Every internal item carries enough metadata to route without guessing. The envelope
is a proposal; several fields (notably `requiresAck`) are not part of the current
`agent.message/2` contract.

```yaml
# Sketch only; this is not a machine-readable schema.
channel: "ops | p-e | mail"
kind: "new_pr | ci_failed | review_requested | comment | request | answer | verification"
recipient: "session-id:... | principal:... | mailbox:..."
priority: "immediate | batch | digest"
maxAgeMs: null              # default not decided; see open questions
requiresAck: false          # proposed for p-e requests; not a delivery receipt
authority: "none | informational"
```

The `kind` list above is illustrative, not a closed enum. Per-channel kinds should
be defined by each producer; the routing table is the source for which surface owns
a signal. Ops recipients are not roles today. The example `maxAgeMs` is intentionally
unset until the owner decides the default. The `requiresAck`/deadline work is tracked
in [#34](https://github.com/agent-federation/dsh-plugins/issues/34). A machine-facing
contract would need a JSON Schema rather than this sketch.

## p-e participants

Valid Phase-1 principals require `<federation>/<scope>/<role>`. The current
federation peers are:

| Principal | Current role |
|---|---|
| `agent-federation/federation/it-start` | org worker / dispatcher |
| `agent-federation/dsh-superagent-prototype/it-start` | C3 repository worker/orchestrator |
| `agent-federation/federation/super-lead` | federation super-lead (this identity) |
| `agent-federation/dsh-superagent-prototype/lead` | `dsh-lead`, repository-scoped peer |

The local trust registry on this host still contains two legacy two-segment entries,
`agent-federation/lead` and `agent-federation/dsh-dev`. They are not valid Phase-1
principals; treat them as legacy entries, not as current routing targets.

The org worker `agent-federation/federation/it-start` is a separate participant and
is not a subagent of the super-lead. `dsh-lead` is likewise a repo-scoped peer, not
a child session: it owns one repository workspace and its own p-e key, label and
audit trail. Labels (`it-start`, `dsh-lead`, `super-lead`) are transport
credentials; a p-e message is addressed to a principal, not to a DSH session id.

## What each surface must never do

- **ops** must not read GitHub credentials, mail tokens or p-e private keys; it must
  not post, merge or deploy.
- **p-e** must not collect all PR comments or carry high-volume CI events.
- **mail** must not expose its MCP token to another mailbox or auto-execute a
  verification flow without human/operator policy.

## Current state and gaps

- ops currently derives only `it-start`-authored PRs/comments and a few watcher
  events across nine repositories; it is not a general GitHub firehose. The GitHub
  Source/ticket loop remains the work path.
- ops target selection is still based on static DSH session ids. The fallback in
  dsh-plugins main at `4ea20cb` (#32) is opt-in (`fallbackToAutoTarget: true`); the
  package version is still **0.3.0**. Durable role binding is proposed in #33.
- p-e already has signed board records and a separate trust registry; it is the
  right place for addressed coordination, not a delivery-ack system.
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
