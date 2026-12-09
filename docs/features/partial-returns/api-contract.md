# Partial Returns shared API contract

**Version: PR-API-0.1.0-rc.2**
**Status: FINAL LOCAL IMPLEMENTATION CANDIDATE — SYNCHRONIZATION AND ENGINEERING ACCEPTANCE PENDING**
Requirements baseline: **PR-REQ-0.1.0** · Owner: Storefront · 2026-12-09.

## 1. Scope, authority and evidence

This is a reviewable design for US-044, US-158, US-051, US-075, US-159 and US-160. No proposed operation is evidence of deployed Laravel support. No API, calculator, simulation, UI, migration or configuration is implemented by this document.

Authority: original specification and confirmed PO decisions → [canonical requirements](requirements.md) → [selected architecture](architecture-decisions.md) → observed implementation → proposals below. Business proposals remain proposals even where concrete wire defaults make this draft reviewable. All new wire names, permission read rules and transport extensions require approval.

Canonical repository-relative path: `docs/features/partial-returns/requirements.md`. SHA-256 verified before drafting:
`92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`.
All 873 non-empty DOCX body paragraphs are present, including tables. Requirements and original examples remain unchanged. Storefront owns the canonical text; Dashboard is a synchronized consumer.

Checkpoint integrity for this review: the requirements hash above is the LF-normalized SHA-256 and still matches. The checked-out `PR-API-0.1.0-draft` at Storefront `80b7f596d2d8c22b9652fcf45a98e081dd10d077` had raw CRLF SHA-256 `DE976902C614FA822D9F3E3870CC43ACCB1B019B083947E74EDCFEE3D4266CF9` and LF-normalized SHA-256 `8E539875A78B75884B6DF1AD933F8C0CE2B9C3382D56581FA8A26A840D23FA12`, not the handoff's expected `6EFA2CE61837626461BF0E4B7B4344F1F614C5675B92A6733781C571FC196EAB`. Phase 01-D accepts `80b7f596d2d8c22b9652fcf45a98e081dd10d077` as the actual reviewed Phase 01-A baseline. The originally reported hash remains unverified.

The active Phase 01-D input is rc.1 at Storefront commit `1178c4a5a3a61730f50cb3e7242064df3460b311`, contract blob `21038da2eef7ef7a9b73c759cc50121990406eb4`, LF SHA-256 `9FF8F0868EAD304E37512668B95795A5B58B6ADDC15E8289C1DDA6F5364E4CD6` and diagnostic raw SHA-256 `627B4BDA9C2515DF732B7C5C8FF5E47353257EC670BEF252F207C2F28483E795`. For future handoffs record the commit, contract blob when available, LF SHA-256 and raw SHA-256. Hash the UTF-8 document after converting CRLF to LF for the normalized digest. Preserve all other content, including whitespace and the final newline. Raw hashes use the file bytes directly.

References: [original DOCX](references/user-stories-v0.1.docx), [request artwork](references/designs/return-request.png), [submitted artwork](references/designs/return-request-submitted.png), [order artwork](references/designs/order-details-partially-returned.png), [audit](audit-report.md), [plan](implementation-plan.md), [API evidence](references/api-reference.md). Screenshots do not approve replacement designs or resolve the three-step/single-page question.

### Source inspection on 2026-12-08

| Repository / checkpoint | Read-only evidence | Findings |
| --- | --- | --- |
| Storefront / `6228453` | `src/features/order-returns/api/{order-returns-api.server,order-return-dto,parse-order-return-dto}.ts`, `utils/order-return-contract.ts`, feature types/server boundary; feature docs | Singular GET/POST return-request; create accepts exactly reason; three legacy statuses; serverApi and server-held session. Current browser mutation uses existing Next mediation. |
| Dashboard / `52b2913` | `src/modules/return-requests/api/return-requests.service.ts`, `schemas/return-request.schema.ts`, `types/return-request.types.ts`, `hooks/useReturnRequests.ts`; Orders service; auth profile service; feature decisions/API reference/plan | Numeric IDs, snake_case, success/message/data, paginated list; request-level approve/reject; exact detail identity checks. Zod permits open status strings; new records still cannot satisfy old required reason/user/order shapes by assumption. |
| Dashboard auth | `src/modules/auth/service/profile.service.ts` | GET /dashboard/auth/profile; roles/permissions and optional country claims; no verified warehouse assignment payload. |
| Dashboard coordination | Existing country-scoped query keys and useCountryOperationMutation | Keep Axios/$http, TanStack Query, RHF/FormWrapper/Zod. Do not force Storefront internals on Dashboard. |

All feature Markdown references were consulted; original DOCX was compared with the canonical text, original images remain accessible. Dashboard source access succeeded; no Dashboard files were changed. Git ownership checking required a command-local safe-directory option for read-only inspection; no Git configuration was written. Historical Postman paths supplied in the brief are context only: no original collection, deployed API tests, payment/Odoo behavior or cross-app runtime verification was available.

### Product scope versus engineering phases

Product Phase 1 includes Odoo return creation on **confirmed warehouse receipt**, sellable → stock, damaged → damaged-returns, nonmatching excluded (BR-16/US-136). Product Phase 2 includes refund credit notes, loyalty/affiliate effects and new multi-country refund behavior. Existing country/session/currency isolation must be preserved in both phases; supporting country fields does not enable unapproved UAE refunds. Engineering Phase 02 is merely the planned shared simulation, not Product Phase 2.

### Phase 01-C targeted review changelog

This table records the Phase 01-C disposition at that checkpoint. The Phase 01-D decisions below supersede its open local-policy and guest-fixture items.

| Finding | Source reviewer | Affected sections / operations | Applied correction | Remaining decision or limitation |
| --- | --- | --- | --- | --- |
| CHK-01 | Dashboard consumer review | Document identity | Recorded both actual baseline hashes, commit and mismatch instead of asserting the unavailable expected artifact. | Final reviewer must accept this provenance or supply the intended baseline. |
| ER-01 / DEC-01 | Independent engineering; Dashboard | 8, 16, 18; S6/S8 | Preserved US-160 half-up/remainder formula, added cumulative caps and explicit low-value/zero-value behavior. | Finance/PO must approve zero-value settlement; P-16 remains open. |
| ER-02 / FIN-01 | Independent engineering; Dashboard | 3.4, C4/C5, S3/S6/S8, 8, 11, 12 | Added a stateless opaque quote token plus normalized selection echo and command binding; server still recalculates. | Protocol proves quote identity, not that a human actually viewed it. |
| ER-03 / LEG-01/02 / TRN-01 | Independent engineering; Dashboard | 2, S1/S2, 13 | Replaced custom read header negotiation with `contract=partial_returns_v1`; defined exact legacy staff DTOs and legacy action capabilities. | Dashboard must add the discriminated parser; command headers still require a narrow transport option. |
| ER-04 / DEC-01 | Independent engineering; Dashboard | 5, 16, 18 | Recorded retain/release shortage alternatives and kept retention as the explicit provisional simulation default. | PO/operations/backend approval required before Phase 02 shortage fixtures. |
| ER-05 | Independent engineering | G1, 9, 18 | Defined the seeded proof/session checks and documented the missing executable guest-session producer. | Guest mutation UI remains locally blocked until an approved protected proof producer exists. |
| ER-06 | Independent engineering | 10, 14, 19, 20 | Split minimum observable simulation behavior from production obligations and deferred Product Phase 2 effects. | No durable jobs/storage/banking/providers are authorized locally. |
| ER-07 | Independent engineering | 3.1–3.3, S2, 15 | Made historical `order_line_id` joins authoritative and sufficient for return cards/detail without catalogue lookup or a new endpoint. | Missing legacy line facts remain unrenderable, never fabricated. |
| ER-08 / AUTH-01–04 / DTO-01 / ERR-01 / OPS-01 | Independent engineering; Dashboard | 3.3–3.4, S2/S5/S9/S10, 9, 11, 15 | Added parcel-note reads, evidence/read matrices, COD capability rules, non-overlap validation, receipt input cleanup and precise errors. | Staff read/bypass, assignment and COD production policies still need owners. |
| CACHE-01 | Dashboard consumer review | 6, 9, P1 | Made actor/session/permission/assignment cache isolation mandatory for return/order financial reads. | Dashboard implementation is a later phase. |

### Phase 01-D final engineering corrections

| Finding | Sections and operations | Resolution |
| --- | --- | --- |
| FINAL-01 | 8, 11, 12, 14, 16 and S6 | Separate canonical calculation, local low-value line protection and order-cap rejection. Deduplicate the alert on replay. |
| FINAL-02 | 3.4, 8, 11, 12 and C4/C5/S3/S4/S6/S8 | Bind the calculation inputs and result with a stateless token. Specify confirmation invalidation and S4's UI confirmation rule. |
| FINAL-03 | 3, 9, 13 and S1/S2/S3/S6/S10 | Define warehouse projections, scoped evidence, and access to COD holder and full bank details. |
| FINAL-04 | 7 and 9, G1 | Define a browser fixture provisioned by the test harness and confined to local development. |

## 2. Design conventions

- Extend current feature/module ownership. Storefront Server Components/server boundaries call the existing HTTP infrastructure; web mutations use the established safe server mediation. Dashboard services use $http/Axios and existing scoped query hooks. No new gateway, frontend calculator, global store or shared npm package.
- Backend owns historical facts, permissions, quantities, amounts, versions and state transitions. Both applications consume the same resources over HTTP. Simulation extends the existing Storefront native Node server, one in-memory state, deterministic fixtures, reset on process restart.
- All paths below are relative to each application's existing configured API base; do not prepend a second /api. Path order numbers are encoded. Numeric IDs are positive safe JSON integers; product_id is never an order_line_id.
- snake_case fields; UTF-8 JSON; success envelope `{success:true,message:string,data:T}`. Lists add `meta:{current_page,per_page,last_page,total}`; page starts at 1, per_page defaults 20, max 100, last_page at least 1 even when empty.
- Money is a nonnegative decimal string with exactly two fractional digits for SAR/AED; negative ledger adjustments are not accepted as refund inputs. Currency ISO code and historical tax rate (decimal fraction string, e.g. "0.15") travel with calculations. Internal simulation arithmetic is integer minor units with rational half-up rounding.
- UTC ISO timestamps with Z; date-only inputs YYYY-MM-DD. Deadline uses Asia/Riyadh, with an **exclusive** next-midnight timestamp: delivery 1 December → submit before 9 December 00:00 Riyadh, i.e. 2026-12-08T21:00:00Z. Server clock wins; late review/receipt/refund remains possible.
- New DTO discriminator `contract_kind:"partial_returns_v1"`. `legacy_return_v0` is a separate read union, never a fabricated new record. Draft version and discriminator are separate concepts.
- Existing Dashboard S1/S2 GETs opt into the new representation with the query parameter `contract=partial_returns_v1`; the parameter is part of the TanStack Query cache identity. Without it, the existing legacy response remains byte-shape compatible. New customer plural paths and S3–S10 commands are already unambiguous and do not negotiate. This avoids custom-header/CORS and `Vary` complexity while keeping strict discriminated parsers at the migration boundary.
- Request headers common to every operation: Accept: application/json, Accept-Language from the existing locale, X-Country-Code matching the order's country. JSON bodies use Content-Type: application/json; uploads use browser-generated multipart boundary. Mutations additionally use `Idempotency-Key` where specified; E3 uses an image-compatible Accept value. Dashboard must add a narrow arbitrary-headers option to its existing `$http` wrapper for these standard command/content headers rather than replace the transport. Normal auth uses the existing customer/staff mechanism; never expose Storefront server bearer secrets. All sensitive responses private/no-store.
- Unknown write fields are rejected with INVALID_REQUEST; responses may add optional fields compatibly, never silently change enum meaning. Clients fail closed on unknown capabilities/status for actions while retaining safe readable history.
- No automatic mutation retries. Quote POSTs are read-only calculations but also use caller-managed cancellation rather than automatic mutation policies.

## 3. Domain and schemas

Schema notation below is normative for this draft: fields are **required and non-null unless marked ? (optional) or | null**. Arrays may be empty unless stated. Server output fields are generated by the authority, never client-writable; command tables explicitly define writable inputs. Strings described as text are plain text, not HTML. Limits on staff free text/IDs not specified in the source are proposed engineering bounds, not PO policy.

### 3.1 Historical order and line context (OrderContext)

| Field | Type / meaning | Owner, stage, mutability |
| --- | --- | --- |
| order_id, order_number | ID; string stable reference | Backend placement; all stages; immutable |
| order_version | positive integer, aggregate concurrency version | Backend; advances on any return/financial/eligibility change |
| country_code, currency | SA or AE; SAR or AED | Historical order; never inferred from current locale |
| original_warehouse_id | ID | Fulfillment authority; immutable for this workflow; assignment changes require separate policy |
| delivered_at, window_closes_at | timestamp or null when not yet delivered | Fulfillment/settings; closes_at exclusive; null never grants eligibility |
| fulfillment_status | existing order status string | Order authority; independent of return.status |
| financial_data_status | available / unavailable / legacy_unverified | Finance/backend; no quote if not available |
| paid_total, refunded_total, remaining_paid | Money | Historical payment and successful refunds, not current cart |
| shipping_paid, gift_wrap_paid, cod_fee_paid | Money | Placement facts; original historical VAT rates also stored internally per fee |
| lines | HistoricalLine[] | Complete order lines, including zero-returnable lines |
| eligibility | Eligibility | Backend projection, no frontend inference |
| refund_method | Method | Historical tender, safe mask only |
| policy | Policy | Server configuration / reason rules, not business approval |

HistoricalLine fields: `order_line_id:ID, product_id:ID|null, name:text, image_url:string|null, variant:string|null, engraving_text:string|null, is_personalized:boolean, purchased_quantity:integer>=1, delivered_quantity:integer>=0, paid_line_amount:Money|null, engraving_unit_amount:Money|null, allocated_discount:Money|null, vat_rate:decimal-string|null, quantities:Quantities, allowed_reason_codes:Reason[]`. Historical name/variant/engraving are snapshots. Missing historical finance is null, never zero/backfilled by the UI. Image URLs are approved historical public product assets, not private evidence. `order_line_id` is the canonical join between return lines, OrderContext, StaffReturn/WarehouseReturn `order_lines` and O1 `return_lines`; current catalogue data is never required to render historical return cards.

Eligibility: `can_create:boolean, blockers:ErrorCode[], open_return_id:ID|null, window_open:boolean`. Quantities:
`available_quantity, open_reserved_quantity, closed_retained_quantity, received_unrefunded_quantity, refunded_quantity`, each nonnegative integer generated by the backend. These are projections, not all additive (see section 5).

Policy: `review_business_days:integer|null, auto_cancel_days:integer|null, max_customer_files_per_line:4, max_file_bytes:5000000, reason_rules:ReasonRule[]`.
ReasonRule: `code:Reason, requires_note:boolean, requires_evidence:boolean, suggested_rafal_fault:boolean`.
Reason wire enums: `damaged, not_as_described, engraving_error, no_longer_needed, other`. Do not mechanically map legacy wrong_item/changed_mind into new evidence-bearing lines. Customer fault suggestion is not staff confirmation.

Method: `kind:original_payment|bank_transfer, provider_label:string|null, masked_destination:string|null`. Before COD submission the two labels are null. Only an authorized F reader of a final COD S3 breakdown receives a separate `account_holder_display:text`. S10 alone returns the full IBAN.

### 3.2 CustomerReturn

| Field | Type / meaning | Stage / owner |
| --- | --- | --- |
| contract_kind | literal partial_returns_v1 | All / server |
| id, reference | ID; order reference plus -R sequence | Create / server; sequence allocated atomically, never client-chosen |
| order_id, order_number, country_code, currency | historical identity | All / server |
| version, order_version | positive integers | All / server; versions are not money or idempotency keys |
| status | requested / approved / partially_approved / received / refunded / rejected / cancelled | All / server transition only |
| created_at, updated_at | timestamp | All / server |
| lines | ReturnLine[], at least one | Submitted lines only / authority |
| instructions | text up to 500 or null | null until approved; customer-safe staff text |
| cancellation_reason | customer_cancelled / receipt_timeout / null | cancelled only |
| closure_reason | review_rejected / all_received_excluded / null | rejected only |
| receipt_confirmed_at | timestamp or null | received/refunded/all-excluded rejection |
| refund | SuccessfulRefund or null | refunded only; never set on failed/unknown attempt |
| refund_progress | not_started / processing / complete | customer-safe; failure and unknown both processing |
| method | Method | All |
| history | HistoryEvent[] | chronological safe lifecycle changes, no private staff identities |
| capabilities | {can_cancel:boolean, can_view_evidence:boolean} | Live actor/state projection |
| submission_estimate | QuoteSnapshot | Create-time estimate snapshot for receipt UI; not a financial entitlement or reusable command token |

