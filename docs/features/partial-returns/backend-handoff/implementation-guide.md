# Laravel implementation guide

Use [RC.2](../api-contract.md) §§3–15 as the wire/invariant authority and the
[decision register](decision-register.md) for pending production choices. The
following persistence design is a recommendation, not an assertion about existing
Laravel tables, migrations, ORM models or installed packages.

## Domain information that must survive restarts

| Required concept / relationships | Required invariant | Suggested persistence |
| --- | --- | --- |
| Historical order → lines, tender, fees, warehouse, country | Placement facts and immutable order-line identity; finance status explicit; unavailable is not zero | Versioned order aggregate, immutable line/fee snapshots referencing existing order/payment records |
| Return → order → return lines | Independent stable reference; one open across new and active/ambiguous legacy returns | Return header and lines with order/line foreign keys; monotonic reference sequence under order lock |
| Review → line | Requested reason unchanged; approved + rejected = requested; one decision | Immutable decision fields/history; rejection reason and confirmed fault separate from buyer reason |
| Receipt → approved line → condition evidence | One receipt; nonnegative sellable/damaged/nonmatching; sum ≤ approved; at least one physical unit | Receipt header/lines and immutable evidence associations; derive missing quantities |
| Evidence → uploader/session, order, line, purpose, return/condition | Staged versus attached; attach once; never authorize by object URL | Private object record plus association; expiry/quarantine/scan state internal to storage implementation |
| Exclusions → receipt condition | No overlapping condition accounting; mandatory nonmatching exclusion; customer-safe reason | Normalized exclusion buckets frozen only on settlement/zero closure |
| Attempt → return → frozen quote/tender/exclusions | Many failed attempts possible; at most one success; unresolved blocks new execution | Durable attempt and provider-reference/idempotency records; preserve processing across crashes |
| Successful settlement → line/fee | Money/quantity ledgers count only successful outcomes, once | Immutable settlement and component records with uniqueness constraints |
| Order aggregates | Original paid total unchanged; refunded/received/available distinct | Compute from authoritative records or transactionally update derived projections |
| Idempotency → actor/session, country, order, command, target | Same identity + same normalized input replays original result; changed input conflicts | Unique scoped key plus payload digest, state, response status/body and effect identity |
| Guest grant → protected session, buyer, order, historical country | Verified proof precedes exchange; expiry/revocation checked on every request/replay | Server-held proof/grant records; opaque grant ID is not a bearer credential |
| Protected bank access → actor/session/return/destination revision | Exact finance permission + capability; successful current reveal before S6 | Encrypted destination, purpose-limited expiring authorization record, safe access audit |
| Audit/notification/integration effect → transition/attempt | Replay cannot duplicate effects; safe payloads only | Transactional outbox recommended; delivery state/retry record separate from domain state |

Amounts, returned quantities and capabilities cannot be filled from current
catalogue prices, frontend calculations or role names. Keep customer, staff and
warehouse projections as explicit serializers/resources rather than serializing
an ORM model wholesale. Legacy rows remain a discriminated union, with no invented
line quantities or historical finance. See H-01 before finalizing warehouse lines.

## Dependency-ordered delivery

1. Confirm schema/auth ownership, source paid allocations, country/warehouse
   authority, legacy migration plan, and owner decisions. Resolve the narrowly
   scoped H-01/H-02 clarifications; do not silently amend RC.2.
2. Introduce historical snapshots and integrity validation. Backfill only with an
   approved Finance/Tech Lead procedure; flag irreconcilable orders and deny quotes.
3. Implement the pure calculator and test exact vectors in the financial guide.
   Keep arithmetic isolated from HTTP, ORM and provider adapters.
4. Add durable aggregate versions, one-open enforcement and command dedupe; test
   process/database restart recovery before connecting a payment provider.
5. Implement ownership/country/permissions and P1 assignment/capability projections,
   restricted reads, C1–C3, S1/S2 and O1; preserve L1/U1 before enabling new writes.
6. Implement evidence E1–E4 with private storage and lifecycle/authorization checks.
   Integrate approved verified guest proof/session handling and G1.
