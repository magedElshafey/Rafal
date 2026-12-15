# Laravel integration checkpoint · 15 December 2026

**Batch 04 local verification is complete. Both applications are ready for staging QA.** The owner accepted the implementation scope of Batches 02 and 03. Browser and backend acceptance remain pending.

| Baseline | Identity |
|---|---|
| Storefront | dev · `4370d09cabcf0f8f98e420838bb662ad0df4058a` |
| Dashboard | dev · `1ba47443fd5f820c5f1bf233c546571e77271423` |
| Backend reference | [Partial Returns — Integration Guide](integration-guide-2026-12-14.pdf), feature/partial-returns, 2026-12-14 |
| PDF SHA-256 | `117ba0082d22c275a2b17e8ba0695fc040a4fc5cadb79de8ff06f7ac677576e2` |
| Historical baseline | PR-REQ-0.1.0 and PR-API-0.1.0-rc.2; Phases 00–09 preserved. [Phase 08](../phase-08-qa.md) accepted for local simulation; [Phase 09](../backend-handoff/README.md) completed for backend handoff. |

## Tracking

| Batch | Historical increments | Status | Evidence or next action |
|---|---|---|---|
| 1 · Documentation | I0 | ACCEPTED | Shared documentation baseline |
| 2 · Storefront | Applicable I1, I2, I5-A/B | LOCALLY_VERIFIED | Customer request, per-order tracking, My Returns, cancellation, order projections and guest read-only presentation implemented |
| 3 · Dashboard | Applicable I1, I3, I4, I5-A, I6, I7 | LOCALLY_VERIFIED | List, detail, review, warehouse receipt, preview, initial refund and Orders presentation. Refund retry awaits QA evidence. |
| 4 · Verification and QA handoff | I8 | LOCALLY_VERIFIED | Both production builds passed. The [QA handoff](qa-handoff.md) records execution order, local evidence, warnings and pending staging checks. |

NOT_STARTED means no Laravel implementation under this plan. IN_PROGRESS means authorized work is underway. IMPLEMENTED means the change exists. LOCALLY_VERIFIED means recorded fixture or simulator checks passed. BACKEND_VERIFIED requires actual authorized backend evidence for the named operation and revision. ACCEPTED requires scoped acceptance criteria, evidence and owner disposition; compilation alone is insufficient. BLOCKED records a specific unmet gate independently of implementation progress.

## Evidence and open gates

- I0 evidence comprises repository identity and status, source inspection from the read-only audit, five-page guide extraction and documentation integrity checks. No runtime fixes, application QA, live API requests, payment commands or staging verification in I0.
- [Q1–Q13](backend-clarifications.md) are OPEN. Record answers there and link dated evidence here when a gate changes. Owner-provided observations for eligibility, estimate and submission are recorded below. End-to-end frontend verification against Laravel is pending.
- Backend internals are tracked for backend/QA verification. Missing essential wire details affect the dependent branch only. Ask the project owner for one specific sample when needed. Record backend defects separately for QA assignment.
- Implementation completion, actual backend verification, QA handoff and production acceptance are distinct. Financial mutation testing requires an authorized test environment; settlement requires backend confirmation.

## Batch 02 Storefront handoff

- Based on Storefront revision `7c771b2`. Account order detail now uses the backend request capability. The form obeys eligibility, hides exhausted lines, uses backend reason labels and refreshes the server estimate on quantity changes. The authenticated same-origin multipart route keeps valid photos outside the Server Action limit and bounds streamed input using the eligible line count and per-line file limits. Global transport/configuration remains unchanged.
- Submitted receipts and focused links resolve through per-order history. Cancellation uses the reference, refreshes authoritative history and retains the pending lock. My Returns provides localized account navigation, filters and pagination. Orders expose return labels, quantities and the returned filter; guest lookup displays only embedded authorized history. No staged uploads, guest mutation or COD banking in the Laravel path.
- The owner observed successful eligibility, estimate and multipart submission responses in Postman before implementation. These requests were not repeated. Local checks: TypeScript passed; changed TypeScript/TSX/test files passed ESLint; 93 tests passed in the customer, tracking, guest lookup, notifications and order filters/timeline suites. These include historical regression coverage and mocked Laravel transport tests.
- Notification links use the existing notification parser and validated order/return identity. For QA confirmation of newer events, the specific outstanding sample is one redacted populated **return received (A-13)** inbox row with its actual event type and destination fields. No backend defect observed during local checks. No speculative financial or guest commands enabled.