ReturnLine:
`id:ID, order_line_id:ID, requested_quantity:int>=1, reason_code:Reason, note:text<=500|null, evidence_ids:ID[], approved_quantity:int|null, rejected_quantity:int|null, rejection_reason:text<=250|null, rafal_fault:boolean|null, receipt:ReceiptLine|null, exclusions:Exclusion[]|null, refunded_quantity:int>=0, refunded_amount:Money, refunded_vat:Money`.
Customer can write selection/reason/note/evidence only at creation. Review counts/fault/reason are null before review; approved + rejected = requested after review. If approved=0, fault=null. Customer reason never overwritten.
ReceiptLine: `sellable_quantity:int>=0, damaged_quantity:int>=0, nonmatching_quantity:int>=0, missing_quantity:int>=0`. Customer sees counts, not warehouse private notes/evidence by default.
Exclusion: `receipt_condition:sellable|damaged|nonmatching, quantity:int>=1, reason_code:used|customer_damage|nonmatching|other, reason_text:text<=250|null`; other requires text, every exclusion has a customer-safe reason. Within a line, the server normalizes/aggregates identical condition/reason buckets, rejects overlapping duplicate accounting, and requires each condition's excluded total to be no greater than that condition's received quantity. Under the provisional no-override rule, all nonmatching units must be covered by nonmatching exclusions. Null before a finalized refund/zero closure; proposal drafts are not persisted as committed exclusions.
SuccessfulRefund: `amount:Money, vat:Money, refunded_at:timestamp, method:Method, lines:QuoteLine[], fees:FeeQuote[]`.
HistoryEvent: `status:ReturnStatus, occurred_at:timestamp`; actor IDs and internal annotations are deliberately absent.

Stage invariants: Requested has no decision/receipt/refund; Approved/Partially approved have decision but no receipt; Received has exactly one receipt and no successful refund; Refunded has receipt and exactly one successful settlement; review-Rejected has approved=0 and no receipt; all-excluded-Rejected has receipt and exclusions covering every received unit, no successful refund; Cancelled has no receipt, may retain prior review. Refunded quantities are zero until settlement; retained physical units are not inferred from those zeros.

### 3.3 Staff and warehouse projections

StaffReturn is CustomerReturn plus `projection:"staff", original_warehouse_id:ID, order_lines:OrderLineDisplay[], customer:{id:ID|null,display_name:text}, review_estimate:QuoteSnapshot|null, receipt_evidence:WarehouseEvidence[]|null, receipt_note:text<=500|null, parcel_notes:OrderNote[], attempts:Attempt[], audit:StaffAudit[], staff_capabilities:StaffCapabilities`.
No full customer email/mobile by default. Expected-return search can match a normalized buyer mobile server-side without echoing it in results. Customer name is necessary for authorized return management; examples use "Synthetic buyer".

OrderLineDisplay fields are required server-owned historical snapshots: `order_line_id:ID, name:text, image_url:string|null, variant:string|null, engraving_text:string|null, purchased_quantity:int>=1`. Both StaffReturn and WarehouseReturn include order_lines for every order line, so assigned warehouse staff do not need broad order-read permission or customer-only C1. Missing optional historical display values stay null; never fill them from current catalogue. This is a read projection of the same order, not duplicate authoritative state. Earlier returns are read through S1 filtered by order_id under the same actor scope.
WarehouseEvidence: `order_line_id:ID, condition:damaged|nonmatching, evidence_ids:ID[], note:text<=500`. Warehouse-only notes/evidence are readable by authorized receiving/managing/refunding staff, never automatically by customer.
ReceiptEvidenceInput: `condition:damaged|nonmatching, evidence_ids:ID[], note:text<=500`; it is nested under one ReceiptInput and deliberately omits a duplicate `order_line_id`. Every evidence ID must already be bound to the outer receipt line, return and condition; mismatches are rejected as INVALID_ATTACHMENT.
StaffAudit: `action:string, actor_id:ID|null, occurred_at:timestamp`; no raw gateway diagnostics.
StaffCapabilities: `can_review, can_receive, can_quote_refund, can_execute_refund, can_reconcile, can_close_without_refund, can_view_bank_details`, all booleans from server. Financial viewers can see safe breakdown without execute permission (US-159 AS-01). For COD, `can_execute_refund` is true only when the actor has F, the restricted bank-transfer workflow is enabled, unexpired bank details exist and the actor can perform the protected reveal/step-up required by S10. This capability allows entry to the workflow. S6 execution also requires a current successful reveal; S6 rechecks those conditions and the external transfer record at execution time.

WarehouseReturn carries `contract_kind:"partial_returns_v1", projection:"warehouse"` and the following fields from the shared models: id, reference, order_id, order_number, country_code, version, order_version, status, original_warehouse_id, order_lines (submitted lines only), instructions, cancellation_reason, receipt_confirmed_at, receipt_evidence, receipt_note and parcel_notes. Its lines carry only order_line_id, approved_quantity, receipt and authorized evidence_ids. Its staff_capabilities contains only can_receive and can_quote_refund. The warehouse projection omits customer identity, banking, audit, attempts and submission/review snapshots. Assigned W reads safe financial breakdown via S3.

Attempt: `id:ID, status:processing|succeeded|failed|unknown, created_at:timestamp, completed_at:timestamp|null, amount:Money, vat:Money, safe_code:ErrorCode|null, reconciliation_required:boolean, transfer_record:{reference:text,transferred_on:date}|null`. Restricted to orders.refund for transfer_record; other authorized staff receive null there. No provider raw error/object. Frozen quote and command identity are retained internally across uncertain outcomes. A new attempt can follow definitive failure, never unknown/processing. A return can have many attempts but at most one successful refund.

### 3.4 Quotes, command results and related schemas

Quote: `stage:customer|review|final, order_version:int, return_version:int|null, quoted_at:timestamp, quote_token:string|null, selection:QuoteSelection, currency:Currency, lines:QuoteLine[], fees:FeeQuote[], amount:Money, vat:Money, prior_refunded_total:Money, remaining_paid:Money, cap_passed:boolean, fees_eligibility:confirmed|conditional|ineligible, method:Method`. Warehouse-only final quotes show method kind with both labels null.
QuoteSelection is stage-specific. Customer quotes accept and echo only `{lines:QuoteCustomerLine[]}`, where each line has `order_line_id, quantity, reason_code`. C5 projects these fields from its full Selection. Review uses `{lines:ReviewLine[]}`. Final uses `{lines:RefundSelection[]}` including condition, quantity, reason code and normalized reason text for each exclusion. Sort by line ID and normalize exclusion buckets consistently. Reject ambiguous duplicates.

Customer and final tokens contain an issuance timestamp and opaque keyed MAC over the canonical facts in section 8. Use a server-only key. Raw IBAN, holder details, private notes, evidence IDs and session credentials stay out of the token payload. Final exclusion reason text is covered by the MAC without being placed in the payload. Review returns quote_token=null and S4 uses UI confirmation.
QuoteSnapshot is Quote without `quote_token`; it preserves `quoted_at` and normalized `selection` for historical display but cannot authorize a later command.
QuoteLine: `order_line_id:ID, quantity:int>=0, amount:Money, vat:Money`.
FeeQuote: `code:shipping|gift_wrap, amount:Money, vat:Money`. Omit zero/ineligible fees; never include cod_fee.
Quote freshness follows resource and policy versions. Submit and review snapshots omit reusable tokens. Signing-key changes require a fresh quote. No quote service or scheduler is required.

CommandResult: `operation_id:string, return_id:ID, reference:string, status:ReturnStatus, version:int, order_id:ID, order_version:int, attempt_id:ID|null`. This is a complete acknowledgement, not a partial CustomerReturn. Clients fetch canonical detail after it; do not pretend it replaces full detail.

CustomerReturnSummary: `contract_kind, id, reference, order_id, order_number, country_code, currency, status, version, created_at, requested_quantity:int, approved_quantity:int|null, estimated_amount:Money|null, refunded_amount:Money`. StaffSummary adds `original_warehouse_id:ID, customer_display_name:text, approved_at:timestamp|null`.
WarehouseSummary has only `contract_kind, id, reference, order_id, order_number, country_code, status, version, original_warehouse_id, approved_quantity:int|null, approved_at:timestamp|null`. Waiting time is derived from timestamps. Staff and warehouse new summaries carry `projection:staff|warehouse` respectively with the corresponding literal value.
Evidence metadata: `id:ID, order_id:ID, order_line_id:ID, return_id:ID|null, purpose:customer_request|warehouse_receipt, condition:damaged|nonmatching|null, media_type:image/jpeg|image/png|image/heic, size_bytes:int, state:uploaded|attached, preview_supported:boolean`. Omit user filenames and storage paths.
BankDetails (restricted): `return_id:ID, account_holder:text<=70, iban:string, expires_at:timestamp`; purpose-limited access only, never placed in normal query cache.
OrderNote: `id:ID, order_id:ID, return_id:ID, kind:unapproved_parcel|late_parcel, text:text<=500, created_at:timestamp`; staff/assigned warehouse only.
Profile addition: `return_access:{read_scope:country|assigned_warehouses|none, warehouse_ids:ID[]}`; actual permissions remain existing verified permissions. This is a proposed server-derived projection, not self-declared assignment.

## 4. Lifecycle transitions

| From → to | Actor / guard | Atomic effects |
| --- | --- | --- |
| none → requested | Owner or verified buyer guest; delivered/window open, no open return, available lines/evidence/banking | Reserve requested units; assign reference; increment order version; notifications/audit |
| requested → approved | returns.manage; all units approved | Persist one decision/fault/instructions; expected warehouse listing |
| requested → partially_approved | returns.manage; some approved | Persist approved/rejected counts/reasons; release review-rejected units; retain approved reservation |
| requested → rejected | returns.manage; all approved counts zero | Close review; release all requested units; reasons visible |
| requested → cancelled | Owner/buyer grant; no review yet | Release reservation; history and notifications |
| approved/partially_approved → cancelled | Server expiry policy only, no receipt; proposed 14 days | Release unreceived reservation; timeout reason; notification; not a customer action |
| approved/partially_approved → received | returns.receive + current original-warehouse assignment; one receipt, total received>=1 | Freeze condition/missing counts; Odoo receipt effect and manager/customer notification |
| received → refunded | orders.refund; positive final quote/cap; successful gateway or recorded COD transfer | Record one successful settlement, quantities/fees/VAT; update order/labels; notifications |
| received → received | Definitive failed refund attempt | Persist failed attempt; staff alert; no monetary/quantity settlement; customer processing |
| received → received | Processing/unknown refund attempt | Freeze financial execution input, block another attempt; reconcile |
| received → refunded | Verified successful reconciliation | Settle original frozen attempt exactly once, not a new payment |
| received → received | Verified failure reconciliation | Mark failed; permit explicitly confirmed new attempt after fresh quote |
| received → rejected | orders.refund; explicit zero closure, all received units excluded | Persist reasons; no payment; retained received units never returnable; close |

No arbitrary status PATCH changes a new return. Zero physical receipt cannot be confirmed (US-075); record exceptional parcel notes instead. No reopening of terminal states in this draft. A zero-priced but nonexcluded refundable item is **not** all-excluded: see D-19 pending policy. Auto expiry must not race a confirmed receipt; the same version guard applies. No scheduler infrastructure required for simulation: deterministic server-clock evaluation at reads/commands is sufficient, with one effect record per actual transition.

Order lifecycle stays Delivered during returns, Completed only after window close/no open return and COD collection where applicable; Refunded when all purchased/delivered units eligible for this order have been refunded, even if shipping remains unrefunded. Incomplete-delivery orders need confirmed fulfillment eligibility; never declare full refund against only a delivered subset.

## 5. Quantity accounting invariants

Use disjoint reservations/retained allocations per order line internally, not a sum of status counters. These conceptual allocations do not require serialized unit IDs or event sourcing.

1. At creation reserve requested units. At review reduce reservation to approved units; rejected units release. Cancellation releases unreceived allocations.
2. For the current open return, reserve requested units while Requested; approved units while Approved/Partially approved; after receipt keep received units plus provisionally held missing units until closure. Received units include exclusions.
3. Closed retained units include refunded units, physically received units excluded from refund, and provisionally held approved-but-unreceived units. Never count the same allocation as approved + received + refunded.
4. `available = delivered - open_reserved - closed_retained`. All operands represent disjoint allocations, with nonnegative result. Availability is quantity-only; eligibility additionally checks deadline/open-return/status.
5. `received_unrefunded_quantity` counts physically received units without successful refund, including permanently excluded units; it overlaps retained/reserved counts and MUST NOT be subtracted again. `refunded_quantity` is successful unit settlement only and also overlaps retained.
6. One open return per order (requested/approved/partially_approved/received) is enforced atomically regardless of available count. Terminal review rejection/cancellation releases appropriate units; all-excluded receipt does not.
7. P-04/U05 has two unapproved alternatives. **Retain**: approved-but-unreceived units move to closed retained allocation when the one-time receipt closes; this prevents a second return/refund but may strand an otherwise eligible customer quantity and requires an operational resolution. **Release**: those physically unreceived units become available again only after closure and only while the original eligibility window remains open; this improves customer recovery but permits a later request for units previously approved and requires careful audit/race handling. Received units—whether refundable or excluded—remain retained under both alternatives. Local simulation uses retain. Keep this decision confined to terminal quantity accounting so an approved production change can replace it directly.
8. Multiple returns on the same product must use order_line_id to separate variants/personalization and historical allocations. Sum of successful refunded quantities cannot exceed purchased quantity; cap applies independently to amounts.

## 6. Operation conventions and inventory

Every operation in section 7 inherits these explicit rules:
- Customer actor C: authenticated order owner or server-bound verified order/buyer grant; correct country. Staff R: proposed read policy described in section 9. M=returns.manage; W=returns.receive plus original-warehouse assignment; F=orders.refund. No role-name or Super Admin bypass.
- No body for GET/DELETE unless stated; no query parameters except listed. Arrays use repeated bracketed keys (`status[]=requested&status[]=received`), never comma-joined values; booleans/numbers use their ordinary scalar form and omitted values are absent. All IDs/path scopes validated. Common failures: 400 INVALID_REQUEST, 401 UNAUTHENTICATED, 403 FORBIDDEN, 404 ORDER_NOT_FOUND/RETURN_NOT_FOUND, 429 RATE_LIMITED, 503 SERVICE_UNAVAILABLE. Hide cross-owner existence with 404; explicit authorized-actor warehouse violations use 403 WAREHOUSE_SCOPE_VIOLATION.
- Field errors are addressed as section 11, including indices + order_line_id. Each operation lists additional validations/errors.
- Mutating commands require Idempotency-Key (UUID), expected_order_version and, for existing returns, expected_return_version. Quote/read operations require no idempotency key. Upload/remove/note/grant have narrower rules below.
- Mutation success acknowledgements use CommandResult; GET detail supplies full projections. Status codes and example payloads are shown per operation. Examples are complete instances of their designated response schema; they are independent snapshots unless explicitly sequential.
- Refetch R1: Storefront fetch current return + order/context/collection through existing boundaries after acknowledgement; local draft reset only after confirmed success. Refresh server-rendered data only where required by current rendering; no unconditional global router.refresh policy.
- Refetch R2: Dashboard replace/refetch actor/session/country-scoped detail, invalidate affected returns/expected-return lists and order detail/list aggregates using existing query patterns. Return and order query keys include a non-secret session identity/authorization generation, or those domains are synchronously evicted on login, logout, permission or warehouse-assignment change. Cancel stale reads; late responses after actor/country/authorization switch cannot populate another scope. No optimistic financial settlement.
- R3: uploads/grants/restricted reads/quotes do not invalidate order lists; reconcile only their local metadata/estimate/session. R4: conflict → fetch authoritative versions, keep draft for comparison, require review/confirmation. Neither app polls by default; navigation/manual refresh reconciles other app's commands.

