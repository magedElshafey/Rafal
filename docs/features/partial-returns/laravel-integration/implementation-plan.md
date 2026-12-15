# Coordinated Laravel integration plan

Delivery is authorized by batch. Combine related increments within the authorized repository; I0–I8 remain traceability identifiers. See the [checkpoint](integration-status.md), [historical audit](contract-gap-analysis.md) and [clarification register](backend-clarifications.md).

## Engineering decisions

Preserve existing application architecture, visual experience, feature ownership, localization, validation and shared API clients. Keep paths relative to the versioned API base. Introduce no second global transport or global relaxation of runtime validation. Preserve country, session and authorization isolation, exact permissions without implicit Super Admin bypass, and account for backend-localized labels in cache keys or invalidation. Keep historical order_item_id separate from return_item_id and product ID.

Prefer the smallest maintainable change within existing conventions. Use practical TypeScript types and minimal runtime checks for values the UI consumes. Handle optional presentation fields gracefully; never invent identities, permissions or financial facts. Avoid exhaustive parsers, speculative abstractions and unrelated refactoring.

Laravel owns database transactions, financial calculations and VAT, historical caps, durable idempotency and concurrency, server-side authorization, payment provider execution, storage security, Odoo integration, loyalty balances and notification delivery. Independent proof of these internals is not a prerequisite for implementing documented workflows.

The frontend displays authoritative amounts and statuses, handles loading, empty, validation and error states, preserves stale-response and duplicate-click protection, and refreshes authoritative data after commands. Keep unsupported COD banking, guest mutations, removed legacy calls and undocumented financial commands outside the Laravel flow. Evaluate aggregate multipart limits before configuration changes.

## Delivery batches

| Batch | Work under one authorization |
|---|---|
| 1 · Documentation | I0 accepted |
| 2 · Storefront integration | Storefront I1 reads, I2 eligibility/estimate/submission/receipt and I5 order presentation, tracking, My Returns, cancellation, guest reads and supported destinations |
| 3 · Dashboard integration | Dashboard I1 reads/access, I3 review, I4 receipt, I5 Orders, I6 preview and I7 documented refund workflows |
| 4 · Focused verification and QA handoff | I8 cross-application verification, production builds and separately recorded QA defects |

Within each batch, use the relevant read models before their consumers. Isolate a missing field or unsupported branch and continue independent work. Q references below identify sources of clarification. Follow the guide and actual responses; ask the owner for one essential sample when needed.

Reuse focused tests for changed behavior, run TypeScript and lint changed files. Reserve production builds for the final checkpoint. Keep historical regression tests and the simulator as reference; avoid repeated large suites, audit repeats, simulator reconstruction and extensive new test infrastructure. Report only executed checks.

Paths below are relative to the owning repository. SF-R means `src/features/order-returns/`; DB-R means `src/modules/return-requests/`. Brace lists name individual files in the same directory.

## Increment details

### I0 · Persistent engineering baseline

- **Owner and scope:** Storefront owns this directory; Dashboard links its feature README. Five integration Markdown files, two feature README references. Preserve PDF, canonical requirements, RC.2 and historical handoff.
- **Prerequisite and parallelization:** Approved audit and I0 authorization. No backend answer required to document an open question. Single shared plan.
- **Verification and acceptance:** Check file scope, linked targets, hashes, question IDs, phase dependencies, sensitive content and Git whitespace in both roots. No browser/runtime checks apply. Accept documentation only.
- **Suggested commits:** `docs(partial-returns): establish Laravel integration baseline` (SF); `docs(partial-returns): link shared Laravel integration baseline` (DB).

### I1 · Scoped read contracts and authorization

- **Owners and paths:** Both. SF-R `api/partial-return-dto.ts`, `server/partial-returns.server.ts`; DB-R `api/partial-returns.service.ts`, `schemas/partial-return.schema.ts`, `queries/partial-returns.keys.ts`, `utils/partial-return-access.ts`; DB `src/modules/auth/{service/profile.service.ts,components/AuthProfileSync.tsx}`.
- **Work and dependencies:** Within each authorized application batch, type the fields its screens use and reuse serverApi, Axios, scoped queries and existing validation. Use one targeted sample if headers, claims, legacy identity or a consumed field is unclear (Q1/Q2/Q9/Q10).
- **Verification and acceptance:** Parser/service/access tests for relative paths, headers, nulls, decimal strings, exact claims, identity and locale/country isolation. One authorized customer and one staff read, including a denied/restricted example, prove the wire contract. Browser smoke at available read surfaces; route mounting belongs to I3. Label fixture-only completion separately.
- **Suggested commit:** `feat(returns): adapt scoped Laravel read contracts`.

### I5-A · Read-only order and return presentation