## Batch 03 handoff

- Storefront restored product selection, quantity controls, history cards, backend-driven tracker, submitted screen and localized money presentation where currency is available. An HTTP 408 locks submission and triggers an authoritative history read. Storefront TypeScript, changed-file ESLint and 32 focused tests passed.
- Dashboard private navigation now opens the Laravel list and detail. The owner observed a nullable estimated total, an empty customer name, a value/label status and pagination with `current_page`, `per_page` and `has_more_pages`. The list preserves missing values and follows the server's next-page flag.
- Review sends every return item. Assigned warehouse staff can receive against approved quantities with inline photo evidence. Refund preview uses line exclusions and backend amounts. Initial Tabby/Tamara execution and recording a completed external Tap refund require confirmation. Commands refresh scoped reads. An ambiguous financial response locks resubmission in the current workspace.
- Orders display the return label and compact history using the Laravel percentage representation for VAT. Existing country and session boundaries apply to the staff workflow.
- Refund retry alone awaits QA verification of the request and eligible failure state. The test list had no failed refund records. No failure was induced and no retry endpoint was exercised. COD banking, reconciliation and close-without-refund commands remain outside the documented integration.
- Dashboard TypeScript and changed-file ESLint passed. All 51 focused tests passed across Laravel return workflows, private routes and Orders detail. Local verification used mocked transport. No live return or payment mutation was executed, and no backend defect was observed. Actual settlement, staging acceptance and production builds remain Batch 04 checks.

## Batch 04 verification

Storefront passed 86 focused tests. Dashboard passed 55. Both passed TypeScript, changed-file lint and production builds. The Storefront build required process-local example URLs after the first attempt encountered a missing `SITE_URL`. Dashboard emitted a Vite chunk-size warning. Assigned-warehouse labeling and receipt evidence validation were corrected. Storefront My Returns preserves valid records if pagination boundaries are missing. Its customer-specific pagination metadata still needs staging evidence. See the [QA handoff](qa-handoff.md) for the remaining browser and provider-sandbox journey.

## Remaining manual QA

Frontend staging, browser and provider-sandbox QA is outstanding. Check normal and direct customer/staff/warehouse entry, cold receipts, guest read-only behavior, notification links, multi-warehouse pagination, returned versus cancelled orders, Arabic/English, RTL, desktop/mobile, keyboard/focus, screen-reader feedback and reduced motion. Exercise slow multipart transfer, offline/lost acknowledgement, expiry, concurrent tabs and authorized financial recovery. Record tested revisions, redacted evidence, environment and owner acceptance.

## Bug Fixing Batch 01 · Independent QA

Independent browser QA executed 46 of 227 cases (42 passed, four failed across three defects, 111 blocked, 70 untested). RF-10195-R1 advanced from requested through approved to received. Customer tracking reflected both changes in Arabic and English. Finance preview failed in that run and no settlement was performed.

| Finding | Correction and evidence |
|---|---|
| PR-QA-01 | The owner confirmed that an empty exclusions array succeeds. Dashboard now reads `data.preview` inside the return detail, uses its string payment method and currency, and separates financial lines from receipt/exclusion items. The server's exceeded-cap flag blocks confirmation. Preview alone never records payment. |
| PR-QA-02 | Storefront preserves the recorded zero, displays localized fallbacks for missing method/date and preserves backend status and tracker steps. Historical cases RF-10071-R1 and RF-10169-R1 need backend data review. The supplied response for RF-10071-R1 has refunded status, unreached received/refunded steps and null settlement method/date. |
| PR-QA-03 | Order 195 returned `in_progress` without the documented `returns[]`. Authorized staff now have a country-scoped link filtered by the actual order number when compact history is absent or empty. Supplied compact records retain their detail links. Orders VAT percentage presentation is unchanged. |