| ID | Method / path | Classification | Story |
| --- | --- | --- | --- |
| C1 | GET /orders/{orderNumber}/return-context | New proposed endpoint | 044/160 |
| C2 | GET /orders/{orderNumber}/returns | New proposed endpoint | 158 |
| C3 | GET /orders/{orderNumber}/returns/{returnId} | New proposed endpoint | 158 |
| C4 | POST /orders/{orderNumber}/returns/quote | New proposed endpoint | 044/160 |
| C5 | POST /orders/{orderNumber}/returns | New proposed endpoint | 044 |
| C6 | POST /orders/{orderNumber}/returns/{returnId}/cancel | New proposed endpoint | 158 |
| E1 | POST /orders/{orderNumber}/return-evidence | New proposed endpoint, shared staff/customer resource | 044/075 |
| E2 | GET /orders/{orderNumber}/return-evidence/{evidenceId} | New proposed endpoint | 044/051/075 |
| E3 | GET /orders/{orderNumber}/return-evidence/{evidenceId}/content | New proposed endpoint (binary) | 044/051/075 |
| E4 | DELETE /orders/{orderNumber}/return-evidence/{evidenceId} | New proposed endpoint | 044/075 |
| G1 | POST /orders/{orderNumber}/return-access-grants | New proposed endpoint; verification source pending | 044/158 |
| S1 | GET /dashboard/return-requests | Existing with extended response and opt-in filters | 051/075/159 |
| S2 | GET /dashboard/return-requests/{id} | Existing with extended response, opt-in | 051/075/159 |
| S3 | POST /dashboard/return-requests/{id}/quote | New proposed endpoint; review/final union | 051/159/160 |
| S4 | POST /dashboard/return-requests/{id}/review | New proposed endpoint | 051 |
| S5 | POST /dashboard/return-requests/{id}/receipt | New proposed endpoint | 075 |
| S6 | POST /dashboard/return-requests/{id}/refund | New proposed endpoint, includes explicit retry after failure | 159 |
| S7 | POST /dashboard/return-requests/{id}/refund-attempts/{attemptId}/reconcile | New proposed endpoint | 159 |
| S8 | POST /dashboard/return-requests/{id}/close-without-refund | New proposed endpoint | 159 |
| S9 | POST /dashboard/orders/{id}/return-parcel-notes | New proposed endpoint, narrow exceptional notes only | 075 |
| S10 | GET /dashboard/return-requests/{id}/bank-details | New proposed restricted endpoint; production approval pending | 159 |
| P1 | GET /dashboard/auth/profile | Existing with extended response | 075 permissions |
| O1 | GET /orders; GET /orders/{orderNumber}; GET /dashboard/orders; GET /dashboard/orders/{id} | Existing with additive return projections (section 15) | 158/049 |
| L1 | GET/POST /orders/{orderNumber}/return-request; POST /dashboard/return-requests/{id}/approve or /reject | Legacy endpoint requiring compatibility handling | Legacy only |
| U1 | POST /orders/lookup; existing verification adapter; PATCH /dashboard/orders/{id}/status; GET /dashboard/orders/statuses; whole-order cancellation | Existing and unchanged, outside new command design | Preserve |

Inventory check: C1–C6, E1–E4, G1 and S3–S10 are **19 proposed new endpoints**. S1, S2, P1 and the four O1 routes are **seven extended existing endpoints**. L1/U1 are compatibility-preserved operations, not additions to either count.

Expected Returns is S1 with view=expected and warehouse_id, not a second collection. Retry uses S6 with a fresh key only after definitive failure. Read outcome uses S2/attempts; no generic operation-service infrastructure. S7 exists because reconciliation is not a second refund. E3 binary transport is the deliberate exception to JSON success envelopes; errors remain JSON. U1 and legacy unchanged payloads remain their existing repository contracts, not newly asserted full backend specifications. Historical POST /orders/{orderNumber}/verify is unverified supplied context; do not assume it grants mutation authority.

## 7. Per-operation request and response contracts

### C1. GET /orders/{orderNumber}/return-context

C actor; orderNumber path, no query. Response OrderContext (section 3). No state change except deterministic expiry evaluation; read has no version/key requirement. Available for owned delivered or ineligible orders; ineligible returns blockers, not fake data. Financial_data_status=unavailable suppresses quotes. 404 unknown order. Reconcile R3; US-044 AC-01/03/04/05/07/08, AS-01/02/04. Policy values 2/14 and personalized restriction in this example are provisional.

Request body: none.

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "order_id": 10517,
    "order_number": "RF-10517",
    "order_version": 1,
    "country_code": "SA",
    "currency": "SAR",
    "original_warehouse_id": 1,
    "delivered_at": "2026-12-01T12:00:00Z",
    "window_closes_at": "2026-12-08T21:00:00Z",
    "fulfillment_status": "delivered",
    "financial_data_status": "available",
    "paid_total": "700.00",
    "refunded_total": "0.00",
    "remaining_paid": "700.00",
    "shipping_paid": "25.00",
    "gift_wrap_paid": "0.00",
    "cod_fee_paid": "0.00",
    "lines": [
      {
        "order_line_id": 101,
        "product_id": 1101,
        "name": "Synthetic bracelet",
        "image_url": null,
        "variant": null,
        "engraving_text": null,
        "is_personalized": false,
        "purchased_quantity": 5,
        "delivered_quantity": 5,
        "paid_line_amount": "405.00",
        "engraving_unit_amount": "0.00",
        "allocated_discount": "45.00",
        "vat_rate": "0.15",
        "quantities": {
          "available_quantity": 5,
          "open_reserved_quantity": 0,
          "closed_retained_quantity": 0,
          "received_unrefunded_quantity": 0,
          "refunded_quantity": 0
        },
        "allowed_reason_codes": [
          "damaged",
          "not_as_described",
          "engraving_error",
          "no_longer_needed",
          "other"
        ]
      },
      {
        "order_line_id": 102,
        "product_id": 1102,
        "name": "Synthetic engraved necklace",
        "image_url": null,
        "variant": null,
        "engraving_text": "TEST",
        "is_personalized": true,
        "purchased_quantity": 2,
        "delivered_quantity": 2,
        "paid_line_amount": "270.00",
        "engraving_unit_amount": "20.00",
        "allocated_discount": "30.00",
        "vat_rate": "0.15",
        "quantities": {
          "available_quantity": 2,
          "open_reserved_quantity": 0,
          "closed_retained_quantity": 0,
          "received_unrefunded_quantity": 0,
          "refunded_quantity": 0
        },
        "allowed_reason_codes": [
          "damaged",
          "not_as_described",
          "engraving_error"
        ]
      }
    ],
    "eligibility": {
      "can_create": true,
      "blockers": [],
      "open_return_id": null,
      "window_open": true
    },
    "refund_method": {
      "kind": "original_payment",
      "provider_label": "mada",
      "masked_destination": "•••• 0000"
    },
    "policy": {
      "review_business_days": 2,
      "auto_cancel_days": 14,
      "max_customer_files_per_line": 4,
      "max_file_bytes": 5000000,
      "reason_rules": [
        {
          "code": "damaged",
          "requires_note": false,
          "requires_evidence": true,
          "suggested_rafal_fault": true
        },
        {
          "code": "not_as_described",
          "requires_note": false,
          "requires_evidence": true,
          "suggested_rafal_fault": true
        },
        {
          "code": "engraving_error",
          "requires_note": false,
          "requires_evidence": true,
          "suggested_rafal_fault": true
        },
        {
          "code": "no_longer_needed",
          "requires_note": false,
          "requires_evidence": false,
          "suggested_rafal_fault": false
        },
        {
          "code": "other",
          "requires_note": true,
          "requires_evidence": false,
          "suggested_rafal_fault": false
        }
      ]
    }
  }
}
```


### C2. GET /orders/{orderNumber}/returns

C actor; page/per_page query; orderNumber path. Response paginated CustomerReturnSummary|CustomerLegacySummary, most recent first (created_at desc,id desc). No mutation/key/version guard. Empty collection is 200; 404 missing/foreign order. R3. US-158 AC-01/02/05, AS-03.

Request body: none.

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": [
    {
      "contract_kind": "partial_returns_v1",
      "id": 201,
      "reference": "RF-10517-R1",
      "order_id": 10517,
      "order_number": "RF-10517",
      "country_code": "SA",
      "currency": "SAR",
      "status": "requested",
      "version": 1,
      "created_at": "2026-12-02T09:00:00Z",
      "requested_quantity": 2,
      "approved_quantity": null,
      "estimated_amount": "162.00",
      "refunded_amount": "0.00"
    }
  ],
  "meta": {
    "current_page": 1,
    "per_page": 20,
    "last_page": 1,
    "total": 1
  }
}
```


### C3. GET /orders/{orderNumber}/returns/{returnId}

C actor; returnId must belong to path order. No query/body or mutation. Response CustomerReturn|CustomerLegacyReturn; 404 for mismatched ownership. R3. US-158 AC-01–06, AS-02/03; US-044 submitted view. This requested R1 snapshot follows successful C5; retained submission_estimate has its pre-create order version.

Request body: none.

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "contract_kind": "partial_returns_v1",
    "id": 201,
    "reference": "RF-10517-R1",
    "order_id": 10517,
    "order_number": "RF-10517",
    "country_code": "SA",
    "currency": "SAR",
    "version": 1,
    "order_version": 2,
    "status": "requested",
    "created_at": "2026-12-02T09:00:00Z",
    "updated_at": "2026-12-02T09:00:00Z",
    "lines": [
      {
        "id": 501,
        "order_line_id": 101,
        "requested_quantity": 2,
        "reason_code": "no_longer_needed",
        "note": null,
        "evidence_ids": [],
        "approved_quantity": null,
        "rejected_quantity": null,
        "rejection_reason": null,
        "rafal_fault": null,
        "receipt": null,
        "exclusions": null,
        "refunded_quantity": 0,
        "refunded_amount": "0.00",
        "refunded_vat": "0.00"
      }
    ],
    "instructions": null,
    "cancellation_reason": null,
    "closure_reason": null,
    "receipt_confirmed_at": null,
    "refund": null,
    "refund_progress": "not_started",
    "method": {
      "kind": "original_payment",
      "provider_label": "mada",
      "masked_destination": "•••• 0000"
    },
    "history": [
      {
        "status": "requested",
        "occurred_at": "2026-12-02T09:00:00Z"
      }
    ],
    "capabilities": {
      "can_cancel": true,
      "can_view_evidence": true
    },
    "submission_estimate": {
      "stage": "customer",
      "order_version": 1,
      "return_version": null,
      "quoted_at": "2026-12-02T08:59:00Z",
      "selection": {
        "lines": [
          {
            "order_line_id": 101,
            "quantity": 2,
            "reason_code": "no_longer_needed"
          }
        ]
      },
      "currency": "SAR",
      "lines": [
        {
          "order_line_id": 101,
          "quantity": 2,
          "amount": "162.00",
          "vat": "21.13"
        }
      ],
      "fees": [],
      "amount": "162.00",
      "vat": "21.13",
      "prior_refunded_total": "0.00",
      "remaining_paid": "700.00",
      "cap_passed": true,
      "fees_eligibility": "ineligible",
      "method": {
        "kind": "original_payment",
        "provider_label": "mada",
        "masked_destination": "•••• 0000"
      }
    }
  }
}
```


### C4. POST /orders/{orderNumber}/returns/quote

C actor. C4 accepts `{expected_order_version:int,lines:QuoteCustomerLine[]}` with at least one unique line and quantity >=1. It validates historical finance, window, eligibility and reason before quoting. The historical tender determines the method before any COD details are entered. See sections 8 and 11 for errors and confirmation.

Request example (schema defined above/by the operation fields):

```json
{
  "expected_order_version": 1,
  "lines": [
    {
      "order_line_id": 101,
      "quantity": 2,
      "reason_code": "no_longer_needed"
    }
  ]
}
```

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "stage": "customer",
    "order_version": 1,
    "return_version": null,
    "quoted_at": "2026-12-02T08:59:00Z",
    "quote_token": "quote-customer-example-01",
    "selection": {
      "lines": [
        {
          "order_line_id": 101,
          "quantity": 2,
          "reason_code": "no_longer_needed"
        }
      ]
    },
    "currency": "SAR",
    "lines": [
      {
        "order_line_id": 101,
        "quantity": 2,
        "amount": "162.00",
        "vat": "21.13"
      }
    ],
    "fees": [],
    "amount": "162.00",
    "vat": "21.13",
    "prior_refunded_total": "0.00",
    "remaining_paid": "700.00",
    "cap_passed": true,
    "fees_eligibility": "ineligible",
    "method": {
      "kind": "original_payment",
      "provider_label": "mada",
      "masked_destination": "•••• 0000"
    }
  }
}
```


### C5. POST /orders/{orderNumber}/returns

C actor; no query. Body {expected_order_version:int,quote_token:string,lines:Selection[],bank_details: {iban:string,account_holder:text<=70}|null}; online requires null; COD requires nonblank holder and country-prefix/checksum-valid IBAN. C5 validates banking separately. Selection adds `note:text<=500|null` and `evidence_ids:ID[]` (max four) to QuoteCustomerLine. All selected lines must pass evidence/notes/reason/quantity checks now. Key mandatory. Delivered, window open, no open return, finance available. The token must bind the same normalized QuoteCustomerLine selection and order version; the server recalculates before creation. 422 REQUIRED_EVIDENCE_MISSING/INVALID_ATTACHMENT/INVALID_IBAN/INVALID_RETURN_REASON/INVALID_QUANTITY/RETURN_WINDOW_EXPIRED; 409 INVALID_QUOTE/STALE_QUOTE/stale/open/changed quantities/key conflict. Creates Requested, attaches uploads, reserves units, versions, audit/notifications. 201 CommandResult then C3 for submission summary. R1/R4. US-044 AC-01–09 and AS-01–04.

Request example (schema defined above/by the operation fields):

```json
{
  "expected_order_version": 1,
  "quote_token": "quote-customer-example-01",
  "lines": [
    {
      "order_line_id": 101,
      "quantity": 2,
      "reason_code": "no_longer_needed",
      "note": null,
      "evidence_ids": []
    }
  ],
  "bank_details": null
}
```

Success: **201**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "operation_id": "op-example-01",
    "return_id": 201,
    "reference": "RF-10517-R1",
    "status": "requested",
    "version": 1,
    "order_id": 10517,
    "order_version": 2,
    "attempt_id": null
  }
}
```


### C6. POST /orders/{orderNumber}/returns/{returnId}/cancel

C actor; body only expected_order_version and expected_return_version; key mandatory. Requested only. 409 INVALID_TRANSITION/STALE_RESOURCE_VERSION/IDEMPOTENCY_CONFLICT; if review wins INVALID_TRANSITION with current authorized status. Cancel, release, bump versions, notify. R1/R4; US-158 AC-03/04, AS-01. Independent branch from requested R1.

Request example (schema defined above/by the operation fields):

```json
{
  "expected_order_version": 2,
  "expected_return_version": 1
}
```

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "operation_id": "op-example-01",
    "return_id": 201,
    "reference": "RF-10517-R1",
    "status": "cancelled",
    "version": 2,
    "order_id": 10517,
    "order_version": 3,
    "attempt_id": null
  }
}
```


### E1. POST /orders/{orderNumber}/return-evidence

C for customer_request; W for warehouse_receipt. Multipart body fields: order_line_id ID, purpose enum, return_id ID mandatory for warehouse else omitted, condition damaged/nonmatching mandatory for warehouse else omitted, one file binary. Header Idempotency-Key required; no resource version (upload does not reserve units). Same actor/order/line/purpose binding; warehouse target must be approved/partially_approved. Response Evidence metadata. 413 UPLOAD_TOO_LARGE; 415 UNSUPPORTED_MEDIA_TYPE; 422 INVALID_ATTACHMENT; 403 warehouse scope. No domain mutation/notification; staged evidence only. R3; US-044 AC-06/AS-03; US-075 evidence main flow. The JSON below describes multipart text parts only; actual file part is required binary, not JSON/base64.

Request example (schema defined above/by the operation fields):

```json
{
  "order_line_id": 102,
  "purpose": "customer_request"
}
```

Success: **201**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "id": 801,
    "order_id": 10517,
    "order_line_id": 102,
    "return_id": null,
    "purpose": "customer_request",
    "condition": null,
    "media_type": "image/png",
    "size_bytes": 2048,
    "state": "uploaded",
    "preview_supported": true
  }
}
```


### E2. GET /orders/{orderNumber}/return-evidence/{evidenceId}

C only own customer evidence; staff permitted as section 9. Order/evidence path, no query/body. Metadata requires current access, including staged owner. 404 missing/foreign; never disclose storage URLs. No mutation/key/version. R3; US-051 gallery, US-044 upload state.

Request body: none.

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "id": 801,
    "order_id": 10517,
    "order_line_id": 102,
    "return_id": null,
    "purpose": "customer_request",
    "condition": null,
    "media_type": "image/png",
    "size_bytes": 2048,
    "state": "uploaded",
    "preview_supported": true
  }
}
```


### E3. GET /orders/{orderNumber}/return-evidence/{evidenceId}/content

Same authorization and identity checks as E2 on every fetch; no query/body or state change. 200 binary content with actual validated Content-Type, Content-Length, Cache-Control: private, no-store, X-Content-Type-Options: nosniff. Content-Disposition: inline with server-generated safe filename for JPEG/PNG; attachment for HEIC when preview unsupported. This is the one success response without JSON: example headers `Content-Type: image/png`, `Content-Length: 2048`, followed by exactly the 2048 original validated bytes represented by E2 metadata. Do not include fake image bytes in a JSON example. 404 missing/foreign, 410 EVIDENCE_EXPIRED for an authorized expired upload, 403 forbidden. R3; US-044/051/075 gallery. Browser requests go through existing authenticated transport/server boundary, not public object URLs.


### E4. DELETE /orders/{orderNumber}/return-evidence/{evidenceId}

Same uploading actor only, unattached state only, current country/order access. No body/query; Idempotency-Key mandatory, no order version. 409 EVIDENCE_ALREADY_ATTACHED; 404 missing/foreign except replay of actor's recorded delete. Deletes staged bytes/metadata; no order change. R3; US-044 upload removal/AS-03, US-075 evidence. Removal after attachment is not a supported operation.

