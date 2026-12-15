# Contract reconciliation at the I0 baseline

Audit date 15 December 2026. Storefront `dev@4370d09cabcf0f8f98e420838bb662ad0df4058a`; Dashboard `dev@1ba47443fd5f820c5f1bf233c546571e77271423`. The [Laravel guide](integration-guide-2026-12-14.pdf), *Partial Returns — Integration Guide*, branch `feature/partial-returns`, 14 December 2026, is the declared target. All five pages were readable, including tables, JSON, multipart fields and financial rules. Some mixed Arabic/JSON punctuation is reordered by text extraction. Ellipses, absent command acknowledgements and missing schemas require backend evidence. Deployment and owner approvals remain unverified.

The [historical operation inventory](../backend-handoff/endpoint-inventory.md) and [RC.2](../api-contract.md) describe local simulation. The following observations apply to the audit revisions; proposed adaptations are pending. Source paths are repository-relative. SF denotes Storefront; DB denotes Dashboard.

## Storefront source and adaptation

| Guide | Current source and behavior | Proposed integration and dependency |
|---|---|---|
| pp. 1–3 §§1–3.1, 3.7 | `src/app/[locale]/(storefront)/account/orders/[orderNumber]/page.tsx:176` passes `returnEntry={null}`; history selects `CustomerReturnHistory` using RC.2 `returnSummary`, otherwise the legacy reader. `src/features/order-returns/server/partial-returns.server.ts` reads return-context. | Drive entry from order capability. In eligibility map window_ends_at, review_days, can_request, blocked_reason, delivered, returned, in_open_return, returnable, unit_paid_amount, engraved, engraved_notice and allowed_reasons. Hide zero-returnable rows and display the server explanation. Historical order_item_id identifies purchased variants/engraving; product_id cannot substitute. Q2/Q10. |
| p. 2 §3.2 | `PartialReturnForm` in `src/features/order-returns/components/partial-return-form.tsx` debounces 250 ms, waits for reasons, checks generations and invalidates confirmation. `quoteCustomerReturn` in `server/partial-return-actions.ts` sends versions and reasons. | Estimate on valid selection/quantity change using order_item_id and quantity only. Preserve freshness checks; show line units/amount/vat/points, total, fees, fees_vat, vat, points, fees_note and refund_method.value/label. No documented quote token. Confirm repricing/deduplication Q3. |
| pp. 2–3 §3.3 | `submitCustomerReturn` currently sends version, quote token, evidence IDs and optional COD bank data. `components/return-evidence-input.tsx` stages files, previews blobs and removes uploads. `src/lib/api/http-client.ts:139` accepts FormData. | Build one multipart submission with indexed order_item_id, quantity, reason, optional notes, repeated photos[]. Keep file picker, size/count checks, local File state, HEIC fallback and URL cleanup on removal/unmount/session loss. Distinguish selected from submitted. Verify 201 return object. Clear pending state safely; reconcile lost responses from history before retry. No staged upload or COD banking in target path. Q2/Q3/Q6/Q13. |
| pp. 2–3 §§3.3–3.5 | Installed Next docs specify a default 1 MB Server Action limit. No override found in `next.config.ts`; even one permitted 5 MB file can exceed it. | Evaluate total multipart size, multi-line limits, ingress/PHP limits, memory and authorization before choosing the server boundary. Prefer existing authenticated server mediation. A config or boundary change requires explicit review. Q13. |
| p. 3 §§3.4–3.8 | `readReturnHistory` loads context, paged summaries and per-ID details. `components/partial-return-page.tsx` also needs context for submitted receipts. `return-history-view.tsx` derives milestones and retries keyed, versioned numeric-ID cancels. | If history carries complete objects, resolve an authorized record by order and ID/reference for cold receipts and focused links. Use status.value for logic and status.label for display; consume step_tracker, conditional instructions, open estimated_amount and nullable approved/rejected counts. Settled refund includes amount/currency/method/refunded_at. Omit absent per-line settlement facts. My Returns adds paginated all/open/closed in localized account navigation. Cancel by reference and can_cancel; preserve confirmation/locks and refresh after 409 or lost acknowledgement. Q2/Q3/Q8. |
| pp. 1, 3 §§1, 3.7 | `src/features/orders/api/{parse-orders-dto,orders-mapper,orders-query}.ts`, `utils/order-filters.ts`, `components/{order-items,order-status-badge,order-details-content,order-timeline,order-payment-summary}.tsx`: RC.2 aggregates and refunded counts; filters serialize status[]; existing returned/historical reterned presentation. | Parse order capability/deadline, return_label and items[].qty_returned. Map null/in_progress/partially_returned/fully_returned to no label/in progress/partial/full. Returned count is not proof of financial settlement. Add scalar status=returned for RAF-749 and preserve unrelated filters, order totals, translations and timelines. |
| p. 3 §3.7, p. 5 §5 | `src/app/api/orders/lookup/route.ts`, guest request/submitted pages, `return-guest-fixture.ts`, evidence routes and history actions support protected guest simulation. Active `src/features/notifications/api/notification-destination.ts` recognizes three return events; separate `return-notification-destination.ts` expects a synthetic country/order/ID destination. | Use authorized lookup projection only; gate guest entry, actions, staging, grants and cancel server-side. Preserve simulator tests. Obtain real A-09–A-15 events (submitted, approved, partial approval, rejected, received, refunded, cancelled), identifiers and country before enabling cold links. Q8. |