- **Owners and paths:** Both. SF `src/features/orders/api/{orders-dto,parse-orders-dto,orders-mapper,orders-query}.ts`, `utils/order-filters.ts` under Orders, `components/{order-items,order-status-badge,order-details-content,order-timeline,order-payment-summary}.tsx` under Orders; SF-R `components/return-order-label.tsx`; account Orders list/detail pages and `src/messages/{ar,en}/account.json`. DB `src/modules/orders/{schemas/order.schema.ts,utils/order-normalizers.ts,components/OrderReturnsSection.tsx,components/OrderMoneySummary.tsx}`.
- **Work and dependencies:** Start when the relevant I1 read models stabilize. Q2 for supplied fields, Q10 for historical compatibility, Q11 for currency/VAT and Q9 for restricted staff visibility. Display only confirmed facts, preserve order totals, badge/timeline and original tender. Add returned bucket and compact oldest-first rows. Independent of mutations, notification payloads and I7; can overlap other work in the same authorized batch.
- **Verification and acceptance:** Parser, order-detail, filters/timeline and VAT display tests. Browser-check returned versus cancelled, no/open/partial/full labels, delivered lifecycle, Arabic/English and guest-safe presentation where authorized. Confirm original totals/units unchanged on redacted orders.
- **Suggested commit:** `feat(orders): render Laravel return projections`.

### I2 · Customer request and receipt

- **Owner and paths:** SF-R `components/{partial-return-entry,partial-return-page,partial-return-form,return-evidence-input}.tsx`, `utils/partial-return-form.ts`, `server/partial-return-actions.ts`; `src/app/[locale]/(storefront)/account/orders/[orderNumber]/page.tsx` and existing returns/new and submitted pages.
- **Work and dependencies:** I1 models. Q2/Q3/Q8/Q12/Q13 for contract, safe submit, cold receipt, validation and multipart limits; Q6 for COD only. Reuse entry/form, server auth boundary, debounce and explicit confirmation. Scope I2 receipt resolution independently of later My Returns work. Parallel with I3 after identity agreement; coordinate shared order page with I5-A.
- **Verification and acceptance:** Extend customer tests for zero-hidden eligibility, allowed reasons, estimate refresh, amount/points, local files and URL cleanup. Browser: normal entry, partial selection, 201 receipt, cold refresh, session loss, valid maximum request, 422/409, ambiguous response. Show backend outcome; never duplicate a request or fall back to removed calls.
- **Suggested commit:** `feat(order-returns): integrate multipart customer requests`.

### I3 · Staff reads, routes and manager review

- **Owner and paths:** DB `src/routes/privateRoutes/index.tsx`, `src/modules/dashboard/layout/dashboard-navigation.ts`; DB-R `pages/{NegotiatedReturnsPage,NegotiatedReturnDetailPage}.tsx`, `components/{NegotiatedReturnsList,PartialReturnWorkspace,ReturnReviewForm}.tsx`, `utils/return-review-form.ts`, `api/partial-returns.service.ts`, `hooks/usePartialReturns.ts`.
- **Work and dependencies:** I1; Q2/Q3/Q9/Q10/Q12. Mount reused workspace at existing URLs. Preserve scoped queries, URL filters, React Hook Form, templates and decision confirmation. Show decision quantities instead of inventing an edited financial estimate. Parallel with I2; coordinate DB routes and service with I4.
- **Verification and acceptance:** Route/access/service/review tests. Browser: ordinary navigation and direct URL, view-only user, full/partial/reject cases, race with cancel and authoritative refresh. Every line submitted with return_item_id. No legacy approve/reject calls.
- **Suggested commit:** `feat(return-requests): connect staff routes and item review`.

### I4 · Assigned warehouse and multipart receipt

- **Owner and paths:** DB `src/routes/{routes.ts,privateRoutes/index.tsx}`, `src/modules/warehouses/components/WarehouseActions.tsx`; DB-R `pages/ExpectedReturnsPage.tsx`, `components/{ReturnReceiptForm,ReturnEvidenceGallery,ReturnParcelNotes}.tsx`, `hooks/useReceiptUploads.ts`, `utils/return-receipt-form.ts`, service and scoped query keys.
- **Work and dependencies:** I1 and I3 route/access decisions; Q2/Q3/Q9/Q12/Q13. Q7 affects downstream disposition only. Reuse warehouse page and bounded condition controls; join inline files to return item on submit. Preserve scoped invalidation, confirmation and least disclosure. Fixture-based receipt UI can overlap I3; integrate routes sequentially.
- **Verification and acceptance:** Receipt, scope, routing and multipart tests. Browser: assigned multi-warehouse pagination, direct URL, denied warehouse, shortage, damage/nonmatch photos, lost response, duplicate click. Verify one receipt and authoritative updated detail; no unsupported parcel-note command.
- **Suggested commit:** `feat(return-requests): integrate assigned warehouse receipt`.