Request body: none.

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "evidence_id": 801,
    "deleted": true
  }
}
```


### G1. POST /orders/{orderNumber}/return-access-grants

Guest verification exchange, no preexisting return authority. Existing server session plus independently verified, server-bound buyer/order verification result required. Body {verification_id:string}; ID is a non-secret reference to proof already validated by backend, never order/mobile alone. Idempotency-Key required, no resource version. 401 VERIFICATION_REQUIRED or VERIFICATION_EXPIRED, 404 order/buyer mismatch, 429 rate limited. Binds grant to existing protected session; response grant_id is not a bearer credential. No access token is exposed. Production verification integration is pending P-01; simulation uses an explicitly seeded successful verification tied to existing synthetic session, not an arbitrary proof accepted from browser. Response schema fields shown completely; allowed operations restricted to this order. R3, re-read context after session established. US-044 guest precondition, US-158 AS-03.

Request example (schema defined above/by the operation fields):

```json
{
  "verification_id": "verification-example-01"
}
```

Success: **201**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "grant_id": "grant-example-01",
    "order_number": "RF-10517",
    "country_code": "SA",
    "scope": [
      "returns.read",
      "returns.create",
      "returns.cancel",
      "return_evidence.write"
    ],
    "expires_at": "2026-12-02T09:30:00Z"
  }
}
```


### S1. GET /dashboard/return-requests

R actor; `contract=partial_returns_v1` required for the new DTO. Query page/per_page, contract, status[] (new enums), order_id ID, warehouse_id ID, date_from/date_to date range on created_at inclusive store-calendar dates, sort_by created_at|status, sort_dir asc|desc; defaults created_at asc,id asc tie-break. Optional view=expected restricts to approved/partially_approved and requires W plus warehouse_id in verified assignment. Optional q<=100 in expected view matches reference/order/mobile server-side, not returned raw. Ordinary list warehouse filter does not grant assignment. Existing filters remain supported. No body/mutation/key/version. 400 INVALID_REQUEST fields for invalid filter/date/contract, 403 WAREHOUSE_SCOPE_VIOLATION. Response paginated StaffSummary|StaffLegacySummary for M/F. Assignment-only W and all `view=expected` reads return WarehouseSummary and exclude legacy. Mobile search for warehouse returns is an exact normalized match, with no contact fields echoed. Without `contract`, the existing legacy list shape is available only to authorized M/F and remains unchanged and cannot represent new records. R3; US-051 main flow, US-075 expected returns.

Request body: none.

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": [
    {
      "contract_kind": "partial_returns_v1",
      "projection": "staff",
      "id": 201,
      "reference": "RF-10517-R1",
      "order_id": 10517,
      "order_number": "RF-10517",
      "country_code": "SA",
      "currency": "SAR",
      "status": "requested",
      "version": 1,
      "created_at": "2026-12-02T09:00:00Z",
      "requested_quantity": 2,
      "approved_quantity": null,
      "estimated_amount": "162.00",
      "refunded_amount": "0.00",
      "original_warehouse_id": 1,
      "customer_display_name": "Synthetic buyer",
      "approved_at": null
    }
  ],
  "meta": {
    "current_page": 1,
    "per_page": 20,
    "last_page": 1,
    "total": 1
  }
}
```


Warehouse-only S1 example for `view=expected&warehouse_id=1&contract=partial_returns_v1`:

```json
{
  "success": true,
  "message": "OK",
  "data": [{
    "contract_kind": "partial_returns_v1",
    "projection": "warehouse",
    "id": 201,
    "reference": "RF-10517-R1",
    "order_id": 10517,
    "order_number": "RF-10517",
    "country_code": "SA",
    "status": "approved",
    "version": 2,
    "original_warehouse_id": 1,
    "approved_quantity": 2,
    "approved_at": "2026-12-02T10:00:00Z"
  }],
  "meta": {"current_page": 1, "per_page": 20, "last_page": 1, "total": 1}
}
```

### S2. GET /dashboard/return-requests/{id}

R actor; query `contract=partial_returns_v1`, no body. StaffReturn for managing/refunding readers, WarehouseReturn for assignment-only readers, or StaffLegacyReturn for a legacy record readable by M/F. No mutation; no key/version. 404 missing/inaccessible; 403 warehouse violation where known authorized scope; 400 INVALID_REQUEST for an unsupported contract value. Includes canonical attempts for lost-response discovery and authorized `parcel_notes` history. Without `contract`, only authorized M/F can use the existing legacy detail shape. Warehouse-only readers must opt in and cannot read legacy branches. R3; all staff detail workflows, US-159 AS-01. Example is a managing actor reading Requested; no refund permission implied.

Request body: none.

Success: **200**, complete example:

```json
{
    "success":  true,
    "message":  "OK",
    "data":  {
                 "contract_kind":  "partial_returns_v1",
                 "projection":  "staff",
                 "id":  201,
                 "reference":  "RF-10517-R1",
                 "order_id":  10517,
                 "order_number":  "RF-10517",
                 "country_code":  "SA",
                 "currency":  "SAR",
                 "version":  1,
                 "order_version":  2,
                 "status":  "requested",
                 "created_at":  "2026-12-02T09:00:00Z",
                 "updated_at":  "2026-12-02T09:00:00Z",
                 "lines":  [
                               {
                                   "id":  501,
                                   "order_line_id":  101,
                                   "requested_quantity":  2,
                                   "reason_code":  "no_longer_needed",
                                   "note":  null,
                                   "evidence_ids":  [

                                                    ],
                                   "approved_quantity":  null,
                                   "rejected_quantity":  null,
                                   "rejection_reason":  null,
                                   "rafal_fault":  null,
                                   "receipt":  null,
                                   "exclusions":  null,
                                   "refunded_quantity":  0,
                                   "refunded_amount":  "0.00",
                                   "refunded_vat":  "0.00"
                               }
                           ],
                 "instructions":  null,
                 "cancellation_reason":  null,
                 "closure_reason":  null,
                 "receipt_confirmed_at":  null,
                 "refund":  null,
                 "refund_progress":  "not_started",
                 "method":  {
                                "kind":  "original_payment",
                                "provider_label":  "mada",
                                "masked_destination":  "•••• 0000"
                            },
                 "history":  [
                                 {
                                     "status":  "requested",
                                     "occurred_at":  "2026-12-02T09:00:00Z"
                                 }
                             ],
                 "capabilities":  {
                                      "can_cancel":  false,
                                      "can_view_evidence":  true
                                  },
                 "submission_estimate":  {
                                             "stage":  "customer",
                                             "order_version":  1,
                                             "return_version":  null,
                                             "quoted_at":  "2026-12-02T08:59:00Z",
                                             "selection":  {
                                                               "lines":  [
                                                                             {
                                                                               "order_line_id":  101,
                                                                               "quantity":  2,
                                                                               "reason_code":  "no_longer_needed"
                                                                             }
                                                                           ]
                                                           },
                                             "currency":  "SAR",
                                             "lines":  [
                                                           {
                                                               "order_line_id":  101,
                                                               "quantity":  2,
                                                               "amount":  "162.00",
                                                               "vat":  "21.13"
                                                           }
                                                       ],
                                             "fees":  [

                                                      ],
                                             "amount":  "162.00",
                                             "vat":  "21.13",
                                             "prior_refunded_total":  "0.00",
                                             "remaining_paid":  "700.00",
                                             "cap_passed":  true,
                                             "fees_eligibility":  "ineligible",
                                             "method":  {
                                                            "kind":  "original_payment",
                                                            "provider_label":  "mada",
                                                            "masked_destination":  "•••• 0000"
                                                        }
                                         },
                 "original_warehouse_id":  1,
                 "customer":  {
                                  "id":  7001,
                                  "display_name":  "Synthetic buyer"
                              },
                 "review_estimate":  null,
                 "receipt_evidence":  null,
                 "receipt_note":  null,
                 "parcel_notes":  [

                                  ],
                 "attempts":  [

                              ],
                 "audit":  [
                               {
                                   "action":  "return_created",
                                   "actor_id":  7001,
                                   "occurred_at":  "2026-12-02T09:00:00Z"
                               }
                           ],
                 "staff_capabilities":  {
                                            "can_review":  true,
                                            "can_receive":  false,
                                            "can_quote_refund":  false,
                                            "can_execute_refund":  false,
                                            "can_reconcile":  false,
                                            "can_close_without_refund":  false,
                                            "can_view_bank_details":  false
                                        },
                 "order_lines":  [
                                     {
                                         "order_line_id":  101,
                                         "name":  "Synthetic bracelet",
                                         "image_url":  null,
                                         "variant":  null,
                                         "engraving_text":  null,
                                         "purchased_quantity":  5
                                     },
                                     {
                                         "order_line_id":  102,
                                         "name":  "Synthetic engraved necklace",
                                         "image_url":  null,
                                         "variant":  null,
                                         "engraving_text":  "TEST",
                                         "purchased_quantity":  2
                                     }
                                 ]
             }
}
```


### S3. POST /dashboard/return-requests/{id}/quote

R actor for final read-only breakdown (AS-01); M for editable review draft. Body discriminated union: review {stage:review,expected_order_version,expected_return_version,lines:ReviewLine[]}; final {stage:final,expected_order_version,expected_return_version,lines:RefundSelection[]}. ReviewLine fields shown below; final fields defined S6. For R without F final lines must exactly match stored/default exclusions; edits require F. Review requires Requested; final requires Received. Unique lines cover every requested line for review and every received line for final. No key/reservation/persisted quote record; response includes normalized selection and a stateless quote token for final only. Full save validation (instructions/evidence) remains command-owned. 409 stale/transition; 422 invalid quantity or HISTORICAL_FINANCIAL_DATA_UNAVAILABLE. Review cap failures return 422 FINANCIAL_CAP_EXCEEDED. Final quotes may return 200 with the full proposal and cap_passed=false. Disable UI confirmation for that quote. Quote stage/version/selection identifies read context. Clients bind responses to a local form revision plus returned versions, abort stale requests where possible and discard late mismatched responses. R3/R4; US-051 AC-06, US-159 AS-01, US-160. Example review stage; final stage uses the same Quote fields with final quantities and return_version.

Request example (schema defined above/by the operation fields):

```json
{
  "stage": "review",
  "expected_order_version": 2,
  "expected_return_version": 1,
  "lines": [
    {
      "order_line_id": 101,
      "approved_quantity": 2,
      "rejection_reason": null,
      "rafal_fault": false
    }
  ]
}
```

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "stage": "review",
    "order_version": 2,
    "return_version": 1,
    "quoted_at": "2026-12-02T10:00:00Z",
    "quote_token": null,
    "selection": {
      "lines": [
        {
          "order_line_id": 101,
          "approved_quantity": 2,
          "rejection_reason": null,
          "rafal_fault": false
        }
      ]
    },
    "currency": "SAR",
    "lines": [
      {
        "order_line_id": 101,
        "quantity": 2,
        "amount": "162.00",
        "vat": "21.13"
      }
    ],
    "fees": [],
    "amount": "162.00",
    "vat": "21.13",
    "prior_refunded_total": "0.00",
    "remaining_paid": "700.00",
    "cap_passed": true,
    "fees_eligibility": "ineligible",
    "method": {
      "kind": "original_payment",
      "provider_label": "mada",
      "masked_destination": "•••• 0000"
    }
  }
}
```


### S4. POST /dashboard/return-requests/{id}/review

M actor. Body {expected_order_version,expected_return_version,lines:ReviewLine[],instructions:text<=500|null}; every submitted line once. approved_quantity 0..requested, rejection_reason required whenever any rejected (<=250), rafal_fault boolean for positive approved else null. Instructions nonblank if any approved; null for full rejection. Key required; Requested only, one final review. 422 INVALID_QUANTITY/REJECTION_REASON_REQUIRED/RETURN_INSTRUCTIONS_REQUIRED; 409 stale/transition/key conflict. Freeze decision, derive approved/partially_approved/rejected; preserve customer reason, release rejected quantities, notify/create expected view. R2/R4; US-051 AC-01–07, AS-01/02. S4 accepts no quote token. The UI requires a matching review quote and fresh confirmation after any review edit. Under lock, S4 recalculates the estimate before saving the decision and snapshot. A cap failure returns 422 FINANCIAL_CAP_EXCEEDED without saving.

Request example (schema defined above/by the operation fields):

```json
{
  "expected_order_version": 2,
  "expected_return_version": 1,
  "lines": [
    {
      "order_line_id": 101,
      "approved_quantity": 2,
      "rejection_reason": null,
      "rafal_fault": false
    }
  ],
  "instructions": "Send the approved items using the supplied return instructions."
}
```

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "operation_id": "op-example-01",
    "return_id": 201,
    "reference": "RF-10517-R1",
    "status": "approved",
    "version": 2,
    "order_id": 10517,
    "order_version": 3,
    "attempt_id": null
  }
}
```


### S5. POST /dashboard/return-requests/{id}/receipt

W actor, verified original warehouse assignment. Body {expected_order_version,expected_return_version,lines:ReceiptInput[],note:text<=500|null}; ReceiptInput={order_line_id,sellable_quantity,damaged_quantity,nonmatching_quantity,evidence:ReceiptEvidenceInput[]}. Cover each positively approved line once; zeros allowed per line; total received>=1; each line sum<=approved; missing derived. Required condition photo+note when damaged/nonmatching>0; max 4 distinct files per line across conditions provisionally. Key required; Approved/Partially approved only; no prior receipt. 422 INVALID_QUANTITY/REQUIRED_EVIDENCE_MISSING/INVALID_ATTACHMENT; 403 scope; 409 duplicate/stale/transition. Record once, version, Received; synthetic Odoo receipt/audit/notifications. R2/R4; US-075 AC-01–05. Extras/late parcels use S9, never inflate approved quantity.

Request example (schema defined above/by the operation fields):

```json
{
  "expected_order_version": 3,
  "expected_return_version": 2,
  "lines": [
    {
      "order_line_id": 101,
      "sellable_quantity": 2,
      "damaged_quantity": 0,
      "nonmatching_quantity": 0,
      "evidence": []
    }
  ],
  "note": null
}
```

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "operation_id": "op-example-01",
    "return_id": 201,
    "reference": "RF-10517-R1",
    "status": "received",
    "version": 3,
    "order_id": 10517,
    "order_version": 4,
    "attempt_id": null
  }
}
```


### S6. POST /dashboard/return-requests/{id}/refund

F actor. Body {expected_order_version,expected_return_version,quote_token:string,lines:RefundSelection[],transfer_record:{reference:text<=100,transferred_on:date}|null}. RefundSelection={order_line_id,exclusions:Exclusion[]}; complete received lines, unique IDs; exclusion totals are validated per receipt condition and all nonmatching units are excluded under the provisional no-override rule. No client amount accepted. Required key, Received only; token stage/actor/versions/normalized exclusions/amount must match, then the server recalculates and rejects any order-cap excess under the execution lock. A token proves quote identity, not human presentation. Online transfer_record=null; COD requires F, the S10 protected-bank capability and a current successful S10 reveal bound to the same actor, session, return and destination revision and a nonblank reference/date (not future, proposed) recorded after authorized external transfer; this endpoint never triggers a bank transfer. Default positive result 200 CommandResult; attempt acknowledged but still processing/unknown returns 202 same schema with status received. Definitive gateway failure 502 REFUND_FAILED safe error with attempt/current versions; no money committed. Unknown is 202 not a failure eligible for retry. Other 409 INVALID_QUOTE/STALE_QUOTE/stale/REFUND_RECONCILIATION_REQUIRED/INVALID_TRANSITION/ZERO_VALUE_SETTLEMENT_REQUIRES_REVIEW; 403 BANK_DETAILS_ACCESS_DENIED for missing protected reveal/capability. 422 FINANCIAL_CAP_EXCEEDED/INVALID_QUANTITY/EXCLUSION_REASON_REQUIRED/INVALID_TRANSFER_RECORD; 409 LEGACY_WORKFLOW_UNSUPPORTED. Successful settlement freezes financial lines/fees and increments versions exactly once. R2/R4; US-159 AC-01–07, US-160. Explicit retry reuses this operation with a NEW key and fresh versions only after definitive failure.

Request example (schema defined above/by the operation fields):

```json
{
  "expected_order_version": 4,
  "expected_return_version": 3,
  "quote_token": "quote-final-example-01",
  "lines": [
    {
      "order_line_id": 101,
      "exclusions": []
    }
  ],
  "transfer_record": null
}
```

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "operation_id": "op-example-01",
    "return_id": 201,
    "reference": "RF-10517-R1",
    "status": "refunded",
    "version": 5,
    "order_id": 10517,
    "order_version": 6,
    "attempt_id": 901
  }
}
```


### S7. POST /dashboard/return-requests/{id}/refund-attempts/{attemptId}/reconcile

F actor; no frontend outcome override. Body expected versions only; key mandatory. Target attempt belongs to return and is unknown/processing. Server queries/reconciles its trusted provider record (simulation fixture event only), not client assertion. 200 if resolved succeeded/failed; 202 if still unresolved. 409 stale/INVALID_TRANSITION; 503 service failure does not authorize retry. Success commits frozen attempt once, failure releases execution lock without monetary settlement; unresolved remains locked. R2/R4; US-159 AC-06 and P-09/U08. Example independent branch after initial attempt changed Received to unknown (return v4/order v5); resolution is successful.

Request example (schema defined above/by the operation fields):

```json
{
  "expected_order_version": 5,
  "expected_return_version": 4
}
```

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "operation_id": "op-example-01",
    "return_id": 201,
    "reference": "RF-10517-R1",
    "status": "refunded",
    "version": 5,
    "order_id": 10517,
    "order_version": 6,
    "attempt_id": 901
  }
}
```