Local verification passed in both repositories (TypeScript and changed-file ESLint). Storefront passed 17 tracking tests including Arabic/English rendered historical records. Dashboard passed 15 Laravel workflow and 30 order-detail tests with mocked transport. Independent browser retesting of the deployed corrections is pending. No live refund or payment command was executed during this batch.

## Bug Fixing Batch 02 · ADV-QA-01 (J01)

The successful Expected Returns response supplies `current_page`, `per_page`, `total` and `last_page`. The Dashboard service rejected it because it required the normal Returns list’s `has_more_pages` flag. The service now preserves an explicit flag and derives it from `current_page < last_page` only for the warehouse queue when the flag is absent.

Dashboard TypeScript and changed-file ESLint passed. Five focused mocked tests passed, covering the supplied empty queue, populated pages, forward/back navigation, request failure and both explicit flag values on the normal list. Independent browser retesting of J01 through warehouse navigation is pending, including assigned warehouse employee access and country/warehouse scope.

## Targeted QA review · ADV-QA-01, D12 and Q07

- **ADV-QA-01 / J01:** Independent browser retesting passed for empty and populated queues under Super Admin. Initial navigation showed an error, followed by a successful reload and successful repeated navigation. The cause of the initial error is unconfirmed. Cumulative matrix supplied by QA: **111 PASS, 0 FAIL, 85 BLOCKED, 31 NOT TESTED** (227 total).
- **D12:** The fault-reason mapping was correct. The Submit handler checked for a photo, but acknowledgement and button readiness omitted that per-item rule. The multipart route checked attached files without requiring a photo on the corresponding line. The form now gates acknowledgement and submission on every selected line and displays a localized prompt for missing evidence. The route returns 422 for an affected line before forwarding the command. QA did not submit the invalid request, so the observation establishes nothing about Laravel’s validation.
- **Q07:** The country switcher updates the URL, and reloading `country=ae` resolves the UAE context. Normal and expected lists, detail reads and mutation invalidation use country-scoped React Query keys. Their services pass the selected code into the same HTTP client used by Orders, which sets `X-Country: AE`; the Axios interceptor preserves it. Rows come from the backend response. No frontend propagation or stale-cache defect was identified. To resolve scope, capture the redacted staging Returns GET with its actual country header and response row for ID 14, then confirm the intended Super Admin market rule with the backend owner. The country in a generated detail link alone does not establish the request header or the record’s market.
- **Verification and open gates:** Three focused Storefront tests, Storefront TypeScript and changed-file ESLint passed. Nineteen existing Dashboard country-selection, header, Orders and Returns scope tests passed locally. Retest D12 in Arabic and English with two selected items, changing the reason and removing the last required photo. Assigned warehouse receiver access and scope testing remain blocked pending an appropriate receiver account/assignment. Preserve approved RF-10167-R2 (ID 14) for that test. Payment-provider sandbox availability is unconfirmed. No live mutation was run.

## Q07 follow-up · Selected-market filtering

The owner confirmed that the selected market must filter Returns, including for Super Admin. The normal Returns list and Expected Returns queue now use the Dashboard Regions convention: resolve the selected code with `useDashboardCountryRecord`, add the Laravel record ID as `country_id` to the existing list query and send the code in `X-Country`. Both code and resolved ID participate in the list cache key. A missing directory record prevents an unfiltered request. Record-specific detail and command requests continue to use the return ID and country header.

Eight focused tests passed with mocked transport, including both pagination contracts, preservation of filters and SA→AE switches. The Axios adapter observed `X-Country: SA` with `country_id=37` and `X-Country: AE` with `country_id=82` on both endpoints; these IDs came from the test directory. Dashboard TypeScript and changed-file ESLint passed. Backend filtering and independent staging verification remain pending. Verify Super Admin results in both markets and assigned receiver access to the country directory and warehouse queue.
