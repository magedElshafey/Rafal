# Partial Returns — Storefront engineering audit

Audit date: 2026-12-08 · Observed checkpoint: `e3658b0` (`feat(storefront): complete remaining multi-country feature adaptations`).

This persists the findings, evidence, coverage and plan from the preceding read-only conversation audit. Line references describe that checkpoint. The audit performed no implementation, tests, builds or API mutations. Phase 00 subsequently authorized this documentation only. Its selected technical direction is recorded separately in architecture-decisions.md and supersedes the audit's provisional choice of simulation; unresolved business findings remain open.

## 1. Executive summary

Reusable order infrastructure exists, but the legacy return implementation is incompatible with the complete partial-return model. It accepts one request-level reason, one result and three statuses (`pending`, `approved`, `rejected`). It lacks line selection/reservations, refund quotes, attachments, COD bank details, cancellation and multiple return history. Guest lookup is read-only and supplies no proven return-mutation authority.

Existing order-line IDs, variants, historical currency, authentication, HTTP boundaries, localization and primitives can be reused. The loopback server is a useful foundation but currently keeps Dashboard and Storefront orders in different fixture stores. One process is not yet one shared return lifecycle.

The complete source DOCX and all three screenshots were read. All six stories, 17 rules, four PO decisions, 43 acceptance criteria, 15 alternatives and Appendices A–D are preserved in requirements.md, not replaced by this audit summary.

## 2. Architecture map — observed

| Area | Evidence / observed behavior | Consequence |
| --- | --- | --- |
| Framework | `package.json`: Next 16.3.3, React 19.2.8, TypeScript; App Router | Keep server-first routes and narrow client islands. |
| Feature ownership | `src/features/orders`, `order-returns`, `checkout`, `auth` | Extend returns rather than fork a country-specific feature. |
| Server data | `src/lib/api/server-api.ts`; feature API → transport → backend | Server reads should not gain another proxy hop. |
| HTTP | `src/lib/api/http-client.ts:108`: native transport, timeout/cancellation, normalized ApiError, conservative GET retries | Preserve mutation no-retry policy and safe error ownership. |
| Browser return mutation | `features/order-returns/api/create-order-return.ts:45` uses raw fetch and builds the internal query URL | Observed legacy exception, not a pattern to multiply in new adapters. |
| State | Return action uses React state/ref; QueryProvider exists for other approved features | No return global store/query cache exists; do not introduce one just for parity. |
| Query isolation | `src/app/[locale]/layout.tsx:102` keys provider by country/customer | Preserve session/country isolation; banking data must not enter cache. |
| Auth | Phone OTP/server-held session; return server boundary checks token | Preserve shared account and verified read-only phone. |
| Guest | Order number + email/phone lookup | Lookup DTO is not authorization for uploads/create/cancel. |
| Forms | Handwritten validators, existing fields/selects/modal | No new form/schema dependency justified. |
| Locale/design | next-intl SA/AE regional locales, document RTL/LTR, Tailwind 4/shared tokens | Keep existing composition; use order currency and source deadline timezone. |
| Configuration | `src/config/server-env.ts:1` server-only; mock mode requires development/matching loopback API URLs at line 22 | Preserve real/mock separation; never expose credentials. |
| Test setup | Node/TypeScript/React harnesses; `playwright.config.ts:5` and `tests/e2e/server.mjs` | Extend focused tests, then shared lifecycle E2E. |

Architecture references: `docs/ARCHITECTURE.md` §§10–11, `docs/ADR-001-api-layer-and-contract-mocking.md`, `docs/ADR-003-tanstack-query-load-more.md`, `docs/DESIGN_SYSTEM.md`. Earlier broad restrictions and later approved narrow exceptions must be read together; no general approval for a new state architecture follows from TanStack being installed.

## 3. Relevant inventory

Paths below are relative to repository root; line references are evidence, not proposed filenames.