### S8. POST /dashboard/return-requests/{id}/close-without-refund

F actor; expected versions, quote_token and lines:RefundSelection[]. Key required; Received, no processing/unknown/succeeded attempt; every received unit excluded with reason. Token must be a final zero quote for the same normalized exclusions and versions; server recalculates zero under the lock, no provider call. Zero monetary value alone is insufficient if any unit remains refundable. 422 ALL_RECEIVED_UNITS_MUST_BE_EXCLUDED/EXCLUSION_REASON_REQUIRED; 409 INVALID_QUOTE/STALE_QUOTE/stale/transition/reconciliation required. Rejected closure_reason all_received_excluded; received units remain retained. R2/R4; US-159 AS-02 and AC-05. Independent branch after R1 receipt.

Request example (schema defined above/by the operation fields):

```json
{
  "expected_order_version": 4,
  "expected_return_version": 3,
  "quote_token": "quote-final-zero-example-01",
  "lines": [
    {
      "order_line_id": 101,
      "exclusions": [
        {
          "receipt_condition": "sellable",
          "quantity": 2,
          "reason_code": "used",
          "reason_text": null
        }
      ]
    }
  ]
}
```

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "operation_id": "op-example-01",
    "return_id": 201,
    "reference": "RF-10517-R1",
    "status": "rejected",
    "version": 4,
    "order_id": 10517,
    "order_version": 5,
    "attempt_id": null
  }
}
```


### S9. POST /dashboard/orders/{id}/return-parcel-notes

W with original warehouse assignment or M. Body {return_id,kind:unapproved_parcel|late_parcel,text<=500 nonblank}; key required, no aggregate version because append-only nonfinancial note; return must belong to order, late_parcel requires cancelled. Does not receive/reopen/refund or change reservations. 422 INVALID_REQUEST fields; 403 scope; 404 mismatch. Response OrderNote, staff-only. The same authorized readers can revisit notes through S2 `parcel_notes`; no separate note endpoint is added. R2 order notes/detail only; US-075 AS-01/02. Do not expand into generic messaging.

Request example (schema defined above/by the operation fields):

```json
{
  "return_id": 201,
  "kind": "unapproved_parcel",
  "text": "Synthetic parcel contains one unapproved unit; referred to order manager."
}
```

Success: **201**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "id": 1001,
    "order_id": 10517,
    "return_id": 201,
    "kind": "unapproved_parcel",
    "text": "Synthetic parcel contains one unapproved unit; referred to order manager.",
    "created_at": "2026-12-03T12:00:00Z"
  }
}
```


### S10. GET /dashboard/return-requests/{id}/bank-details

F plus explicit server can_view_bank_details capability, fresh protected session, country scope. Production privilege/step-up mechanism pending P-08/U07; no Super Admin bypass. Query purpose=refund_transfer required; body none. COD Received only, deny if settled/expired. Audited access, no order version/key; 403 BANK_DETAILS_ACCESS_DENIED, 409 INVALID_TRANSITION, 410 BANK_DETAILS_EXPIRED. Only authorized finance final quotes show holder display. This response alone carries full IBAN and records the successful protected reveal server-side against actor, session, return, destination revision and expiry. BankDetails is held only in ephemeral component memory, never query cache/log/analytics/export. Simulation uses synthetic IBAN only and grants narrowly seeded finance actor capability. Example uses an intentionally synthetic checksum-valid SA-format value, not a live bank account. R3; US-159 COD main flow.

Request body: none.

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "return_id": 202,
    "account_holder": "SYNTHETIC TEST HOLDER",
    "iban": "SA5300000000000000000000",
    "expires_at": "2026-12-03T12:05:00Z"
  }
}
```


### P1. GET /dashboard/auth/profile

Existing authenticated staff request; no query/body/key; extended response keeps existing admin/roles/permissions/country fields and adds return_access (section 3). Current assignment must also be checked at every command, not trusted from cached profile. 401 unauthenticated; no new session architecture. R3 and synchronous return/order query eviction or authorization-generation key change on login, logout, permission or assignment change. US-075 preconditions, U01/U02. Complete example uses the existing minimal valid profile plus proposed claims.

Request body: none.

Success: **200**, complete example:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "admin": {
      "id": 9001,
      "name": "Synthetic warehouse actor",
      "email": "warehouse@example.invalid",
      "roles": []
    },
    "roles": [],
    "permissions": [
      "returns.receive"
    ],
    "return_access": {
      "read_scope": "assigned_warehouses",
      "warehouse_ids": [
        1
      ]
    }
  }
}
```

### Additional S3 final-quote and S6 uncertain-outcome examples

S3 final request for R2 (return ID202), after R1 settled and R2 was reviewed/received. This independently illustrates the final union branch; per-line VAT remains provisional P-16.

```json
{
  "stage": "final",
  "expected_order_version": 9,
  "expected_return_version": 3,
  "lines": [
    {"order_line_id": 101, "exclusions": []},
    {"order_line_id": 102, "exclusions": []}
  ]
}
```