## Dashboard source and adaptation

Paths in this table under `return-requests/` belong to `src/modules/`.

| Guide | Current source and behavior | Proposed integration and dependency |
|---|---|---|
| p. 4 §4.1 | `src/routes/privateRoutes/index.tsx:86` mounts legacy ReturnRequestsPage and ReturnRequestDetailPage, which call legacy hooks/services. Separate `return-requests/api/partial-returns.service.ts` negotiates contract_kind and staff/warehouse/legacy unions. | Reuse existing URLs/workspace and verify normal navigation. Drop Laravel negotiation and unconfirmed sorting; map singular status, warehouse_id, order_number, search, dates and page/per_page. Parse units_requested, estimated_total, waiting_days, has_refund_error, translated status, order, earlier_returns, items, templates, instructions, decision_note, history, refund and can.*. Exact nested DTO and legacy shape Q2/Q10. |
| pp. 1, 4–5 §§1, 4.1–4.4 | `return-requests/utils/partial-return-access.ts` requires verified returnAccess and exact permissions; `src/modules/auth/service/profile.service.ts` accepts optional P1. `queries/partial-returns.keys.ts` isolates country, session, actor and authorization generation. | Distinguish returns.view, returns.manage, returns.receive, orders.refund. Gate navigation, route, read-only state and controls by verified scope/permission and server capabilities. Preserve revocation cleanup, guard localized labels across language changes. Confirm receive-only detail and assigned warehouses; no implicit Super Admin access. Q1/Q9/H-01. |
| p. 4 §4.2 | `return-requests/components/ReturnReviewForm.tsx` uses live RC.2 review quote and historical line identity. | Send every return item using items[].id as return_item_id, separate from order_item_id. Validate qty_approved and reason when less than requested, preserve original reason, staff fault decision, templates, instructions and fresh confirmation. Show decision quantities; a stored estimate cannot price edited lines. No review quote documented. Q3/Q12. |
| pp. 4–5 §4.3 | `src/modules/warehouses/components/WarehouseActions.tsx` links to warehouseExpectedReturns; `src/routes/routes.ts` defines the URL without matching private registration. ExpectedReturnsPage reuses negotiated list with view=expected and warehouse_id. `return-requests/utils/return-receipt-form.ts` and `hooks/useReceiptUploads.ts` stage evidence per condition. | Reuse warehouse workspace; new endpoint lists assigned warehouses with search/page/per_page. Confirm server-side selected-warehouse pagination. Multipart indexes return_item_id, qty_sellable, qty_damaged, qty_not_matching, optional notes and photos[]. Nonnegative sum ≤ approved; line photos required for damage/nonmatch. Preserve authoritative refresh and scoped invalidation. Confirm all-zero receipt and parcel notes. Q9/Q12/Q13. |
| p. 5 §4.4 | `return-requests/utils/return-refund-form.ts` defaults nonmatching exclusion; condition buckets can contain different reasons. `components/ReturnRefundWorkspace.tsx` binds final quote and frozen command. | Preview optional exclusions by return_item_id, qty_excluded and exclusion_reason. Preserve receipt conditions; aggregation can lose reasons. Verify limits and discretion. Display server total, vat, fees, fees_vat, points, items, refund_method and manual from complete response. Q2/Q7/Q11. |
| p. 5 §4.4 | `return-requests/hooks/usePartialReturns.ts`, service, RefundWorkspace and ProtectedBankReveal implement keyed execution, unknown-state reconciliation, all-excluded closure and protected COD simulation. | Material financial change: automatic Tabby/Tamara versus external Tap refund followed by manual_reference recording, optional manual_date. After a failed recording obtain authoritative state for the same reference. Retry only after verified definitive failure and approved recovery. A transport failure or has_refund_error alone cannot authorize another payment. Q3–Q7. |
| p. 5 §4.5 | `src/modules/orders/components/OrderReturnsSection.tsx` depends on returnSummary. `OrderMoneySummary.tsx:12` uses its presence to choose VAT rate units. | Render confirmed compact returns oldest first and return_label. Confirm currency, identity and VAT units independently; preserve paid amounts. Q2/Q11. |

