# Partial Returns implementation plan

Package **PR-DOC-0.1.0** · Shared requirements **PR-REQ-0.1.0** · 2026-12-08.

Phase 00, the Phase 01-D documentation revision and the Phase 01-E acceptance checkpoint are complete. Phase 02-A–D was separately authorized and implemented; see [implementation-status.md](implementation-status.md) for executed checks and limitations. Phases 03–09 require their own execution authorization. See the [canonical scope](requirements.md), [decision register](architecture-decisions.md) and [audit evidence](audit-report.md).

## Ordered execution

### Phase 00: documentation bootstrap

- Preserve all six stories, BR-01–BR-17, D-01–D-04, 43 acceptance criteria, 15 alternative scenarios, examples, assumptions and appendices from the original source.
- Save the audit, selected technical direction, pending decisions, file-level plan, API evidence and original artwork in this directory.
- Verify source coverage, copied-file integrity, local links and documentation-only changes. Stop before implementation.

### Phase 01: shared API contract

Phase 01-D produced [rc.2](api-contract.md). Phase 01-E accepted the exact artifact for local frontend development and simulation. The approved LF-normalized contract hash is `8C3C1F1369F398EE9D69C4E59ED04B27CF1F2F6C0EE257F6B8221E0DEA05291E`; the canonical requirements hash remains `92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`. The [decision register](architecture-decisions.md#accepted-development-only-simulation-policies) records the accepted local defaults. Dashboard synchronization is being completed separately.

- Synchronize the accepted shared contract across Storefront, Dashboard and backend without changing the canonical artifact. Do not infer final paths from capability names in this plan.
- Resolve order-line identities, eligibility/deadline, available quantities, original paid allocation, separate lifecycle/status labels, return collection/detail, review, receipt, cancellation, refund and legacy representations.
- Specify quote validity, atomic one-open-return/quantity enforcement, concurrency and duplicate-operation outcomes, unknown gateway reconciliation and safe retry semantics without automatic mutation retries.
- Specify attachment transport/authorization/limits/retention; guest authorization; COD detail validation/encryption/masking/retention; country/currency and shared-customer ownership boundaries; synthetic integration event semantics.
- Resolve or explicitly defer pending business decisions. UX consolidation needs Product Owner confirmation; it does not remove any written three-step validation.
- Deliver a versioned shared contract, error/status examples and acceptance fixtures traceable to all six stories. Exit only with approval; current singular return API remains observed legacy evidence.

### Phase 02: minimal shared simulation and US-160 calculator

Phase 02 was separately authorized on 2026-12-09. The implemented checkpoint is
documented in [implementation-status.md](implementation-status.md):

- **Phase 02-A:** Pure authoritative US-160 refund calculator and focused unit tests.
- **Phase 02-B:** Shared in-memory order and return domain state, quantity accounting and lifecycle invariants.
- **Phase 02-C:** Existing Node HTTP mock integration, accepted authorization fixtures, evidence transport and deterministic outcomes.
- **Phase 02-D:** Contract and integration verification.

- Extend `scripts/storefront-mock.mjs` using native Node HTTP. Consolidate relevant order/return fixtures into one process-owned state consumed by both frontends over HTTP; avoid separate Dashboard and Checkout copies of the same order.
- Centralize integer minor-unit calculations and explicit rounding. Preserve original paid unit allocations, engraving, discounts, historical VAT and previously refunded amounts. Last-unit reconciliation must never exceed the original paid line amount.
- Implement approved eligibility/transition/concurrency rules in the simulation, not UI adapters. Include deterministic fixtures and minimal synthetic payment/warehouse/downstream events; no live provider or real banking information.
- Keep state across browser refresh while the process runs; restart reset is sufficient. Preserve existing mock startup, production exclusion, loopback/CORS and safe request limits. Upload handling must be deliberately bounded rather than removing the existing body limit globally.
- Deliver US-160 calculator and state-transition/ownership tests after synchronization and engineering acceptance. Verify the order cap rejection and alert replay, the accepted local rounding/quantity policies and the protected guest fixture. Product Phase 1 Odoo receipt/stock integration is represented locally by a synthetic receipt effect. Odoo credit notes, loyalty/affiliate effects and new multi-country refunds remain Product Phase 2.

### Phase 03: Storefront US-044 request flow

Separately authorized on 2026-12-09 and implemented in the existing feature.
Actual routes, source files and verification are recorded in
[implementation-status.md](implementation-status.md#phase-03-customer-request-and-submitted-receipt).
The future file-level table below remains historical planning context.

- Extend the existing return feature/API/server boundaries. Reuse account layout and UI primitives, current locale types, phone OTP and existing guest lookup architecture.
- Implement line selection, available quantities, per-line reasons, notes, engraving restrictions, required photos and authoritative refund estimate; all requirements of the written three-step flow apply to the proposed consolidated form.
- Render COD instructions/details only through the approved contract. Submit once; handle stale eligibility, duplicate/lost-response outcomes and validation failures without inventing successful data or retrying automatically.
- Present submission identity, selected lines and estimate from server responses. Minimal submitted receipt is part of this phase; full history/tracking/cancellation remains Phase 07.
- Dependencies: Phase 02 and approved UX. Exercise guest, evidence and COD with accepted local fixture policies. Production guest verification, storage and banking decisions stay with their owners. Preserve legacy returns without manufactured line records.

### Phase 04: Dashboard US-051 review

- Dashboard consumes the same state and approved HTTP contract; no duplicate fixture or calculator ownership.
- Support per-line approved/rejected quantities, rejection explanations, staff fault confirmation and partial approval. Confirm receipt expectations and mixed-fault customer instructions.
- Verify permissions, audit attribution, concurrent review protection and notifications through synthetic events. Dashboard file paths require inspection in that repository; none are invented here.
- Dependencies: Phases 01–03; business decisions on engraved products, exclusions and mixed-fault instructions.

### Phase 05: Dashboard US-075 warehouse receipt

- Record actual received quantities, condition classification and exclusion reasons; distinguish sellable, damaged and nonmatching units.
- Resolve short/zero receipts and approved-but-unreceived quantities before closing a request. Do not release quantities or authorize refunds by frontend arithmetic.
- Verify warehouse permissions, audit events, quantity bounds and synthetic stock effects. Production Odoo return creation on receipt is Product Phase 1 under BR-16 and US-136: sellable units go to stock and damaged units to the damaged-returns location; nonmatching units are excluded. Odoo credit notes on refund are Product Phase 2. This temporary simulator implements neither live integration, only synthetic events.
- Dependencies: review outputs and explicit closure/exclusion-override policy, including the source's all-excluded rejection edge case.

### Phase 06: Dashboard US-159 refund

- Use approved received quantities and the single US-160 calculator. Separate payment outcome from return lifecycle; do not mark a failed or unknown gateway result refunded.
- Enforce approved refund permission, cumulative cap, duplicate-operation handling and original-tender/COD workflows. Use synthetic provider outcomes only in the simulation.
- Verify original order totals remain historical, refunded totals accumulate correctly, shipping/gift/COD fee rules hold and notifications/audit records follow actual transitions.
- Dependencies: Phases 02, 04, 05 and approved settlement/reconciliation, banking and retention contracts.

### Phase 07: Storefront US-158 tracking and cancellation

Separately authorized and implemented on 2026-12-09 from `b6f4ad4`.
The actual source paths, US-158 matrix, Phase 03 follow-up and executed browser
and automated checks are in [implementation-status.md](implementation-status.md#phase-07-customer-tracking-and-cancellation).
Phase 08 cross-repository final integration remains a separate task.

- Display multiple sequential returns, independent return/order statuses, per-line returned quantities and cumulative refunded totals using authoritative data.
- Show eligibility for another return only when allowed. Cancellation is available only in the approved Requested state; support stale-state errors and automatic-cancellation outcomes.
- Preserve order detail, review and reorder behavior, account layout, country/session isolation and legacy singular history. Add localized notification destinations only against an agreed contract.
- Dependencies: all preceding lifecycle phases; approved collection/backfill/status contracts. Do not treat absence of historical line data as zero returned quantity.

### Phase 08: cross-repository QA and regression

- Run focused unit/contract/integration tests, TypeScript, affected-file lint and production builds in each affected repository. Report actual outcomes, not planned checks as passes.
- Exercise shared state end to end: Storefront submission → Dashboard review → receipt → refund → Storefront tracking; refresh each browser between stages; verify restart reset.
- Cover all 43 ACs and 15 alternatives with evidence or explicit outstanding work. Regress Checkout, Orders, whole-order cancellation, reviews, guest lookup, phone OTP, shared identity, verified phone and SA/AE ownership/currency isolation.
- Validate duplicate requests, two-tab races, stale quotes, rejected/cancelled quantity release, short receipt, over-refund protection, failed/unknown gateway outcomes and legacy records.
- Confirm no real integration or sensitive banking data enters fixtures/logs. Manual QA remains separately scheduled and unexecuted by Phase 00.

### Phase 09: unified backend handoff

- Deliver synchronized requirement/contract versions, frontend mappings, simulation scenarios, test evidence and exact remaining production responsibilities to Laravel/Dashboard teams.
- Explain removal/substitution of development simulation without rewriting UI. Keep domain authorization, refunds, banking, attachment security and real integrations backend-owned.
- Classify every gap accurately: frontend completed/partial, backend integration required, business decision required, or dependency on another epic/story. Missing frontend work must not be labeled backend-only.
- Obtain separate authorization for any commit, push, merge or deployment; none is included in this bootstrap.

## Storefront file-level change plan

These are future touchpoints, **not changed application files**. New-file names are candidates to confirm against Phase 01, not approved API or architecture decisions.

| Existing location | Planned responsibility / dependency |
| --- | --- |
| `src/features/order-returns/types/order-return.types.ts` | Extend legacy-safe request, line and lifecycle models after contract approval. |
| `src/features/order-returns/api/order-return-dto.ts`, `parse-order-return-dto.ts` | Decode approved shared DTOs; reject malformed data; retain explicit legacy representation. |
| `src/features/order-returns/api/order-returns-api.server.ts`, `create-order-return.ts` | Thin approved transport adapters; locale/country/auth boundaries and explicit mutation behavior. |
| `src/features/order-returns/utils/order-return-contract.ts`, `order-return-eligibility.ts` | Map submissions and present backend eligibility; remove reason-only assumptions only when replacements are approved. No authoritative refund rules here. |
| `src/features/order-returns/server/order-returns-boundary.ts` | Session/ownership orchestration, safe errors and approved create/read/cancel mediation. |
| `src/features/order-returns/components/` | Extend existing request/history UI and add narrowly scoped line, upload, summary and tracking compositions where needed. Reuse shared primitives. |
| `src/app/[locale]/(storefront)/account/orders/` | Integrate approved return page/submitted destination with existing server-first account/order rendering; final route shape awaits approval. |
| `src/app/api/orders/[orderNumber]/return-request/route.ts` | Preserve existing boundary while adapting only to approved web mutation requirements; do not create a new permanent gateway. |
| `src/features/orders/types/order.types.ts` and existing order DTO/mappers | Add approved historical paid, eligibility and returned/refunded fields without conflating order-line IDs with product IDs. |
| `src/features/orders/components/` | Extend order detail/list return presentation, preserve original payment/order status and existing review/reorder behavior. |
| `src/features/orders/api/guest-orders-api.server.ts` and guest lookup boundary/UI | Consume an approved guest authorization mechanism; current lookup alone is insufficient. |
| `src/lib/catalogue-scope.ts`, `src/lib/api/backend-request.ts` | Review existing exact-path route/API gates for approved new routes; preserve country ownership and Saudi-only loyalty/affiliate. |
| `src/messages/ar/`, `src/messages/en/` existing feature namespaces | Add approved return messages, statuses, errors and accessibility labels through current next-intl conventions. |
| `scripts/storefront-mock.mjs`, `scripts/mock-checkout.mjs` | Native shared simulation ownership and order-state integration; preserve existing checkout scenarios. |
| Existing return/order/multi-country test locations and `scripts/` test conventions | Add focused contract, calculator, lifecycle, transport and regression coverage; reuse the current runner. |

Candidate additions within existing boundaries: return-specific UI modules under `src/features/order-returns/components/`; approved DTO/parser and API modules under that feature; a native simulation state module and a pure integer calculator module under `scripts/`. No new framework, global store, repository, database, polling system or dependency is planned. Shared primitives should be extended only after checking existing variants and usage; no parallel design system.

## Financial and lifecycle acceptance fixtures

- Reproduce the canonical worked order: X 5 units / paid 405, Y 2 engraved units / paid 270, shipping 25, total 700; store calculations in minor units.
- Track [P-16](architecture-decisions.md#financial-specification-discrepancy-p-16): the source R2 VAT example is 49.30 SAR, whereas US-160 per-line half-up rounding produces 31.70 + 17.61 = 49.31 SAR. Recommend per-line half-up provisionally; obtain finance/backend clarification before finalizing shared acceptance expectations. Do not alter canonical requirements or the worked example.
- Preserve worked R1 refund 162; R2 refund 378; R3 refund 135; cumulative item refund 675. Earlier non-fault returns prevent shipping reimbursement in this example. Preserve source historical VAT allocations and explicit rounding.
- Test uneven allocations and final-unit remainder, discounts/engraving, partial rejection, received exclusions, multiple sequential returns and original-currency isolation. Never derive authoritative refunds from formatted display prices.
- Test one open request atomically, deadline boundaries in the required timezone, cancellation/rejection release and unresolved approved-but-unreceived handling only after approval.
- Test all-fault/full-quantity fee eligibility, gift fees, nonrefundable COD fee, synthetic payment failure and unknown outcomes. Do not silently settle pending collection-fee or reconciliation policy.

### Manual QA Needed

After implementation, compare request/submitted/order-history screens to approved references within the preserved account shell; confirm consolidated-flow approval first. Test mobile/desktop, Arabic RTL and English LTR, keyboard/focus/restoration, screen-reader labels/errors, reduced motion, touch quantities, HEIC/photos, slow/interrupted uploads and submission, duplicate clicks/tabs, browser refresh, SA/AE routing and currency, authenticated/guest ownership, COD masking, lifecycle notifications and financial display. Observe layout stability and loading behavior. No manual QA or runtime feature validation was performed during Phase 00.