HTTP 200:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "stage": "final",
    "order_version": 9,
    "return_version": 3,
    "quoted_at": "2026-12-04T09:00:00Z",
    "quote_token": "quote-final-example-02",
    "selection": {
      "lines": [
        {"order_line_id": 101, "exclusions": []},
        {"order_line_id": 102, "exclusions": []}
      ]
    },
    "currency": "SAR",
    "lines": [
      {"order_line_id": 101, "quantity": 3, "amount": "243.00", "vat": "31.70"},
      {"order_line_id": 102, "quantity": 1, "amount": "135.00", "vat": "17.61"}
    ],
    "fees": [],
    "amount": "378.00",
    "vat": "49.31",
    "prior_refunded_total": "162.00",
    "remaining_paid": "538.00",
    "cap_passed": true,
    "fees_eligibility": "ineligible",
    "method": {"kind": "original_payment", "provider_label": "mada", "masked_destination": "•••• 0000"}
  }
}
```

S6 unknown outcome after R1 attempt was reserved: HTTP 202. The unchanged attempt remains processing/unknown without another version increment until its outcome is resolved; S2 supplies safe_code REFUND_OUTCOME_UNKNOWN and reconciliation_required=true. Do not confuse this acknowledgement with payment success.

```json
{
  "success": true,
  "message": "Refund outcome requires reconciliation.",
  "data": {
    "operation_id": "op-example-01",
    "return_id": 201,
    "reference": "RF-10517-R1",
    "status": "received",
    "version": 4,
    "order_id": 10517,
    "order_version": 5,
    "attempt_id": 901
  }
}
```

Definitive R1 failure instead: HTTP 502; outcome recording increments versions to5/6, no settled funds. Same-key replay returns this same failed attempt; a new confirmed attempt uses fresh versions and a new key.

```json
{
  "success": false,
  "message": "Refund could not be completed.",
  "data": null,
  "code": "REFUND_FAILED",
  "errors": {},
  "field_errors": [],
  "current": {"order_version": 6, "return_version": 5, "return_id": 201, "status": "received"},
  "attempt_id": 901
}
```

## 8. Authoritative financial calculation (US-160)

Historical n = purchased units; L = (historical unit price + engraving per unit) × n − allocated discount, inclusive of historical VAT. Store L, currency and tax rate at placement. Do not reprice from catalogue, current coupon rules, frontend line_total assumptions or displayed unit price.

For k refundable units, when prior successfully refunded units + k = n, amount = L − prior successful line refunds. Otherwise amount = half_up(L × k / n) in minor units. Excluded/missing units are not k. Guard amount against remaining line paid amount and order remaining paid balance before execution. For nonnegative integer numerator A and denominator B, half_up(A/B) = floor((2A+B)/(2B)); arithmetic must avoid precision loss (BigInt or safe integer rational implementation, no dependency required). Decimal parsing and serialization are exact, never authoritative JS float arithmetic.

Allocate fixed discounts proportionally across eligible line gross prices; round each share half-up, apply residual to highest-priced line (first in immutable order-line sequence on a tie). Preserve exact total discount, nonnegative paid lines and historical allocation; impossible historical data requires finance, not guessed allocation. Percentage allocation similarly uses historical line amounts. Loyalty points are a tender, never an allocated discount.

VAT per refund line = half_up(amount × rate / (1+rate)). Fees use their original historical rates; totals sum rounded components. Final amount reconciliation is explicit in source; cumulative VAT residual reconciliation beyond per-line VAT is **not** specified and needs Finance clarification (P-16 extension). Do not silently change VAT to match an aggregate.

Shipping/gift fees may appear once, only on the settlement that makes every unit of the order refunded and when every successfully refunded unit, including prior returns, has confirmed Rafal fault. Prior non-fault unit permanently prevents the fee rule. COD fee never refunded; no separate return-collection charge enters Rafal refund math. Include prior successful fee refunds in cap/duplicate protection. Total ≤ historical paid − successful prior refunds. Processing/unknown attempt reserves the execution, not a successful refund amount.

Customer quote uses requested quantities and reason suggestions; fees are conditional until staff confirmation. Provisionally exclude uncertain fees from numeric amount and set fees_eligibility=conditional, display potential fee note separately; do not imply a guaranteed fee refund. Review quote uses draft approved units/fault, provisional until physical receipt. Final quote uses received minus exclusions, confirmed fault and current history; it is not a payment. SuccessfulRefund alone is settled money.

**Quote and confirmation binding.** Bind customer/final tokens to actor and session scope, country, order and return, stage, resource and policy versions, normalized selection, currency, line and fee amounts and VAT, cap result and quote time. Customer quotes bind the historical tender kind and identity where available. A final token also binds the immutable tender reference or stored COD destination revision. Display labels and account-holder display are presentation fields. A server-side destination or calculation change advances the relevant version. S6 validates the protected reveal and transfer record separately.

Clear the quote and confirmation on any quote-input or scope change. Cancel superseded requests and accept a response only when its request generation, scope, stage, versions and normalized selection match the current request. Customer notes, evidence and COD bank edits do not require requoting. They clear confirmation of the prior command draft, as do S4 instruction edits and S6 transfer reference/date edits. Validate COD details before C5 and confirm the current draft before each write. The token binds a server quote to intent. The UI remains responsible for presentation. Invalid token or selection yields INVALID_QUOTE. A changed bound version or policy yields STALE_QUOTE. Recalculate in the command lock, enforce the C5 deadline independently and resolve authorized same-key replays before revalidation.

**Local low-value line protection.** For validated historical allocation and settlement history, the simulator may limit a nonfinal rounded line amount to the remaining paid amount on that line only when earlier half-up rounding explains the excess. For L=0.02 SAR and n=4, the first two single-unit refunds each settle 0.01. The next single-unit quote is 0.00 after line protection and a hypothetical final unit also has a 0.00 remainder. A refund with nonexcluded units and a zero total stays Received. S6 returns 409 ZERO_VALUE_SETTLEMENT_REQUIRES_REVIEW without provider dispatch or quantity settlement. S8 requires every received unit to be excluded. This local rounding protection and zero-value disposition leave US-160 and the production Finance/PO decision open. Missing, negative or irreconcilable allocations or settlement history fail closed with HISTORICAL_FINANCIAL_DATA_UNAVAILABLE.

**Order-level cap.** After computing all line amounts, VAT and eligible fees, compare the full proposed total to the remaining historical order paid balance under the S6 lock. An excess returns 422 FINANCIAL_CAP_EXCEEDED. For example, 150.00 SAR calculated against 100.00 SAR remaining is rejected in full. S6 allocates no attempt, dispatches no payment, and preserves settled quantities, amounts and lifecycle. Record the safe manager/finance alert once for the authorized command identity in the same authority as the rejection and replay record. C4 and review quotes reject an excess with the same code and no alert. Final S3 returns the complete calculated amount with cap_passed=false and emits no alert. S6 verifies the token and recalculates before rejecting the command. No attempt ID is issued.

**P-16 remains unresolved:** R2 example says 49.30 SAR VAT. X 243 × 15/115 → 31.70; Y 135 × 15/115 → 17.61; per-line sum **49.31**. Aggregate 378 × 15/115 → 49.30. Provisional simulation uses **49.31**, not a specification correction. Canonical requirements remain untouched.

Online payments use original tender, one successful partial refund per return; no store credit/wallet. COD records external transfer reference/date, not an actual bank transaction. An uncertain COD transfer must be operationally reconciled before recording another payment. New multi-country refund behavior, loyalty tender split and affiliate recalculation are Product Phase 2; the DTO preserves currency and isolates country throughout.

S6 rejection example for the 150.00 SAR proposal against 100.00 SAR remaining (HTTP 422). The version tuple identifies the unchanged Received return. Same-key replay returns the same rejection and does not duplicate the alert.

```json
{
  "success": false,
  "message": "The proposed refund exceeds the remaining paid balance.",
  "data": null,
  "code": "FINANCIAL_CAP_EXCEEDED",
  "errors": {},
  "field_errors": [],
  "current": {"order_version": 4, "return_version": 3, "return_id": 203, "status": "received"},
  "attempt_id": null
}
```

## 9. Authorization, projections and guest proposal

| Actor | Proposed read scope | Allowed commands / restrictions |
| --- | --- | --- |
| Customer | Own orders, their return/evidence records | C4–C6, own staged evidence; buyer alone for gifts |
| Guest | Verified order/buyer session-bound grant, expires/revocable | Same restricted customer operations for that order; lookup alone insufficient |
| returns.manage | Return reads in authorized countries, including safe financial breakdown | Review; not receipt/refund unless separately granted |
| returns.receive | Original warehouses in current verified assignment, including safe breakdown for those returns | Expected reads, receipt, condition evidence and parcel notes |
| orders.refund | Country-authorized financial return reads | Final exclusions, refund, reconcile, zero closure; COD execution and restricted bank access only when the additional capability/protected session is verified |
| Other staff | None provisionally | No role-name-derived or guessed global read permission |
| Super Admin | No implicit bypass | Exact permissions and assignment still required until approved |

Local simulation accepts this read policy under U02. The read-only financial roles are M and assigned W; F remains the only execution permission. Security/PO may instead approve a dedicated read permission, but clients must not infer one. Warehouse filter/country membership/URL is never proof of warehouse authority. Profile claim enables UX; server rechecks authoritative assignment on reads/uploads/commands and at effect commit. Missing assignment denies receipt. Assignment revocation between form load and submit yields 403, not silent reassignment. Staff country access cannot authorize a buyer operation.

Evidence authorization is purpose/state specific and applies identically to E2 metadata and every E3 content fetch:

| Evidence state/purpose | Customer/guest | M | Assigned W | F |
| --- | --- | --- | --- | --- |
| staged `customer_request` | Uploading protected session/grant only | No | No | No |
| attached `customer_request` | Owning order/grant while return access remains valid | Authorized country return reviewer | Approved lines after positive review through receipt and terminal history, within current original-warehouse assignment and operational need | Authorized country financial reader |
| staged `warehouse_receipt` | No | No | Uploading W with current original-warehouse assignment | No |
| attached `warehouse_receipt` | No | Authorized country return manager | Current original-warehouse assignment | Authorized country financial reader |

E4 remains the uploading actor's staged-only removal. Revoked assignment/session, wrong purpose/state/line/return/country, guessed ID and cross-owner access do not inherit permission from a previously issued URL. Customer projections never expose warehouse evidence or notes.

CustomerReturn strips private staff identities, actor emails, raw provider outcomes, warehouse evidence/notes and all unmasked banking. Warehouse projection strips finance attempts/bank details and unrelated customer identity. Only finance sees restricted transfer references. Error/current-resource projections follow the same rules.

### Development guest browser fixture

The local test launcher seeds a deterministic synthetic buyer, country, order and verified proof in the existing mock process. It receives a fresh opaque session credential through local test setup outside HTTP and installs it as a host-only HttpOnly test cookie in an isolated loopback browser context using the browser test runner. The cookie follows the existing server-held session pattern and is kept separate from the account cookie so the fixture never signs the guest in or calls /auth/me with guest credentials. Keep fixture IDs deterministic and credentials unpredictable per run. No public bootstrap or endpoint mints credentials.

The existing guest lookup server boundary can resolve the preseeded verification_id for the protected fixture session and matching order after lookup. Lookup establishes no proof. The mock validates the provisioned session and supplies only the non-secret reference. The server-side returns boundary calls G1 with that reference over the existing transport and keeps the credential server-side. G1 consumes proof once and stores a session-bound order, buyer and historical-country grant for 30 minutes, bounded by session expiry. The same authorized idempotency key replays the exchange while the grant remains valid. C1–C6 and customer evidence operations check the current session and grant scope on each request, including replay. Wrong session or expired proof/grant returns 401. A wrong order, buyer or country is concealed with 404 after scope validation. Logout or fixture teardown revokes the session, proof and grant, clears the cookie and discards cached guest returns. Mock restart resets all records.

Enable provisioning only through the explicit local test launcher, with a loopback-bound mock and local development Storefront, using the configured loopback mock backend. Fixture provisioning stays in test/mock code outside production bundles. Production mode rejects fixture cookies and never forwards them, and the mock refuses production startup. The shared return API still receives an already verified proof reference through G1. Production proof creation and protected guest-session binding remain pending P-01.

No raw banking or attachment data in analytics/logs/errors. Secret headers and verification material redacted. Cross-country lookup, guessed reference, ID substitution and gift-recipient attempts must be tested. All shared GET caches isolate actor/session/authorization-generation/country. Login, logout, permission and assignment changes synchronously evict return/order financial domains or change their key generation; late responses from the prior scope are discarded. No automatic cross-country redirect occurs on a server permission error.

Transport validation also preserves existing CSRF/origin protections for cookie-bound web mutations. The proposed guest grant must remain server-held/session-bound through the approved mediation; grant_id alone can never be accepted as authority by a shared backend endpoint.

## 10. Evidence transport and storage proposal

E1 accepts **one** binary file per request and bounded multipart metadata; 5,000,000 bytes per file (decimal MB proposed interpretation), total request cap 5,100,000 including metadata. Keep existing small generic JSON limit; do not globally increase it. Limit ID/text metadata; reject extra parts, unsupported encodings and content-length/stream overrun. Max four distinct attachments per customer line, and provisionally four per warehouse line across damaged/nonmatching conditions (U12).

Validate magic bytes/media type versus permitted JPEG/PNG/HEIC, size and target ownership server-side; filename/MIME alone is insufficient. Simulation may check supported signatures and bounds without image-processing dependencies; production malware scanning, decompression protection and trusted image decoding remain backend/storage responsibilities. Reject unverifiable content rather than declaring it safe. No SVG, HTML or public storage path. HEIC may be downloaded with no inline preview; don't add conversion services solely for simulation.

Stable upload ID bound to actor, order, order line, purpose and optional return. A customer upload can attach once, atomically during C5, only to that selected line; warehouse upload attaches once at S5 to the same return/line/condition. A failed command leaves uploads staged. No metadata for another customer/session; staff cross-app access is authorized via the same backend E2/E3 resource, not importing another application's fixtures.

Remove staged upload via E4. Attached evidence is immutable to clients; later retention cleanup is backend-owned. Upload failure allows explicit retry with the same key/same binary and metadata fingerprint; changed bytes need a new key. Failed/incomplete upload cannot satisfy required evidence. Handle JSON errors on binary download responses safely.

Next web boundary must enforce auth, CSRF/origin policy, multipart streaming/bounds and avoid turning the whole file into JSON/base64; Dashboard uses its existing authenticated multipart service path. Whether current Next deployment streaming limits support this exact transport is an implementation verification gate, not approval for a new proxy framework. Simulation stores bounded bytes in process memory, proposed per-actor staged cap 20 MB and process cap 64 MB; reject excess with 429 UPLOAD_QUOTA_EXCEEDED. No disk persistence or external storage infrastructure. Production limits/storage need review.

Provisional cleanup: unattached uploads expire after 24 hours with lazy cleanup on access/write; process restart clears all simulation data. Attached evidence retained for simulation process lifetime. Production legal retention, deletions, access logs, virus scanning and signed delivery alternatives remain pending, not fixed to 24 hours. Bank retention proposed 90 days after refund is a different unresolved policy.

Minimal-boundary classification for Phase 02:

| Required local observable behavior | Production backend obligation | Deferred Product Phase 2 |
| --- | --- | --- |
| Bounded in-memory evidence bytes/metadata, signatures, ownership, attachment state, authorized E2/E3 reads and restart reset | Durable object storage, malware/decompression controls, legal retention/deletion, access logs and secure delivery | None |
| Process-lifetime command dedupe, one-open atomic state, versions, deterministic attempts and trusted synthetic reconciliation outcomes | Durable idempotency/transactions, provider reconciliation/webhooks, alerts and restart recovery | Odoo credit notes, loyalty/affiliate adjustment and new UAE refund execution |
| Seeded staff permissions/warehouse assignments, strict evidence matrix and synthetic restricted COD fixtures | Authoritative assignments/revocation, protected bank step-up, encryption/retention/audit and real transfer/provider controls | New multi-country banking/tender rules |
| Synthetic lifecycle notifications and Product Phase 1 Odoo receipt effect records | Reliable notification delivery and deduplicated Odoo receipt integration | Product Phase 2 financial integration effects |
| Provisioned local guest browser session, proof exchange, grant-scoped customer return operations and negative scope checks | Real verified proof producer, grant/session binding, revocation and abuse controls | None |
| Exact legacy read unions and guarded legacy actions against fixture rows | Migration/backfill, historical allocation resolution and rollout durability | None |

The simulator does not implement real storage, durable jobs, banking, OTP, payment/Odoo/notification providers or a second authorization system. A locally observable effect record is evidence only of frontend workflow behavior, not production integration completion.

## 11. Error contract

Error envelope: success=false, safe localized message, data=null, code stable, errors map of field paths to text arrays, field_errors array of {path,code,order_line_id:ID|null}, current authorized conflict summary or null, attempt_id:ID|null. No frontend decision depends on message text. Paths use request indices (e.g. lines.1.quantity), stable line ID included so reordered forms can map correctly. Unknown write field returns its path. Root errors use path="$". Legacy parsers keep their behavior until adapted; Storefront ApiError and Dashboard feature error mapping consume these additions, transport does not redirect/toast.

```json
{
  "success": false,
  "message": "The return quantity changed. Review the current order.",
  "data": null,
  "code": "QUANTITY_CHANGED",
  "errors": {"lines.0.quantity": ["Review the available quantity."]},
  "field_errors": [{"path": "lines.0.quantity", "code": "INVALID_QUANTITY", "order_line_id": 101}],
  "current": {"order_version": 3, "return_version": null, "return_id": null, "status": null},
  "attempt_id": null
}
```

current schema: order_version:int, return_version:int|null, return_id:ID|null, status:ReturnStatus|null. Supply only after ownership is established; never return another buyer's open reference. No full bank/refund diagnostics in conflicts. 401 is expired/absent actor; 403 is authenticated forbidden, not logout. 404 conceals inaccessible ownership. 409 indicates business concurrency/state conflict; 422 well-formed invalid business input; 400 malformed JSON/query; 428 missing mandatory expected version/key.

| HTTP | Stable codes | Field examples / meaning |
| --- | --- | --- |
| 400 | INVALID_REQUEST | unknown field, duplicate line, invalid enum/query shape |
| 401 | UNAUTHENTICATED, VERIFICATION_REQUIRED, VERIFICATION_EXPIRED | session/proof required; don't echo proof |
| 403 | FORBIDDEN, WAREHOUSE_SCOPE_VIOLATION, BANK_DETAILS_ACCESS_DENIED | permission/assignment; no role bypass |
| 404 | ORDER_NOT_FOUND, RETURN_NOT_FOUND, EVIDENCE_NOT_FOUND | missing or concealed foreign identity |
| 409 | OPEN_RETURN_EXISTS, QUANTITY_CHANGED, INVALID_TRANSITION, STALE_RESOURCE_VERSION | fresh authoritative read/reconfirm; no automatic replay |
| 409 | IDEMPOTENCY_CONFLICT, OPERATION_IN_PROGRESS | changed payload for key / command still processing |
| 409 | INVALID_QUOTE, STALE_QUOTE | token malformed/wrong actor, stage or normalized selection / bound version or policy changed; quote record not persisted |
| 409 | REFUND_RECONCILIATION_REQUIRED, LEGACY_WORKFLOW_UNSUPPORTED, EVIDENCE_ALREADY_ATTACHED | block duplicate money / unsupported missing facts / immutable evidence |
| 409 | ZERO_VALUE_SETTLEMENT_REQUIRES_REVIEW | nonexcluded refundable units calculate to zero under the source formula; pending Finance/PO closure policy |
| 410 | EVIDENCE_EXPIRED, BANK_DETAILS_EXPIRED | authorized resource retention/access expired |
| 413/415 | UPLOAD_TOO_LARGE / UNSUPPORTED_MEDIA_TYPE | file field |
| 422 | RETURN_WINDOW_EXPIRED, INVALID_QUANTITY, INVALID_RETURN_REASON | root/lines.i.quantity/reason_code |
| 422 | REQUIRED_EVIDENCE_MISSING, INVALID_ATTACHMENT | lines.i.evidence_ids or receipt evidence |
| 422 | INVALID_IBAN, INVALID_TRANSFER_RECORD | bank_details.iban or transfer_record fields |
| 422 | REJECTION_REASON_REQUIRED, RETURN_INSTRUCTIONS_REQUIRED, EXCLUSION_REASON_REQUIRED | review/exclusion/instruction fields |
| 422 | FINANCIAL_CAP_EXCEEDED | Entire proposed refund rejected. S6 records one safe manager/finance alert per command identity. |
| 422 | HISTORICAL_FINANCIAL_DATA_UNAVAILABLE, ALL_RECEIVED_UNITS_MUST_BE_EXCLUDED | Missing or irreconcilable history, or invalid zero-closure selection. No settlement or lifecycle change. |
| 428 | PRECONDITION_REQUIRED | expected_order_version/expected_return_version or Idempotency-Key | or missing mandatory quote_token
| 429 | RATE_LIMITED, UPLOAD_QUOTA_EXCEEDED | Retry-After; explicit user retry only |
| 502 | REFUND_FAILED | authoritative definitive failed attempt; Received persists, staff-only code |
| 503 | SERVICE_UNAVAILABLE | safe transient failure, not proof payment failed |

REFUND_OUTCOME_UNKNOWN is a stable **attempt safe_code**, not a 502 assertion: S6/S7 return HTTP 202 success acknowledgement for accepted unresolved processing. S2 provides attempt.status=unknown and reconciliation_required=true. A network timeout likewise is not definitive failure. If HTTP service fails after provider dispatch, client must inspect S2/reconcile before any new execution. Customer always sees processing, never REFUND_FAILED or provider diagnostics.

## 12. Concurrency and idempotency

Versions detect stale intent; keys identify a particular intended command. They are not interchangeable. Order aggregate and return versions are checked atomically with validation and transition. Each domain mutation increments both; upload/note/grant do not change financial versions. Attempt creation marks processing and increments both once; definitive outcome increments both again. Thus S6 success example moves return 3→4(processing)→5(succeeded), order 4→5→6. Definitive failure also advances versions, but leaves return Received and settled totals unchanged. A repeated unresolved reconcile without change does not advance versions.

The initial attempt's unresolved disposition may be reported as processing or unknown within that same reserved execution version: neither permits another execution or changes quantities/amounts. The transition to a definitive succeeded/failed outcome must advance versions. Diagnostic-only uncertainty updates are not a new refundable state. Reconciliation never changes the frozen amount, method or exclusions selected for the attempt.

| Race | Required behavior |
| --- | --- |
| Two C5 submissions | Same key returns same creation; different keys atomically compete on order version/open constraint; only one succeeds |
| Changed quantity/deadline | Revalidate independent of stale UI; changed quantities/window return explicit errors |
| Cancel vs review / two reviews | Both expected versions; one wins; loser gets current state and no side effects |
| Duplicate receipt | Same key replay once; new key invalid transition/receipt already present |
| Refund vs exclusion change / stale quote | Current versions and exact exclusion command; re-run calculator/cap at lock acquisition |
| Lost response | Explicitly replay same key/same payload or read detail/collection; never infer failure or send a fresh key blindly |
| Definitive failure | Read safe failed attempt, fresh quote and explicit confirm; new attempt/new key allowed |
| Unknown/processing | Block new execution; read/reconcile same attempt, never accept client “failed” override |

Key scope: actor identity (guest grant/session identity), country, order ID, command family, target return/attempt where applicable, UUID key. Fingerprint canonical command JSON including expected versions; upload includes metadata + byte digest. Same key/different payload → 409. Same key/same payload → original HTTP/body (may be older state; follow with GET), including settled outcome. Check current authorization before replay and idempotency record before stale-version validation so a lost-response replay succeeds safely. Failure before any execution begins can return stored validation result; corrected request uses new key. Pending same-key command returns 202 with known CommandResult if allocated, otherwise 409 OPERATION_IN_PROGRESS with Retry-After. No duplicate effect issuance.

Simulation retains command records for process lifetime, zero across restart; all fixtures/versions reset together. Do not claim this is production restart safety. Production must persist financial command/attempt identity and dedupe at least for financial record lifetime, agree nonfinancial retention, use provider-supported idempotency and transactional locking. A provider call cannot be enclosed in an ordinary in-memory atomic transition: first reserve the attempt, release authority for I/O, finalize exactly once; other commands see processing. Simulation uses the same observable sequence with synthetic outcomes, no distributed lock/queue/workflow engine. Refund cap and one-open constraint remain backend-enforced even if clients skip quotes.

## 13. Legacy compatibility

Keep existing legacy GET/POST customer singular endpoint and Dashboard approve/reject as **legacy operations**; don't send line payloads to them. New writes only through plural customer paths and S4–S8. New commands on legacy records return 409 LEGACY_WORKFLOW_UNSUPPORTED with no financial side effect. New records reject legacy approve/reject and reason-only create cannot mutate an existing new return.

Only M or F with authorized-country scope may read legacy staff identity on S1/S2, including the original unnegotiated form. Assignment alone never grants it. The negotiated S1/S2 union is selected by `contract=partial_returns_v1`.
- `partial_returns_v1` → schemas above.
- `legacy_return_v0` customer C2/C3 reads use a separate union → `CustomerLegacySummary` / `CustomerLegacyReturn`, the safe minimal shape `{contract_kind,id,order_id,order_number,status:string,reason:string,comment:string|null,decision_note:string|null,created_at,updated_at,workflow_available:false}`.
- `legacy_return_v0` staff reads → exact `StaffLegacySummary` / `StaffLegacyReturn` below. In rc.1 summary and detail are intentionally the same because the current Dashboard parser requires the same facts in both; later additive optional fields may follow normal response compatibility.

`StaffLegacySummary` and `StaffLegacyReturn` fields are: `contract_kind:"legacy_return_v0", id:ID, order:{id:ID,order_number:text,status:text}, user:{id:ID,name:text,email:text}, status:text, reason:text, reason_label:text, comment:text|null, decision_note:text|null, decided_by_admin:{id:ID,name:text,email:text}|null, decided_at:timestamp|null, created_at:timestamp, updated_at:timestamp, workflow_available:false, legacy_capabilities:{can_approve:boolean,can_reject:boolean}`. `workflow_available:false` means the **partial_returns_v1 item/receipt/refund workflow** is unavailable; it does not by itself disable an authorized pending legacy approve/reject. Capabilities are state- and actor-derived and both false outside the legacy pending state. No line, quantity, warehouse or financial data is invented.

Historical unknown status remains visible as a safe localized fallback; no inferred Requested status. Missing financial/backfill data blocks new quote/refund capability for that record/order. Customer and staff legacy branches remain different because staff identity/decision fields must not leak into customer reads.

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "contract_kind": "legacy_return_v0",
    "id": 91,
    "order_id": 10517,
    "order_number": "RF-10517",
    "status": "pending",
    "reason": "changed_mind",
    "comment": null,
    "decision_note": null,
    "created_at": "2026-11-01T09:00:00Z",
    "updated_at": "2026-11-01T09:00:00Z",
    "workflow_available": false
  }
}
```