## RC.2 operation crosswalk

Paths are relative to the configured /api/v1. O = /orders/{orderNumber}, D = /dashboard/return-requests/{id}, W = /dashboard/warehouse/expected-returns. Classifications describe the primary change. Missing documentation leaves backend support undetermined.

| RC.2 method and path | Target method/path or behavior | Classification | Guide |
|---|---|---|---|
| C1 GET O/return-context | GET O/returns/eligibility | ENDPOINT_CHANGED | §3.1 p.2 |
| C2 GET O/returns | Same; per-order history, full projection/pagination pending | RESPONSE_CHANGED | §3.4 p.3 |
| C3 GET O/returns/{returnId} | Standalone read unspecified | NOT_DOCUMENTED | §§3.4–5 p.3 |
| C4 POST O/returns/quote | POST O/returns/estimate | ENDPOINT_CHANGED | §3.2 p.2 |
| C5 POST O/returns | Same; multipart; 201 customer object | REQUEST_CHANGED | §3.3 pp.2–3 |
| C6 POST O/returns/{returnId}/cancel | POST O/returns/{reference}/cancel | ENDPOINT_CHANGED | §3.6 p.3 |
| E1 POST O/return-evidence | Inline multipart replaces staging in target flow | NOT_DOCUMENTED | §§3.3,4.3 |
| E2 GET O/return-evidence/{id} | No metadata operation shown | NOT_DOCUMENTED | §§3.5,4.1 |
| E3 GET O/return-evidence/{id}/content | Examples carry photo URLs; access mechanism pending | NOT_DOCUMENTED | §§3.5,4.1 |
| E4 DELETE O/return-evidence/{id} | No deletion contract shown | NOT_DOCUMENTED | §§3.3,4.3 |
| G1 POST O/return-access-grants | Guest lookup read-only; grant itself unspecified | BUSINESS_RULE_CHANGED | §3.7 p.3 |
| S1 GET /dashboard/return-requests | Same; new filters/projection | REQUEST_CHANGED | §4.1 p.4 |
| S1 expected view | GET W | ENDPOINT_CHANGED | §4.3 p.4 |
| S2 GET D | Same; new item/history/refund/capability shapes | RESPONSE_CHANGED | §4.1 p.4 |
| S3 POST D/quote (review) | No edited review estimate shown | NOT_DOCUMENTED | §4.2 p.4 |
| S3 POST D/quote (final) | POST D/refund-preview | ENDPOINT_CHANGED | §4.4 p.5 |
| S4 POST D/review | Same; every return item with review decision | REQUEST_CHANGED | §4.2 p.4 |
| S5 POST D/receipt | POST W/{id}/receive multipart | ENDPOINT_CHANGED | §4.3 pp.4–5 |
| S6 POST D/refund | Same; automatic BNPL or manual Tap recording | BUSINESS_RULE_CHANGED | §4.4 p.5 |
| S6 fresh-key retry | POST D/refund/retry | ENDPOINT_CHANGED | §4.4 p.5 |
| S7 POST D/refund-attempts/{attemptId}/reconcile | Trusted resolution unspecified | NOT_DOCUMENTED | §4.4 p.5 |
| S8 POST D/close-without-refund | No all-excluded closure specified | NOT_DOCUMENTED | §4.4 p.5 |
| S9 POST /dashboard/orders/{id}/return-parcel-notes | Exceptional parcel operation unspecified | NOT_DOCUMENTED | §4.3 pp.4–5 |
| S10 GET D/bank-details | No protected COD branch specified | NOT_DOCUMENTED | §4.4 p.5 |
| P1 GET /dashboard/auth/profile extension | Claims/assignments not supplied | NOT_DOCUMENTED | §§4.1–4.4 |
| O1 GET /orders | status=returned, return_label | REQUEST_CHANGED | §§1,3.7 |
| O1 GET O | Capability, deadline, label, item returned count | RESPONSE_CHANGED | §3.7 p.3 |
| O1 GET /dashboard/orders | No list extension specified | NOT_DOCUMENTED | §4.5 p.5 |
| O1 GET /dashboard/orders/{id} | Compact returns and label | RESPONSE_CHANGED | §4.5 p.5 |
| L1 GET/POST O/return-request | Both removed | EXPLICITLY_REMOVED | §1 p.1 |
| L1 POST D/approve and POST D/reject | Both removed | EXPLICITLY_REMOVED | §1 p.1 |
| U1 POST /orders/lookup | Read-only guest returns; exact projection pending | RESPONSE_CHANGED | §3.7 p.3 |
| U1 GET /dashboard/orders/statuses, PATCH /dashboard/orders/{id}/status, POST O/cancel | Preserve unrelated existing consumers | NOT_DOCUMENTED | §§3.6–3.7,4.5 |
| U1 guest verification dependency | No new verification URL specified | REQUIRES_BACKEND_CONFIRMATION | §3.7 p.3 |
| New global list | GET /returns with filter=all/open/closed, per_page and meta | NEW_REQUIREMENT | §3.4 p.3 |
| New event coverage | A-09 through A-15; detail destination; no payload supplied | NEW_REQUIREMENT | §5 p.5 |