| Existing file | Lines | Finding |
| --- | --- | --- |
| `src/app/[locale]/(storefront)/account/orders/page.tsx` | 26 | Server listing and historical-country filtering. |
| `src/app/[locale]/(storefront)/account/orders/[orderNumber]/page.tsx` | 19, 169 | Order read/localized copy; return history in Suspense. |
| `src/features/orders/components/order-details-view.tsx` | 51 | Country guard; creation/history mutually exclusive. |
| `src/features/orders/components/order-details-content.tsx` | 72, 117 | Shared header/timeline/products/address/payment composition. |
| `src/features/orders/components/order-list-item.tsx` | 20 | Order badge; no independent return label. |
| `src/features/orders/components/order-items.tsx` | 26 | orderItemId and variants; no refunded quantities. |
| `src/features/orders/components/order-payment-summary.tsx` | 1 | Payment/loyalty display, not partial cash-refund history. |
| `src/features/order-returns/components/order-return-action.tsx` | 34, 48, 72 | Reason-only modal, duplicate-click guard, loading/errors and inline success. |
| `src/features/order-returns/components/order-return-history.tsx` | 10 | One record, not collection. |
| `src/features/order-returns/components/order-return-summary-card.tsx` | 18 | Reason/status/decision dates; no line/refund tracker. |
| `src/features/order-returns/types/order-return.types.ts` | 1, 11, 19 | Legacy reasons, three statuses and single-request model. |
| `src/features/order-returns/api/order-return-dto.ts` | 6, 25 | Single object and `{reason}` creation. |
| `src/features/order-returns/api/parse-order-return-dto.ts` | 102, 139 | Strict enum/envelope parsing. |
| `src/features/order-returns/utils/order-return-contract.ts` | 8 | Rejects additional submission fields. |
| `src/features/order-returns/utils/order-return-eligibility.ts` | 3 | Customer status completed + capability. |
| `src/features/order-returns/server/order-returns-boundary.ts` | 62, 93 | Authenticated reads/creation, identity checks, pending result required. |
| `src/app/api/orders/[orderNumber]/return-request/route.ts` | 27 | Locale/input validation, private safe responses, generic 4xx classification. |
| `src/features/orders/components/guest-order-result.tsx` | 21 | Read-only shared order content. |
| `src/features/orders/server/guest-order-boundary.ts` | 35 | Lookup + exact returned order identity, no mutation grant. |
| `src/features/orders/types/order.types.ts` | 96, 115 | Country/currency/orderItemId/variant data; missing partial-return fields. |
| `src/features/orders/api/orders-mapper.ts` | 60 | Separates order-item ID from product ID. |
| `src/features/orders/utils/order-formatters.ts` | 23 | Asia/Riyadh date formatting is reusable. |
| `src/features/affiliate-panel/utils/affiliate-payout-validation.ts` | 16, 28 | Format-only Saudi IBAN; no checksum; holder limit differs. |
| `src/features/notifications/api/parse-notifications.ts` | 1 | Verified empty envelope only; no populated return-card destination contract. |

Reusable primitives: `src/components/ui/{button,icon-button,checkbox,field,input,textarea,native-select,rafal-modal,app-image,breadcrumbs}.tsx`. Existing quantity patterns are in `product-details/product-purchase-panel.tsx:423`, cart-page and quick-add components; they are not a canonical shared quantity component. Reuse accessible interaction, not cart business mutations. No reusable return-image upload component was located.

## 4. Current data flow

```text
Account page → orders-boundary → orders-api.server → serverApi → backend
             → strict parser/mapper → shared order presentation

Return modal → createOrderReturnFromBrowser({reason})
             → POST internal /api/orders/{orderNumber}/return-request
             → authenticated boundary → Laravel singular return-request
             → parser + identity/pending checks → inline success
             → router.refresh() when success modal closes

Completed customer order without create capability
             → GET singular return-request → one summary card

Guest number + contact → private lookup → backend → local OrderDetails state
             → read-only GuestOrderResult
```

No collection, upload, estimate, return cancellation or guest return grant was observed. The current mutually exclusive create/history composition would hide previous history exactly when another return becomes available.

## 5. Coverage classification

| Capability | Classification | Finding |
| --- | --- | --- |
| Authenticated loading/identity checks; canonical order-line identity | Implemented | Reuse, retaining backend ownership enforcement. |
| Historical currency/variants | Partially implemented | No complete immutable personalization/paid allocation snapshot. |
| Basic submit/errors | Partially implemented | Interaction shell reusable; payload/result incompatible. |
| Seven-state lifecycle | Incompatible with new requirements | Strict parser only supports pending/approved/rejected. |
| Delivered eligibility/window | Requires verification | `customerStatus=completed` may be old display grouping, not lifecycle Completed. |
| Multi-return collection/independent labels | Missing | One request model. |
| Remaining quantity/reservations/select-all | Missing | No authoritative delivered/remaining projection. |
| Per-line reasons/notes/photos | Missing | Engraving-error enum absent; legacy wrong_item is not an automatic replacement. |
| Quote/refund breakdown | Missing | No US-160 contract. |
| COD bank fields | Missing | Affiliate format validator is insufficient. |
| Requested cancellation/subsequent returns | Missing | Existing whole-order cancellation is unrelated. |
| Submitted page | Missing | Modal confirmation only. |
| Guest returns/return notification targets | Missing | Read-only guest and no populated notification contract. |
| Shared lifecycle simulation | Missing | Separate fixtures, unsupported return mutations. |

