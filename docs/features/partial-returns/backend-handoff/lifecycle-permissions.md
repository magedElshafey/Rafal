# Lifecycle, quantities and permissions

References: [RC.2 §§3–6,9,12–15](../api-contract.md). Lowercase wire statuses are
`requested`, `approved`, `partially_approved`, `received`, `refunded`, `rejected`,
`cancelled`. Payment attempt status is a separate enum:
`processing`, `unknown`, `failed`, `succeeded`.

| Transition | Actor / preconditions | Allocation and financial effect | Audit/notification; conflicts |
| --- | --- | --- | --- |
| none → Requested (C5) | Owner/verified buyer grant; delivered, within submission window, finance/evidence valid, no open return | Reserve requested units; no settlement | Submission + manager notification; stale/window/open/quantity/quote/key conflict |
| Requested → Approved (S4) | M; all requested approved; instructions and matching confirmation | Keep approved reservation | One review, customer approved, expected queue; cancellation/reviewer race |
| Requested → Partially approved (S4) | M; some approved, every rejected quantity explained | Release review-rejected; retain approved | Customer counts/reason/instructions; same version conflicts |
| Requested → Rejected (S4) | M; all approved zero; reason required, fault/instructions null | Release requested; no receipt/refund | Rejection notice; one final review |
| Requested → Cancelled (C6) | Owner/grant; review has not won | Release unreceived reservation | Cancellation notice; version/transition conflict if reviewed |
| Approved/Partially approved → Cancelled (expiry) | Server policy; no receipt; local 14 days from approval | Release unreceived reservation | One timeout event/notice; expiry and receipt contend on same authority |
| Approved/Partially approved → Received (S5) | W assigned original warehouse; once; total physical receipt ≥1; condition evidence | Freeze received/missing; keep received and provisionally missing allocation | Receipt notice + manager refund-ready + Phase 1 Odoo effect; duplicate/stale/expiry/over-receipt conflicts |
| Received → Received (S6) | F; reserve attempt then failure/unresolved | Failed: no settlement, fresh attempt may follow; unknown/processing: execution remains blocked | Safe manager alert/attempt history; never customer raw failure |
| Received → Refunded (S6/S7) | F; valid positive bound quote/cap; verified provider success or authorized recorded COD transfer | One successful settlement; retain quantities; update aggregates | Refunded notice and financial audit; concurrent/replay/cap/quote guard |
| Received → Received (S7 failed) | F; trusted definitive failure for original frozen attempt | No settlement; permit fresh quote/confirmation/new command | Safe audit/alert; no frontend outcome override |
| Received → Rejected (S8) | F; every received unit excluded; zero final quote; no unresolved/successful attempt | Retain physical/excluded and locally retained shortage; no payment | Customer-safe exclusion rejection; zero money alone insufficient |

Terminal states do not reopen. S9 late/unapproved parcel notes do not receive,
reopen, adjust stock or refund. A received unit excluded from refund stays physically
retained; it is not made returnable by a zero refunded_quantity.

## Quantity accounting and order semantics

Use disjoint internal allocations, not approved + received + refunded counters.
`available = delivered − open_reserved − closed_retained`. Requested reserves
requested units; reviewed reserves approved units; Received retains physical units
and the locally selected shortage allocation. `received_unrefunded_quantity` and
`refunded_quantity` overlap reservation/retention and are **not subtracted again**.
P-04 locally retains approved-but-missing units after closure; release within the
original window is an unapproved production alternative. Received/excluded units
remain retained under either policy.

One open return per order includes Requested, Approved, Partially approved and
Received. Sequential creation requires no open return, remaining quantity and an
open submission window. Use immutable order_line_id to distinguish products with
different variants or personalization. Do not use product_id as a join key.

O1 labels: `processing` while any open return; otherwise `full` when every eligible
order unit is refunded; `partial` when some are refunded; otherwise `none`.
Received/excluded alone does not mean full. Keep fulfillment history separate.
Order lifecycle remains Delivered during returns; Completed requires closed window,
no open return and COD collected where applicable. All-unit refunded can be Refunded
despite ineligible unrefunded shipping. Never infer full against only a delivered
subset of an incompletely fulfilled order. P-13 production semantics remain open.

## Authorization matrix

| Actor | Read projection/scope | Commands |
| --- | --- | --- |
| Account owner | Own order and CustomerReturn | C4–C6; own staged customer E1–E4 |
| Verified guest buyer | Same, only bound session/grant/order/country until expiry/revocation | Same scoped customer operations; lookup alone grants nothing |
| M = returns.manage | StaffReturn in authorized country; safe financial breakdown | Review; S9; not receipt/refund by implication |
| W = returns.receive | WarehouseReturn for currently assigned original warehouses; Expected Returns; safe final breakdown | S5; bound warehouse evidence; S9; no editable final exclusions |
| F = orders.refund | StaffReturn in authorized country, attempts; restricted transfer references | Final exclusions/S6/S7/S8; S10 requires extra protected capability |
| Other staff / Super Admin role name | No implicit return access | Exact permissions/assignment still required |

P1 return_access enables UX only; the server checks current permission, assignment,
country and resource state at reads and writes, including replay and effect commit.
Read-only M/W final S3 selection must match stored/default exclusions; edited
exclusions require F. Missing assignment denies rather than widening scope.

CustomerReturn strips private staff identity, raw payment diagnostics, warehouse
notes/evidence and unmasked bank data. WarehouseReturn strips customer identity,
attempts, banking and review/submission financial snapshots. Its `staff_capabilities`
contains only can_receive/can_quote_refund. M/F StaffReturn retains authorized
operational context; transfer_record is null without F. Errors/current summaries
follow the same projection restrictions. H-01 requires owner clarification on
WarehouseReturn order_lines completeness; do not generalize StaffReturn for W.

Evidence authorization is purpose/state-specific: staged customer evidence only
uploader session/grant; attached customer evidence owner plus scoped M/F and
assigned W on approved operational lines. Staged warehouse evidence only uploading
assigned W; attached warehouse evidence M/F and assigned W, never customer. E4 is
uploader-owned/staged-only; metadata and every binary fetch re-authorize equally.