**Transport and validation.** SF `src/lib/api/backend-request.ts:34` sets Accept-Language, X-Locale and X-Country and removes X-Country-Code. DB `src/config/axios.helpers.ts` sets locale/bearer; `src/utils/create-http-client.ts` supplies scoped X-Country. Both example bases already include /api/v1. Reuse shared clients with relative paths and existing market isolation. No global transport rewrite. Verify environment-specific defaults and envelope success/message/data/meta. Parse monetary decimals separately from counts, points and nullable quantities. §3.8 describes customer 422 field errors, 409 conflict/reload and 404 missing/inaccessible. Never assume identical staff errors or expose internal/provider errors.

## Business rules and outstanding decisions

See the [historical owner register](../backend-handoff/decision-register.md). Disposition indicates guide coverage. A statement in the guide cannot grant Finance, Product or Security approval.

| ID | Disposition | Previous rule, guide evidence and required treatment |
|---|---|---|
| P-01 | Changed | Protected guest simulation → guest read-only (§3.7); keep mutation grants local. |
| P-02 | Partially addressed | Two business days and 14 days after approval → review_days and 14-day auto-cancel (§§1,3.1,6); shipping versus receipt trigger and partial approvals need Operations. |
| P-03 | Resolved for API behavior | Engraved items retain three fault reasons (§§1,6); use allowed_reasons; published policy still needs owner approval. |
| P-04 | Still unresolved | Historical rejected units release; approved missing and received/excluded units retained locally. §4.3 allows short receipt but gives no entitlement rule. Verify sequential eligibility with Operations. |
| P-05 | Partially addressed | Mandatory nonmatching exclusion locally → optional aggregate exclusions (§4.4); Finance decides override, evidence and reasons. |
| P-06 | Partially addressed | Staff instructions/templates (§4.2); mixed-fault collection responsibility unspecified. |
| P-07 | Requires backend evidence | Historical paid snapshot required locally; §3.1 gives unit paid. Confirm backfill, discounts/engraving allocation and missing-data behavior. |
| P-08 | Still unresolved | Synthetic protected COD reveal/recording → §4.4 describes card/BNPL. Disable COD banking until approved. |
| P-09 | Partially addressed | Trusted recovery and distinct failures locally; §4.4 adds retry. Durable outcome/idempotency evidence outstanding. |
| P-10 | Partially addressed | Staged files → inline customer/warehouse multipart (§§3.3,4.3); storage, scan, privacy, expiry and whole-request limits open. |
| P-11 | Changed | Seven-day historical window → configurable, currently fourteen (§6); use server deadline, confirm timezone and published policy. |
| P-12 | Still unresolved | Customer instructions exist; external collection arrangements remain operational decisions. |
| P-13 | Changed | Delivered during returns, returned after every unit refunded (§§1,6); preserve unrelated completed groups. COD and all-excluded terminal state unclear. |
| P-14 | Partially addressed | RC.2 token/version binding → estimate with conditional fee note (§3.2); confirm atomic freshness and caps. |
| P-15 | Partially addressed | Semantic local destination → seven events target detail (§5); actual inbox and country/guest authorization pending. |
| P-16 | Still unresolved | Historical R2 per-line VAT 49.31 SAR versus source 49.30; §4.4 lacks approved rounding and cumulative residual vectors. |
| P-17 | Still unresolved | Low-value eligible units may exhaust cash before closure; §4.4 does not resolve zero or points-only disposition. |
| UX-01 | Still unresolved | Consolidated accessible form versus written stepped flow; §2 supplies sequence only. Preserve existing UX pending Product. |
| H-01 | Requires backend evidence | Historical staff/all lines versus restricted warehouse/submitted lines. §4.1 staff detail does not settle warehouse-only disclosure. |
| H-02 | Still unresolved | Historical positive IBAN example fails checksum. No guide correction; retain valid synthetic fixture and checksum validation. |