7. Implement C4/C5/C6, S3 review and S4. Persist creation/review snapshots without
   reusable tokens. Exercise cancellation-versus-review and duplicate submissions.
8. Implement S5 and S9, freeze receipt evidence, and reliably dispatch the Phase 1
   Odoo receipt effect to correct sellable/damaged locations.
9. Implement final S3, S6–S8, protected S10, gateway adapter and trusted S7. Ship
   financial crash recovery, cap alerts and COD operational reconciliation together.
10. Connect actual SMS/push/email and agree the populated inbox envelope. Complete
    O1 labels, order completion/deletion blockers and staged expiry/cleanup jobs.
11. Run backend acceptance, both existing strict frontend consumers, staged
    provider/Odoo smoke tests, and owner sign-offs before rollout.

## Transactions and failure recovery

Recommendations: acquire the order aggregate lock first, then the return/attempt
in a consistent order. Use database uniqueness/conditional writes as a second
defence for one-open returns, one receipt, one successful settlement and scoped
idempotency; the exact mechanism depends on the existing database. Do not rely on
PHP process memory, disabled buttons, cache locks alone or a unique client UUID
without durable scope and payload comparison.

Every write authenticates and re-authorizes current ownership/country/assignment
**before replay**. Inspect a matching dedupe record before stale-version checks;
authorized exact replays return the original status/body, then clients read detail.
Changed payload for the same key returns `409 IDEMPOTENCY_CONFLICT`. Include
expected versions in the normalized command fingerprint; E1 includes byte digest.

For a domain-only command, lock, revalidate state/versions/quantities/quote/evidence,
commit the transition, versions, replay response and outbox identities atomically.
A cap rejection creates no attempt; persist its replayable denial and one safe
alert in the same authority. Rollback must not erase the alert while returning a
supposedly durable rejection. Upload, grant and append-only note have the narrower
version rules in the inventory.

For S6, reserve a durable `processing` attempt and frozen amount/tender/exclusions
inside a short transaction, then commit before provider I/O. Dispatch with a
stable provider idempotency identity. Finalize succeeded/failed under a new lock,
committing settlement, aggregate updates, replay result and outbox exactly once.
Do not hold an ordinary database transaction across arbitrary network waits.
Webhooks/reconciliation must use the same finalizer and validate provider truth.
An outbox/recovery worker is recommended; no queue product is mandated here.

| Failure point | Required recovery |
| --- | --- |
| Before attempt reservation | No payment; retry same intended command safely |
| After reservation, before dispatch | Recover the same attempt/provider identity; do not create a second attempt |
| Provider accepted, response lost | Persist unknown/processing; query provider by original identity through trusted reconciliation |
| Provider success, before DB finalization | Recover original success, finalize once; duplicate webhook cannot pay again |
| DB commit, client response lost | Original command replay or S2 discovery; never fresh-key blind retry |
| Definitive failed provider result | Keep Received; record failed attempt and safe alert; fresh quote, current versions, explicit confirmation and new key |
| Unknown or HTTP service error after dispatch | No evidence of definitive failure; block S6/S8 until trusted resolution |
| Odoo/notification delivery failed after transition | Retry the same effect identity; never repeat physical receipt or settlement |

`200` S6 means settled; `202` is accepted but unresolved. `200` S7 may mean resolved
**failed**, so inspect canonical attempt/return state rather than treating HTTP 200
as universal payment success. `502 REFUND_FAILED` is definitive only when the
authoritative error identifies a failed attempt. `503`, timeout and disconnect are
not such proof. Return lifecycle remains Received for failed/unknown/processing.

Version example: receipt return/order 3/4 → attempt reservation 4/5 → definitive
success or failure 5/6. Unchanged unresolved reconciliation does not increment.
Provider callbacks must never modify the attempt's frozen amount or exclusions.
Store financial dedupe/attempt identities for financial-record lifetime; agree
other retention with Security/Finance. The simulator's process-lifetime maps
provide none of these restart guarantees.