## 6. Story/acceptance gap matrix

All 43 criteria are covered below; staff rows are integration requirements, not an audit of Dashboard code.

| Story / AC | Gap or dependency |
| --- | --- |
| 044/01 | Deadline/eligibility/reason; Dec 8 23:00 vs Dec 9 Asia/Riyadh. |
| 044/02–04 | Quote, canonical line selection, select-all, full remaining default and quantity bounds. |
| 044/05–06 | Engraved reasons and required per-line evidence. |
| 044/07 | Atomic one-open-return enforcement, open identity and UI block. |
| 044/08 | COD form and IBAN checksum. |
| 044/09 | Reference sequence, Requested status, aggregate label and submitted view. |
| 158/01–02 | Refunded counts, multiple cards, partial approval, reasons/instructions and refund method/date. |
| 158/03–04 | Requested-only cancel, confirmation, conflict and restored eligibility. |
| 158/05 | Independent Fully returned label in list/header. |
| 158/06 | Specific return deep link; delivery is synthetic/backend work. |
| 051/01–02 | Shared per-line review/rejection state and released rejected quantities. |
| 051/03–05 | Required reasons/instructions; staff fault separate from original reason. |
| 051/06 | Same authoritative calculator for approved estimate. |
| 051/07 | Review-after-cancel conflict. |
| 075/01–02 | Receipt quantities, short receipt and storefront projections. |
| 075/03–04 | Conditions and Product Phase 1 Odoo receipt handling (BR-16, US-136): sellable to stock, damaged to the damaged-returns location; nonmatching excluded. Simulator uses synthetic events only; credit notes on refund are Product Phase 2. |
| 075/05 | Sum of condition quantities cannot exceed approval. |
| 159/01–04 | Final amounts, original tender/COD transfer, fee eligibility and COD-fee exclusion. |
| 159/05 | Exclusion display; received excluded units never released as returnable. |
| 159/06–07 | Gateway condition separate from Received; refund cap. |
| 159/08–09 | Phase 2 points and affiliate adjustment projections. |
| 160/01–03 | 162.00/21.13 VAT; 243.00 remainder; 33.33 + 66.67. |
| 160/04 | Fixed discount allocation 3.34/3.33/3.33 tie rule. |
| 160/05–06 | Cumulative fee eligibility; final Y 135.00 without shipping. |
| 160/07 | Historical AED/5% VAT independent of browsing country. |

Alternatives: expiry during draft, changed quantities, upload failure/retry, fully returned order, review/cancel races, refund processing, all-received-excluded closure, late parcels and legacy backfill require explicit handling. See requirements.md for all 15 alternatives verbatim.

## 7. Design discrepancies

1. Three-step written flow versus consolidated reference form: approval required. Phase 00 prefers consolidated presentation but does not confirm it as a changed business requirement.
2. Existing reason modal versus request/submitted pages: necessary feature change, not shell redesign permission.
3. Order screenshot appears to show X at 450 while paid X is 405 after discount. Confirm gross/net display labels; request uses paid unit 81.
4. Screenshot submission of 2 X + 1 Y totals 297; written R1 is only 2 X = 162. These are different valid scenarios, not one inconsistent calculation fixture.
5. COD, mobile, upload failures, partial review/cancellation conflicts and zero eligibility are not fully depicted.
6. Status table's Received successor lists Refunded, while US-159 AS-02 allows Rejected when every received unit is excluded. Transition contract must include the explicit alternative.

## 8. API gaps

See references/api-reference.md for observed contracts. New capabilities needed: eligibility, collection/detail, quote, attachment lifecycle, structured create, Requested cancel, guest authority and order aggregate projections. Endpoint names and wire representations remain Phase 01 work.

Required fields include immutable order-line IDs, delivered/returnable/refunded quantities, paid allocation/personalization snapshots, deadline, return reference/status/history, per-line decisions/conditions/exclusions, refund method/masked destination/date and safe processing state. Customer reason and staff fault must remain distinct. Backend supplies authoritative remaining quantities; do not subtract overlapping counters independently in each frontend.

## 9. Simulation alternatives and trade-offs

The audit considered extending the current native Node server, a separate small simulator, contract-generated mocks with stateful handlers, and browser-local mocks. Browser-local mocks cannot satisfy shared authority/races. Separate runtime increases setup and fixture duplication. Static contract responses alone cannot exercise reservation/refund invariants.