Additional reconciliations: one open return remains explicit (§1); database race enforcement is unverified. Customer fault reasons require a photo; historical required note for other conflicts with optional notes (§3.3). Warehouse condition-specific notes/photos become line-level photos and optional notes (§4.3). Full-order/all-fault shipping and gift wrap remain conditional; confirm once-only timing across sequential returns and treatment of COD fees. Loyalty restoration (§6) adds a real cash/points allocation obligation beyond the historical phase. Customer-visible failed/unknown refund state is unspecified despite explicit staff error flags. Legacy endpoint removal does not resolve historical records or active legacy blockers.

## Risk, reuse and acceptance evidence

| Area | Reuse decision | Evidence needed before production |
|---|---|---|
| Shared clients, localization, navigation primitives | KEEP AS IS; retain server boundaries, exact permission checks and auth generations | Scoped requests, locale changes, wrong owner/country and revoked assignment |
| Feature services, DTOs, schemas, forms, summaries | ADAPT boundary mapping; retain validation, confirmation invalidation, pending locks and accessible controls | Full wire fixtures, command results and normal entry-point tests |
| Account tracking, order displays, warehouse navigation | EXTEND existing screens; preserve historical order totals and VAT units | Cold links, returned filter, compact rows and warehouse-safe pagination |
| Calculator, simulator, protected guests and regression suites | RETAIN FOR LOCAL TESTING, including `scripts/partial-returns/calculator.mjs` | Compare approved residual, cap and fee vectors to actual backend; never use browser calculations as settlement authority |
| COD reveal, parcel notes, all-excluded closure, uncertain replay | DISABLE PENDING CONFIRMATION for Laravel | Owner disposition, authorized recovery, private evidence/banking and retention controls |
| Four removed legacy calls | Disconnect from target path; REMOVE AFTER VERIFIED MIGRATION where no supported caller remains | Real historical reads, old open records and regression evidence |
| Financial execution | ADAPT only after sign-off. Keep preview separate from payment; original money and points distinct | Durable deduplication, reference uniqueness, provider success/write failure, concurrent actors, restart recovery, exactly-once points restoration and cumulative cap proof |

Outstanding evidence is tracked in [Q1–Q13](backend-clarifications.md). Local fixtures, staging HTTP, browser tests, provider sandbox reconciliation and owner approval must be identified separately in [integration status](integration-status.md).