Staff legacy example under negotiated S2:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "contract_kind": "legacy_return_v0",
    "id": 91,
    "order": {"id": 10517, "order_number": "RF-10517", "status": "delivered"},
    "user": {"id": 7001, "name": "Synthetic buyer", "email": "buyer@example.invalid"},
    "status": "pending",
    "reason": "changed_mind",
    "reason_label": "Changed mind",
    "comment": null,
    "decision_note": null,
    "decided_by_admin": null,
    "decided_at": null,
    "created_at": "2026-11-01T09:00:00Z",
    "updated_at": "2026-11-01T09:00:00Z",
    "workflow_available": false,
    "legacy_capabilities": {"can_approve": true, "can_reject": true}
  }
}
```

Compatibility rollout must precede enabling new writes. With no `contract` query Dashboard continues its exact old schema/legacy rows; do not misreport legacy-only list totals as all returns once new writes launch. Deploy new discriminated read parsers and cache keys to both apps, then enable new writes, and communicate legacy-only old-client visibility. Legacy singular GET must not map “latest new return” into a reason-only object: for an order containing only new records, return 409 LEGACY_WORKFLOW_UNSUPPORTED; upgraded app uses collection. Existing safe reads of real legacy records remain.

Storefront strict parser becomes an explicit discriminated branch in the existing feature; Dashboard Zod schema gets the same union while preserving invalid-row diagnostics. Do not relax all fields to optional or synthesize user/order/reason for parser convenience. Migration/backfill and whether unresolved legacy requests prevent new creation remain backend approvals; provisional fail-closed eligibility blocks new workflow if any legacy active/ambiguous reservation exists. Old legacy approve/reject remain on legacy records only under current permissions, never a backdoor around new review controls.

All legacy writes use the same authenticated country/ownership boundaries as their existing endpoints. Legacy approve/reject require exact verified `returns.manage`, pending legacy state and server-derived capabilities; no role-name or Super Admin bypass. Reason-only legacy creation atomically checks the same order-wide one-open invariant against both legacy active/ambiguous records and new open returns. Legacy commands cannot target new rows, alter partial-return quantities, receive goods or settle money. The server rechecks these rules even when an old client omits new headers/query parameters.

## 14. Integration effects

Events below are conceptual side-effect expectations, not new frontend event endpoints, an event bus platform or event-sourced state. Production backend delivers/retries its integrations; simulation records minimal synthetic events in existing process state. No real gateway, banking, notification or Odoo call.

| Trigger | Effect / exact scope |
| --- | --- |
| Create | Audit once; customer submitted SMS/push/email; order-manager new-return notification |
| Review | Audit; customer approved/partially-approved/rejected notification; authorized expected-return projection |
| Cancel/expiry | Audit; customer cancelled notification; release unreceived units |
| Receipt | One Odoo return per confirmed receipt: order/return/warehouse IDs and received sellable/damaged quantities to correct destinations; exclude nonmatching. **Production Product Phase 1**. Customer received and manager refund-ready notices |
| Refund success | Customer refunded notification, audit, financial totals; **Product Phase 2** credit note lines/fees/tax, loyalty and affiliate adjustments |
| Failure/unknown | Safe manager alert, attempt history; no customer raw error, no false refunded event |
| S6 financial cap failure | Safe manager/finance alert with order and return IDs, proposed total, remaining historical paid balance and currency. Deduplicate by scoped command identity even though no attempt or transition exists. No payment dispatch or settlement. |
| Zero closure | Audit/rejection notification with customer-safe exclusion reasons; no refund or credit note |
| Parcel note | Staff audit/order-manager attention only; no stock or refund |

Effect identity = return ID + transition/attempt ID + effect kind, generated once; replay does not duplicate Odoo receipt or payment. Failed downstream receipt delivery does not create a second physical receipt; retry same effect identity. Production reconciliation/retry durability remains backend responsibility. Product Phase 2 points/commission remain pending while a return is open and adjust on successful settlement per their epic rules; no frontend commission calculator.

Example conceptual receipt effect (not HTTP request or production-facing mock flag):

```json
{
  "effect_id": "return-201-receipt-odoo",
  "type": "odoo_return_required",
  "order_id": 10517,
  "return_id": 201,
  "warehouse_id": 1,
  "lines": [{"order_line_id": 101, "sellable_quantity": 2, "damaged_quantity": 0}],
  "occurred_at": "2026-12-03T12:00:00Z"
}
```

## 15. Order, notification and deletion projections

O1 is additive, not a replacement order schema. Existing order list/detail contracts and query filters remain as implemented; add return_summary to each authorized row/detail. Detail also adds return_lines keyed by immutable order_line_id. Existing money.total remains original paid amount; do not subtract refunds from the original payment summary. Legacy returned fulfillment presentation is not a new return status.

ReturnAggregate: {order_version:int, label:none|processing|partial|full, open_return_id:ID|null, refunded_total:Money, currency:Currency, can_request_return:boolean, window_closes_at:timestamp|null}. Label priority processing when open; otherwise full when every unit refunded, partial when some refunded, else none. Received-but-excluded units alone do not imply refunded full. ReturnLineAggregate = {order_line_id:ID, delivered_quantity:int, received_quantity:int, refunded_quantity:int, refunded_amount:Money}; physically received count includes excluded units, so UI must distinguish “returned” versus refunded. CustomerReturn `lines[].order_line_id` joins these aggregates to the historical order `items[].id` and the return's historical display facts; no current-catalogue lookup or new history endpoint is needed.

O1 inherited auth: customer own orders; Dashboard existing authorized order reads. Query unchanged, body none, HTTP 200, no version/key or state change. Errors 400 invalid filters, 401,403,404,429,503 as existing readers; no new mutation. Read/list refetch after any return command (R1/R2). Stories US-158 AC-01/02/05, BR-13, US-049. Complete response examples for all four paths follow in section 15.1; they preserve their respective frontend shapes.

O1 path/query specifics: customer list accepts page, optional status[] customer-group filters and country_code; customer detail has encoded orderNumber and no new query. Dashboard list preserves page, status, payment_status, date_from/date_to, warehouse_id and is_gift filters serialized by its existing orders service; Dashboard detail uses positive numeric id and no new query. No new returns filter is silently added to Orders. Existing country headers and ownership rules remain authoritative, including historical-country selection. The four examples extend existing required DTO fields with the two specified projections, not a new unified order model.

Notifications: proposed return destination object {type:"order_return",order_number,return_id,country_code}; localized client route resolution selects account order with return anchor or verified guest lookup, never an arbitrary server-supplied URL. No untrusted cross-origin destination, no raw guest token in deep link. Login/guest verification still required. Payload schema for future populated notification entries: {id:ID,type:"return_status_changed",return_status:ReturnStatus,occurred_at:timestamp,destination:ReturnDestination}. This is a proposed additive integration payload, **not a claim of a populated current /notifications API** (current parser verifies empty envelopes only). Production notification-envelope integration is still pending; don't redesign unrelated notifications in this contract.

```json
{
  "id": 10001,
  "type": "return_status_changed",
  "return_status": "received",
  "occurred_at": "2026-12-03T12:00:00Z",
  "destination": {"type": "order_return", "order_number": "RF-10517", "return_id": 201, "country_code": "SA"}
}
```

Account deletion: backend global eligibility must consider any open return, processing/unknown refund or other existing open-order obligation across **all** countries, not the currently selected store. Proposed contribution {blocked:true,reason_codes:["OPEN_RETURN"]}; also REFUND_RECONCILIATION_REQUIRED. Do not expose a cross-country order list just to explain a blocker. No deletion endpoint or permission change is introduced. Keep current account-deletion protection until the global deletion/cross-country contract is approved (US-032 / Appendix A). This integration responsibility is explicit, not a claim that frontend deletion is completed.

### 15.1. Complete O1 response examples

These are synthetic R1-after-refund snapshots; they do not override existing order fields or reinterpret the legacy customer_status grouping as fulfillment. Original order VAT 91.30 remains historical; P-16 concerns refund VAT. Empty synthetic contact strings avoid real personal information.

#### GET /orders

```json
{
  "success": true,
  "message": "OK",
  "data": [
    {
      "country_code": "SA",
      "order_number": "RF-10517",
      "display_number": "#RF-10517",
      "placed_at": "2026-11-29T09:00:00Z",
      "customer_status": "completed",
      "status_label": "Delivered",
      "total": "700.00",
      "currency": "SAR",
      "items_count": 7,
      "first_item": {
        "name": "Synthetic bracelet",
        "image_url": null
      },
      "return_summary": {
        "order_version": 6,
        "label": "partial",
        "open_return_id": null,
        "refunded_total": "162.00",
        "currency": "SAR",
        "can_request_return": true,
        "window_closes_at": "2026-12-08T21:00:00Z"
      }
    }
  ],
  "meta": {
    "current_page": 1,
    "last_page": 1,
    "per_page": 20,
    "total": 1
  }
}
```

#### GET /orders/{orderNumber}

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "id": 10517,
    "country_code": "SA",
    "order_number": "RF-10517",
    "display_number": "#RF-10517",
    "status": "delivered",
    "customer_status": "completed",
    "requires_verification": false,
    "placed_at": "2026-11-29T09:00:00Z",
    "items": [
      {
        "id": 101,
        "product_id": 1101,
        "product_name": "Synthetic bracelet",
        "variant_sku": "TEST-X",
        "variant_attributes": {},
        "quantity": 5,
        "unit_price": "90.00",
        "discount_amount": "45.00",
        "line_total": "405.00"
      },
      {
        "id": 102,
        "product_id": 1102,
        "product_name": "Synthetic engraved necklace",
        "variant_sku": "TEST-Y",
        "variant_attributes": {},
        "quantity": 2,
        "unit_price": "130.00",
        "discount_amount": "30.00",
        "line_total": "270.00"
      }
    ],
    "gift": null,
    "shipping_address": {
      "recipient_name": "Synthetic buyer",
      "recipient_phone": "",
      "city": null,
      "district": "Synthetic district",
      "street_details": "Synthetic address"
    },
    "shipping_method": null,
    "money": {
      "subtotal": "710.00",
      "discount_total": "75.00",
      "shipping_fee": "25.00",
      "personalization_total": "40.00",
      "gift_wrap_fee": "0.00",
      "taxable_amount": "608.70",
      "vat": {
        "rate": "0.15",
        "amount": "91.30"
      },
      "total": "700.00",
      "currency": "SAR"
    },
    "payment": {
      "method": "mada",
      "status": "paid",
      "paid_at": "2026-11-29T09:00:00Z"
    },
    "verification_expires_at": null,
    "timeline": [
      {
        "step": "delivered",
        "reached": true,
        "reached_at": "2026-12-01T12:00:00Z"
      }
    ],
    "can_cancel": false,
    "can_reorder": true,
    "can_request_return": true,
    "return_summary": {
      "order_version": 6,
      "label": "partial",
      "open_return_id": null,
      "refunded_total": "162.00",
      "currency": "SAR",
      "can_request_return": true,
      "window_closes_at": "2026-12-08T21:00:00Z"
    },
    "return_lines": [
      {
        "order_line_id": 101,
        "delivered_quantity": 5,
        "received_quantity": 2,
        "refunded_quantity": 2,
        "refunded_amount": "162.00"
      },
      {
        "order_line_id": 102,
        "delivered_quantity": 2,
        "received_quantity": 0,
        "refunded_quantity": 0,
        "refunded_amount": "0.00"
      }
    ]
  }
}
```

#### GET /dashboard/orders

```json
{
  "success": true,
  "message": "OK",
  "data": [
    {
      "id": 10517,
      "order_number": "RF-10517",
      "display_number": "#RF-10517",
      "status": "delivered",
      "customer": {
        "type": "registered",
        "name": "Synthetic buyer",
        "email": "buyer@example.invalid",
        "phone": ""
      },
      "warehouse": {
        "id": 1,
        "name": "Synthetic warehouse"
      },
      "placed_at": "2026-11-29T09:00:00Z",
      "items_count": 7,
      "total": "700.00",
      "currency": "SAR",
      "payment_status": "paid",
      "is_gift": false,
      "return_summary": {
        "order_version": 6,
        "label": "partial",
        "open_return_id": null,
        "refunded_total": "162.00",
        "currency": "SAR",
        "can_request_return": true,
        "window_closes_at": "2026-12-08T21:00:00Z"
      }
    }
  ],
  "meta": {
    "current_page": 1,
    "last_page": 1,
    "per_page": 20,
    "total": 1
  }
}
```