Audit recommendation was provisional; **Phase 00 now selects extending the existing Storefront-owned server**. `scripts/storefront-mock.mjs:37` and `scripts/mock-checkout.mjs:5` have separate orders; `mockOrdersRequest:85` lacks return mutations. Existing body reading caps payloads at 16 KB, incompatible with 5 MB evidence; upload transport needs its own bounded design, not an unlimited global increase.

## 10. Minimal architecture proposal

Keep server-rendered pages/history, one local client request form, existing authenticated boundaries and thin feature adapters. Share presentation across signed-in/guest entry, with approved authorization handling. No new global store, automatic financial optimistic updates or polling/WebSockets. US-160 lives once in the simulator and ultimately Laravel, never imported by UI. Legacy records remain visibly legacy; missing data is not synthesized.

## 11. Proposed files and components

Existing return DTO/parser/mapper/types/eligibility/boundary/adapters, action/history/card, order DTO/parser/mapper/components and account routes require extension. Guest boundary/result require changes only after authority approval. New feature-local request/line/upload/refund/tracker/cancel/submitted components and validation modules are candidates, not created files. Expanded route/API allowlists must follow approved contracts. Exact plan is maintained in implementation-plan.md.

## 12. Implementation sequencing

The original audit recommended contract approval → shared state/calculator → models → read-only history → request/upload → creation → cancellation → guest → lifecycle QA/handoff. Phase 00 review supersedes that ordering with Phases 00–09 in implementation-plan.md: Storefront request first, then Dashboard review/receipt/refund, then Storefront tracking/cancellation. Do not treat the earlier sequence as a second active plan.

## 13. Test strategy

Contract tests: strict enums/identity, repeated product across order lines, reservations, rejected/cancelled release, received/excluded retention, lifecycle transitions and legacy projections. Calculation tests: 162 + 378 + 135 = 675, no shipping; VAT 21.13 for R1; R2 source example 49.30 versus per-line half-up total 49.31 (pending finance/backend clarification P-16 in architecture-decisions.md); 33.33/66.67; fixed ties; full-fault fees; cap; AED/5%; Phase 2 tender split. Forms: all selection/quantity/reason/photo/note/bank rules and stale errors. Shared E2E: customer create, staff review, warehouse receipt, refund and next return; cancel/review races; deep links; browser refresh.

`tests/order-returns.test.mjs:161` and subsequent tests intentionally enforce old enums, reason-only payload, completed eligibility, one history and read-only guests. Update those assertions deliberately while preserving identity/auth/error protections. Tests were inspected, **not executed** in this audit.

## 14. Security and authorization

Enforce owner/gift buyer, country, line and evidence scope at the backend boundary. Lookup knowledge is not sufficient mutation authority. No full IBAN in URLs/storage/cache/logs/analytics/errors; masked history only. Upload content/size validation belongs server-side. Define orphan cleanup and authorization. Use atomic one-open-return/quantity checks and explicit idempotency; reconcile unknown outcomes before retries. Do not expose gateway diagnostics or internal staff IDs. Account deletion remains protected and eventually must consider every open return across countries.

## 15. Integration/regression risks

Lifecycle vs display grouping; original paid allocation vs current line totals; create/history exclusivity; nested route admission; guest verification meaning; separate fixture stores; HEIC/size limits; missing notification destinations; Product Phase 1 Odoo receipt integration versus Product Phase 2 credit-note/loyalty/affiliate effects (synthetic events only in the simulator); duplicate operations after lost responses. Preserve original payment totals while adding refunded amounts, whole-order cancellation before shipping, checkout and country/session behavior.

## 16. Approval questions

The original audit requested decisions on UX consolidation, simulator ownership, guest authority, collection/legacy contract, uploads, concurrency, A1–A7, review-time settings, unreceived quantities, status/COD completion, UAE bank rules, pre-review fee estimates and deep links. Simulator ownership and technical direction are now selected; UX remains proposed. All remaining decisions are itemized separately in architecture-decisions.md, including the Phase 00 additions for nonmatching exclusion overrides and mixed-fault instructions.

## 17. Documentation and limitations

Use this established `docs/features/partial-returns/` directory; do not create the earlier hypothetical `docs/partial-returns/` hierarchy. Source requirements and originals are portable for Dashboard reuse.

All four original attachments were accessible/readable. Dashboard source was not audited; live Laravel/Postman behavior was not verified. Screenshots do not supply all interactive/mobile/accessibility states. This is source inspection, not a runtime acceptance claim. No files or configuration were changed during the original audit; Phase 00 creates documentation only.

### Manual QA Needed

Future implementation: request/submitted screens, history, keyboard/focus, mobile RTL/LTR, uploads/HEIC, COD masking, stale-state races, guest authority and shared lifecycle. None executed in the read-only audit or documentation bootstrap.