### I5-B · Tracking, My Returns, cancellation, guests and notifications

- **Owner and paths:** SF-R `components/{customer-return-history,return-history-view,partial-return-page}.tsx`, `utils/return-tracking.ts`, server actions/reads; proposed `src/app/[locale]/(storefront)/account/returns/page.tsx`; `src/features/account/navigation/account-navigation-config.ts`, `src/app/api/orders/lookup/route.ts`, `src/features/orders/api/parse-guest-order-dto.ts`, `src/features/notifications/api/{parse-notifications,notification-destination,return-notification-destination}.ts`, localized account messages.
- **Work and dependencies:** I1 and applicable I5-A identities; coordinate I2 receipt resolver. Q2/Q8/Q10 for read projections, Q3 for cancel, Q12 for lifecycle, Q13 for photo access. Preserve pagination/dialog/focus and authorized lookup. Gate guest mutations on server and UI. Notification work waits for real payloads; independent list and tracking reads can proceed.
- **Verification and acceptance:** Tracking/guest/notification tests plus browser refresh, older record, global filter/page, cancel conflict/lost response, guest direct URL and all seven event destinations across locale/country. Existing historical/simulator paths remain independently testable.
- **Suggested commit:** `feat(order-returns): connect tracking and account returns`.

### I6 · Authoritative finance preview

- **Owner and paths:** DB-R `utils/{return-refund-form,return-quote-request,return-quote-selection}.ts`, `components/{RefundFields,RefundQuoteSummary,ReturnRefundWorkspace}.tsx`, service and validation schemas.
- **Work and dependencies:** I1, verified receipt facts from I4 or backend examples. Q2/Q7/Q11 for preview, Q9 for access, Q3 before making a preview binding. Q6/Q12 for affected tender/lifecycle branches. Reuse receipt facts, read-only finance presentation and stale response checks. Can proceed independently of I7.
- **Verification and acceptance:** Schema/component tests for quantity bounds, reason representation, points, fees, VAT, stale selection and restricted reader. Browser-check read-only preview, competing edits and language change. Exact server values displayed, missing financial facts fail closed, no execution command.
- **Suggested commit:** `feat(return-requests): display authoritative refund previews`.

### I7 · Settlement, manual recording and recovery

- **Owners and paths:** Dashboard, Laravel, Payments and Finance; DB-R `components/ReturnRefundWorkspace.tsx`, `hooks/usePartialReturns.ts`, `api/partial-returns.service.ts`, `schemas/partial-return.commands.ts`, `utils/return-request-errors.ts`, `locale/{ar,en}.json`.
- **Work and dependencies:** Use I6 preview to implement documented automatic Tabby/Tamara refunds and external Tap reference recording within the Dashboard batch. Refresh authoritative detail after submission. On transport ambiguity show the unresolved outcome; never blindly retry or request a second external Tap refund. Isolate retry or recovery actions lacking an essential command contract (Q3–Q5); isolate unsupported tender/closure branches (Q6/Q7).
- **Verification and acceptance:** Focused command and UI tests cover duplicate clicks, preview changes, manual reference recording and ambiguous responses. Test actual financial mutations only in an authorized test environment. Claim settlement only when confirmed by the backend. Assign discrepancies in provider recovery, caps or points restoration separately to backend/QA.
- **Suggested commit:** `feat(return-requests): integrate approved settlement and recovery`.

### I8 · Real integration acceptance and verified cleanup

- **Owners and paths:** Shared. SF `tests/partial-returns-*.test.mjs`, `tests/e2e/partial-returns-*.mjs`; DB `src/modules/{return-requests,orders}/__tests__/`, `src/routes/routes.test.tsx`; integration-status.md. Obsolete runtime callers are cleanup candidates only after verified migration.
- **Work and dependencies:** Hand off implemented in-scope workflows with executed checks, open branches and reproducible backend defects for QA assignment. Authorized staging is required for real HTTP evidence. Record provider and production acceptance separately from implementation and QA handoff.
- **Verification and acceptance:** Separate fixture/HTTP/browser/provider evidence. Run customer → manager → warehouse → finance → customer, partial and sequential returns, multipart, all/open/closed, RAF-749, points, authorization revocation, mixed tender, ambiguous outcomes, guest read-only and unaffected Orders. Manual Arabic/English, RTL, responsive, keyboard, assistive technology and slow network. Record revisions, environment, outcomes and outstanding risks. Remove production-only dead callers only after owner-approved scope and proof of safe cutover.
- **Suggested commit:** `test(partial-returns): verify Laravel integration and migration`.