#### GET /dashboard/orders/{id}

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "id": 10517,
    "order_number": "RF-10517",
    "display_number": "#RF-10517",
    "status": "delivered",
    "customer": {
      "type": "registered",
      "name": "Synthetic buyer",
      "email": "buyer@example.invalid",
      "phone": ""
    },
    "warehouse": {
      "id": 1,
      "name": "Synthetic warehouse"
    },
    "placed_at": "2026-11-29T09:00:00Z",
    "shipping_address": {
      "recipient_name": "Synthetic buyer",
      "recipient_phone": "",
      "city": null,
      "district": "Synthetic district",
      "street_details": "Synthetic address"
    },
    "items": [
      {
        "id": 101,
        "product_name": "Synthetic bracelet",
        "variant_sku": "TEST-X",
        "variant_attributes": {},
        "quantity": 5,
        "unit_price": "90.00",
        "discount_amount": "45.00",
        "line_total": "405.00",
        "personalization": null
      },
      {
        "id": 102,
        "product_name": "Synthetic engraved necklace",
        "variant_sku": "TEST-Y",
        "variant_attributes": {},
        "quantity": 2,
        "unit_price": "130.00",
        "discount_amount": "30.00",
        "line_total": "270.00",
        "personalization": {
          "text": "TEST",
          "language": "en",
          "fee": "20.00"
        }
      }
    ],
    "money": {
      "subtotal": "710.00",
      "discount_total": "75.00",
      "shipping_fee": "25.00",
      "personalization_total": "40.00",
      "gift_wrap_fee": "0.00",
      "taxable_amount": "608.70",
      "vat": {
        "rate": "0.15",
        "amount": "91.30"
      },
      "total": "700.00",
      "currency": "SAR"
    },
    "coupon": null,
    "payment": {
      "method": "mada",
      "status": "paid",
      "reference": null,
      "paid_at": "2026-11-29T09:00:00Z"
    },
    "status_history": [],
    "allowed_transitions": [],
    "cancelled_at": null,
    "created_at": "2026-11-29T09:00:00Z",
    "updated_at": "2026-12-04T09:00:00Z",
    "return_summary": {
      "order_version": 6,
      "label": "partial",
      "open_return_id": null,
      "refunded_total": "162.00",
      "currency": "SAR",
      "can_request_return": true,
      "window_closes_at": "2026-12-08T21:00:00Z"
    },
    "return_lines": [
      {
        "order_line_id": 101,
        "delivered_quantity": 5,
        "received_quantity": 2,
        "refunded_quantity": 2,
        "refunded_amount": "162.00"
      },
      {
        "order_line_id": 102,
        "delivered_quantity": 2,
        "received_quantity": 0,
        "refunded_quantity": 0,
        "refunded_amount": "0.00"
      }
    ]
  }
}
```

## 16. Reference scenarios and review checks

| Scenario | Authoritative expectation | Status |
| --- | --- | --- |
| RF-10517 placement | X n=5 L=405; Y n=2 L=270 incl engraving; shipping25; paid700 | Source confirmed |
| R1 | Request/approve/receive X2 non-fault → refund162, VAT21.13; X available3; label partial | Source confirmed |
| R2 | Request X3/Y2; approve X3/Y1, reject Y1 with reason; receive X3 sellable/Y1 damaged → 243+135=378; cumulative540 | Source confirmed |
| R2 VAT | Per-line31.70+17.61=49.31; source aggregate49.30 | **Provisional simulation49.31; P-16 unresolved** |
| R3 | Y1 engraving-fault with evidence →135; cumulative675; all units refunded; shipping25 retained due earlier non-fault | Source confirmed |
| R1/R2 reservations | R2 Requested X3/Y2; after partial review reserve X3/Y1; Y1 quantity available but no new request until R2 closes | BR-02/04 |
| Short receipt | Approved X3, receive X2 → missing1, refundable<=2; missing1 stays held provisionally after closure | P-04/U05 |
| All nonmatching | Receive units classified nonmatching with evidence; default exclude; explicit zero closure Rejected; availability does not increase | BR-08,159 AS-02 |
| Failure | Attempt failed, Received remains, amounts unchanged; safe manager alert; customer processing; explicit fresh attempt | 159 AC-06 |
| Unknown | Attempt unknown; no second execution; reconcile trusted outcome; settle once | P-09/U08 |
| Fixed coupon | 10 over equal100/100/100 lines →3.34/3.33/3.33, immutable first-line residual | 160 AC-04 |
| Fractional refund | L100,n3: first1→33.33; final2→66.67 | 160 AC-03 |
| Low-value sequential units | L0.02,n4: two one-unit refunds settle 0.01 each. A third quote is 0.00 and execution is blocked while Received. The fourth is a hypothetical zero remainder. | Local default, production P-17/D-19 pending |
| Order cap rejection | Calculated 150.00 SAR, remaining 100.00 SAR. S6 rejects with 422 and records one alert on replay. No attempt, payment, quantity settlement or lifecycle change. | US-159 AC-07 / FINAL-01 |
| All-fault whole order | Necklace150+shipping25→175; gift fee included if eligible, COD fee always excluded | 159 AC-03/04 |
| Phase 2 tender split | Source100 product refund with original10% points portion→90 card+200 points | Deferred159 AC-08; not a discount |
| Phase 2 affiliate | Source pending commission becomes31.30 | Deferred159 AC-09, affiliate epic authority |
| Phase 2 UAE | Original AED currency, historical5% VAT, no SAR conversion | Deferred160 AC-07; preserve isolation now |
| Window | Delivery Dec1, submit Dec8 23:00 Riyadh allowed; Dec9 rejected; later processing allowed | 044 AC-01/AS-01 |
| Country/session switch | Late response discarded; cross-country ID rejected; historical currency retained | Existing architecture |
| Legacy missing paid data | Read safe historical record; quote/refund capability disabled with explicit reason, never invented lines | 160 AS-01/U14 |

S6/S7 examples are independent branches, not two executions of the same successful return. C6 cancellation example is another branch from Requested. S10 is a separate synthetic COD return (202), not mada return201. Examples with versions1/2 are early snapshots even though later examples show successful settlement. Each command uses the immediately preceding branch's versions.

## 17. Requirements traceability

### Business rules and confirmed decisions

| Source | Contract responsibility |
| --- | --- |
| D-01 | Product Phase 1 returns/receipt; deferred Phase 2 effects in sections1/14 |
| D-02 | Fee eligibility and COD exclusion section8 |
| D-03 | Atomic one-open and sequential returns sections4/5/12 |
| D-04 | Per-line review S3/S4 |
| BR-01 | C1/C4/C5 selections; UI select-all is composition, not endpoint |
| BR-02 | Disjoint quantities section5; P-04/U05 retained shortage pending |
| BR-03 | C1 deadline/C5 clock validation; processing unaffected after submission |
| BR-04 | Aggregate atomic one-open invariant |
| BR-05 | Selection reason enums, E1–E4, required evidence/notes |
| BR-06 | Policy allowed_reason_codes; P-03/U10 proposal retained |
| BR-07 | S4 approval/rejection/fault/instructions; immutable customer reason |
| BR-08 | S5 conditions/S6 exclusions/S8 closure |
| BR-09 | Historical L, proportional/final remainder, section8 |
| BR-10 | All-units/all-fault fees; collection outside money contract; P-06 |
| BR-11 | Method, S6 original tender/COD, Phase 2 points |
| BR-12 | Received-only F permission/once/cap/attempt reconciliation |
| BR-13 | Separate fulfillment/return status and O1 derived labels |
| BR-14 | C6 Requested cancellation/server proposed expiry |
| BR-15 | Phase 2 loyalty/affiliate pending and adjustment effects |
| BR-16 | Phase 1 receipt Odoo; Phase 2 credit notes; synthetic only locally |
| BR-17 | Seven transition notification effects and safe destinations |

### All 43 acceptance criteria

| Requirement | Operation / UI / backend evidence to verify later |
| --- | --- |
| US-044 AC-01 | C1 deadline visibility; C5 server window validation |
| US-044 AC-02 | C4 X2 quote162; UI displays estimate |
| US-044 AC-03 | C1 quantities after R1; UI bounds3; C5 revalidation |
| US-044 AC-04 | UI selects every available line at full quantity; C5 one request |
| US-044 AC-05 | C1 allowed_reason_codes personalized restriction, pending policy |
| US-044 AC-06 | UI step validation + C5 evidence; E1 validated upload |
| US-044 AC-07 | C1 blocker/open ID; C5 atomic one-open |
| US-044 AC-08 | C5 country prefix/checksum validation; COD field errors |
| US-044 AC-09 | C5 server reference/status + O1 processing label + C3 receipt |
| US-158 AC-01 | C3 refund method162 + O1 line counts/partial label |
| US-158 AC-02 | C3 approved/rejected counts/reason/instructions |
| US-158 AC-03 | C6 release/label; C1 new eligibility within window |
| US-158 AC-04 | capability false after review; server refuses cancel |
| US-158 AC-05 | O1 full label when all units refunded |
| US-158 AC-06 | Section14 notifications + section15 destination/verified navigation |
| US-051 AC-01 | S4 X3/Y1 partial approval, reason for Y1 rejection |
| US-051 AC-02 | S4 zero approvals closes/release; no receipt |
| US-051 AC-03 | S4 rejection_reason required per rejected line |
| US-051 AC-04 | S4 nonblank instructions for positive approvals |
| US-051 AC-05 | Reason suggestion false for no_longer_needed; UI template; P-06 mixed case |
| US-051 AC-06 | S3 review quote Y1=135; no frontend calculator |
| US-051 AC-07 | S4 version/state rejects cancellation winner |
| US-075 AC-01 | S5 receipt X3/Y1→Received; manager event |
| US-075 AC-02 | S5 missing1, S3 final uses only received; P-04 closure rule |
| US-075 AC-03 | Damaged receipt to Odoo damaged-returns, Phase 1 |
| US-075 AC-04 | Nonmatching not sent to Odoo, default excluded in final quote |
| US-075 AC-05 | S5 line total<=approved; field error |
| US-159 AC-01 | S6 original-method162 only after receipt |
| US-159 AC-02 | S3 final/S6 X243+Y135=378, no shipping; VAT discrepancy remains |
| US-159 AC-03 | Section8 full-fault150+25=175 |
| US-159 AC-04 | COD fee excluded from Quote/SuccessfulRefund |
| US-159 AC-05 | Exclusion reason and count in S6/C3; never refunded |
| US-159 AC-06 | S6 failed attempt/Received; explicit retry after safe failure |
| US-159 AC-07 | Execution cap guard/manager alert; no settlement |
| US-159 AC-08 | **Deferred Product Phase 2** loyalty tender split, section14 |
| US-159 AC-09 | **Deferred Product Phase 2** affiliate adjustment, section14 |
| US-160 AC-01 | Section8 X2=162/VAT21.13 |
| US-160 AC-02 | Last X3=405−162=243 |
| US-160 AC-03 | Final remainder100−33.33=66.67 |
| US-160 AC-04 | Placement discount allocation3.34/3.33/3.33, backend-owned |
| US-160 AC-05 | Fee eligibility based on historical confirmed fault/all units |
| US-160 AC-06 | Y remainder135; earlier non-fault suppresses fees |
| US-160 AC-07 | **Deferred Product Phase 2** AED5%, historical country/currency preserved |

### All 15 alternative scenarios

| Requirement | Handling |
| --- | --- |
| US-044 AS-01 | C5 RETURN_WINDOW_EXPIRED even when form/quote previously valid |
| US-044 AS-02 | Quantity/version conflict, refresh context, retain draft for correction |
| US-044 AS-03 | E1 explicit upload retry; only uploaded/owned IDs satisfy C5 |
| US-044 AS-04 | Full-refund label/can_create false; all units no longer available |
| US-158 AS-01 | Review wins over cancellation; INVALID_TRANSITION and canonical state |
| US-158 AS-02 | Customer processing, safe staff-only failure/unknown attempt |
| US-158 AS-03 | Same customer projection through verified guest grant; production verification pending |
| US-051 AS-01 | Version conflict blocks second reviewer; no duplicate decision |
| US-051 AS-02 | Staff fault independent from immutable customer reason |
| US-075 AS-01 | S9 unapproved parcel note, no quantity inflation/refund |
| US-075 AS-02 | S9 late parcel on cancelled return, no reopen/receipt |
| US-159 AS-01 | Read breakdown via R, execute disabled without F and server denies |
| US-159 AS-02 | S8 explicit all-excluded rejection; units retained, no payment |
| US-160 AS-01 | Backend approved backfill/finance flag; financial_data_status unavailable |
| US-160 AS-02 | C4/S3 reject excessive units; source of truth validates |

UI still owns accessible controls, focus/step validation, confirmation dialogs, localized copy, native layouts and responsive composition. API support is not proof of UI completion. Appendices A–C dependencies include account deletion US-032, order lifecycle US-043/049/050/060, reviews US-045, published returns policy US-096, loyalty/affiliate, notifications and US-136/084/140. Appendix D A1–A7 proposals remain in section18; O1 staff-created returns, O2 exchanges, O3 partial pre-shipment cancellation, O4 carrier waybill automation are excluded. Whole-order cancellation before shipment is unchanged.

## 18. Consolidated unresolved decisions and provisional defaults

Local defaults are accepted in Phase 01-D where recorded in the decision register. The remaining production questions below retain their original owners. P/UX IDs originate in Storefront and U IDs in Dashboard.

| IDs / source | Why / blocking scope | Smallest provisional simulation behavior | Alternative / final owner |
| --- | --- | --- | --- |
| UX-01; U16; US-044 three-step/Figma | UI flow confirmation; not HTTP shape | Consolidated page retains all validation and confirmation; no design replacement | Three steps; PO/design. Dashboard native composition requires its own confirmation |
| P-01; US-044/158 guest | Production proof and session binding pending | Local test launcher provisions protected session and synthetic proof as specified in section 9 | Backend/security |
| P-02; U10/U11; BR-14/A3 | SLA/calendar/auto expiry; simulation settings |2 business days display,14 days after approval; apply to approved/partially approved with no receipt | Different settings/calendar or no expiry; PO/operations |
| P-03; U10/U11; BR-06/A1 | Reason restriction policy | Personalized only fault reasons | Broader returns eligibility; PO/management |
| P-04; U05; BR-02/08 | Shortage allocation affects sequential returns; production policy pending | Retain approved missing units after closure, explicit no financial refund | Release physically missing units on closure only within eligibility window; PO/operations/backend |
| P-05; U06; BR-08 | Nonmatching override changes refundable counts | No override, mandatory exclusion of nonmatching | Privileged evidence-backed override; PO/finance |
| P-06/P-12; U03/U11; BR-07/10/A5 | Mixed-fault collection wording; UI/operations | Staff must enter one clear <=500-char instruction covering both; no automatic fee split/booking | Separate line instructions/collection plan; PO/operations |
| P-07; U04/U11; US-160 AS-01/A7 | Missing immutable pricing, prevents safe finance | Seed trustworthy history; deny quotes for unavailable history | Approved one-time backfill or manual finance resolution; backend/finance |
| P-08; U07/U11; BR-11/A4/A6 | Bank validation/reveal/holder display/transfer records; shape + COD simulation, production handling | Synthetic SA checksum-valid IBAN; masked IBAN + safe holder display; narrow F+capability reveal; COD execute false without protected workflow; reference/date required | Out-of-band secure finance system/no reveal endpoint; finance/security. Production encryption, step-up, transfer proof and retention90days proposal pending |
| P-09; U08; US-159 AC-06 | Unknown outcome vs retry; shape/simulation safety | Trusted deterministic attempt outcome; reconcile existing attempt, no client result override | Provider webhook/query/manual audited settlement; payments/backend |
| P-10; U12; US-044/075 | Multipart/ownership/limits shape; bounded transport simulation |5,000,000 bytes/file,4 per line including warehouse conditions; staged24h/process-lifetime attached | Binary units, per-condition limits, production storage/retention/scanning; backend/security/PO |
| P-11; U11; BR-03/A2 | Window timezone/day cutoff | Source7days, exclusive following midnight Riyadh; only submit deadline | Country-specific timezone/window; PO/legal |
| P-13; U09; BR-13/159 AS-02 | Fulfillment grouping and explicit all-excluded closure | Dedicated S8; Received→Rejected with closure_reason, preserve fulfilled order | Approved finer closure status; PO/backend |
| P-14; U15; US-160 | Conditional fees/quote freshness/concurrency shape | No speculative fee amount; conditional flag; stateless token binds selection/versions/amount, then server recalculates; command keys remain separate | Persisted quotes only if provider requires; backend/finance |
| P-15; BR-17;158 AC-06 | Notification destination/guest routing, populated envelope integration | Semantic order_return destination, verified navigation, synthetic event | Backend app-link contract; frontend/backend |
| P-16 (also Dashboard P-16); US-160/R2 |0.01 VAT contradiction; final finance acceptance blocked | Per-line half-up49.31 provisional, source49.30 retained | Aggregate reconciliation rule; finance/backend |
| U01; US-075 preconditions | Assignment source/revocation; shape/simulation authorization | Explicit seeded original-warehouse assignment, verify each operation | Central verified assignment claims; backend/security |
| U02;159 AS-01 | Read privilege and Super Admin uncertainty; shape | M/F country reads; W assigned-warehouse reads; no implicit bypass | Approved returns.view or explicit bypass; security/PO |
| U13;075 AS-01/02 | Exceptional notes contract/visibility | S9 narrow append-only staff note<=500, no stock effect | Existing general order-note API if supplied; backend/operations |
| U14; P-07; legacy | Mixed version shape/legacy active blockers | Explicit discriminator and negotiation; missing facts fail closed | Approved migration/backfill; backend/finance |
| U15; all stories | Shared rc.1 wire contract approval | Final-review this candidate before implementation | Further revision; both leads/backend |
| D-17; account deletion/US-032 | Cross-country global deletion agreement, production-only | Keep deletion protected; contribute open/unknown blockers | Global eligibility contract; backend/product/security |
| D-18; financial idempotency | Retention/durable provider integration; production-only | Process-lifetime keys/attempts in one authority | Durable transaction/provider keys with agreed retention; backend/payments |
| D-19; ER-01; BR-12/159 zero amount | Low-value rounding can exhaust money before all refundable units; zero-priced units are not all-excluded | Preserve formula/caps; no provider call or false exclusion; block with ZERO_VALUE_SETTLEMENT_REQUIRES_REVIEW and retain Received | Explicit zero-value unit settlement/closure without provider; finance/PO |
| D-20; Product Phase 2 | UAE bank/tender/credit-note/loyalty/affiliate final contracts | Disabled capabilities for unapproved new phase behavior; preserve country facts | Epic-specific approved contracts; backend/finance/PO |

Known defects in observed APIs (reason-only models, missing lines/receipt/refund, absent assignment claims) are **missing implementation**, not business decisions or backend-only completion. Approval of this rc.1 candidate would enable planning; it does not make either frontend complete.

## 19. Production backend responsibilities

Laravel must implement durable historical paid allocations; atomic order/return versions and one-open enforcement; settlement/cap idempotency; real ownership, guest proof, permissions, warehouse assignment and revocation. Server-side validation is mandatory even when UI disables controls. Production storage, encryption, banking access audit/retention and evidence content safety are not furnished by the simulation.

Payment integration must distinguish definitive failure from timeout/unknown, reconcile provider truth and never pay twice. COD operational reconciliation/transfer proof remains finance-owned. Odoo receipt creation with correct stock destinations is Product Phase 1; reliable delivery/deduplication is required in production even though local effects are synthetic. Credit notes/loyalty/affiliate/new multi-country refunds stay Product Phase 2.

Backend also owns clock/settings/expiry jobs if needed, localized messages, safe notification dispatch/destinations, global deletion eligibility and historical legacy migration/backfill. Client permissions and filters are UX only. Switching simulation to Laravel should change approved base/configuration, not feature UI architecture; adapters remain thin.

## 20. Simplicity review and readiness assessment

| Choice challenged | Why retained / simpler boundary |
| --- | --- |
| Separate plural customer returns | Sequential collections cannot safely fit singular legacy read; retain legacy adapter separately |
| Reuse Dashboard return list/detail | Negotiated representation avoids duplicate list modules; rollout sequence explicit |
| One staff quote with stage union | Review/final inputs differ but one calculator/resource family; no endpoint per checkbox |
| Expected Returns via filters | Existing collection plus verified assignment, not another ledger |
| Receipt/refund/review commands | Distinct permissions, side effects and legal transitions justify explicit commands |
| Reconciliation command | Unknown money outcome cannot safely be treated as retry or arbitrary status PATCH |
| Restricted bank read | Normal projections must remain masked; isolated purpose-limited proposal pending security approval |
| Shared evidence resource | Cross-app ownership over HTTP; no external storage service for simulation |
| Aggregate versions + command keys | Different concurrency and retry guarantees; no distributed locking infrastructure locally |
| No stored quotes or event framework | Version-bound recalculation and small synthetic effect records suffice |
| No new frontend architecture | Reuse each app's approved transport, forms, schemas and cache patterns |

**Final local implementation candidate.** Synchronization and engineering acceptance are pending. All six stories, 17 rules, 43 acceptance criteria and 15 alternatives remain mapped. The accepted local policies are recorded in the [decision register](architecture-decisions.md#accepted-development-only-simulation-policies).

Implementation gates:
1. Synchronize the candidate after final verification and obtain engineering acceptance of PR-API-0.1.0-rc.2 before Phase 02.
2. Verify that the provisioned guest browser seam works during the authorized implementation phase. If the fixture cannot be wired within the protected local boundary, scope the blocker to guest browser coverage.
3. Use the accepted development defaults. Production VAT and zero-value closure still need Finance/PO decisions.
4. Confirm UI resolutions before dependent UI changes. Confirm bounded upload compatibility with current server deployment before implementing that transport.
5. Approve enabling Product Phase 2 behavior separately. Preserve deletion protection and legacy unsafe-action gates.

Validation for this documentation phase: canonical hash/source completeness, source-based evidence, parsable JSON examples, reference-scenario arithmetic and link checks. No runtime application/API tests, calculator tests, payment tests or builds were run; examples are not executable proof. No OpenAPI spec, dependency, migration, route or mock implementation was created. Do not begin Phase 02 without approval.

### Manual QA Needed

None to complete this documentation design. Future implementation needs both-app lifecycle/ownership/warehouse tests, mobile/RTL/keyboard/step validation, uploads/HEIC, country/session races, lost-response/refund reconciliation, and guest/COD manual checks. All remain unexecuted.
