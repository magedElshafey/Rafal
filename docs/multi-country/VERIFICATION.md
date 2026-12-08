# Sprint 04 verification record

2026-12-08; Node v24.19.0; dev checkpoint 3bc2895. Source code and tests remain uncommitted.

| Check | Result |
| --- | --- |
| Focused Node regression | 413/413 passed |
| Final supplemental checkout/order/cart run | 29/29 passed |
| Final cart file including zero VAT | 12/12 passed |
| ESLint | Passed, no diagnostics |
| Standalone TypeScript --noEmit | Passed |
| Production next build --webpack | Passed; mock mode off, country mode on, TypeScript complete, 95/95 static pages |
| Full Node suite | 841 passed, 73 failed out of 914 |
| Isolated checkpoint Node suite | 826 passed, 86 failed out of 912 |
| Country catalogue/commerce browser suite | All 10 scenarios have passing evidence; one targeted rerun after translation correction |
| Saudi original mobile Arabic/English purchase | Both passed, including hydration/input checks |

Counts overlap; do not add them. Full suite was run with --test-concurrency=2 --test-timeout=60000 --test-force-exit. Checkpoint comparison used git archive of HEAD in a temporary directory with the same installed dependencies, without checkout/reset/branch changes. Failures compared by case name; all current failures reproduced at baseline. The two extra current cases at full-suite time were banner-mutation and zero-VAT/KWD summary coverage additions; the final separate cart test was added afterward.

Per-test Playwright statuses were captured with a temporary reporter because Windows web-server teardown can hang. Process interruption after recorded test completion is not reported as a clean runner exit. Earlier failed runs are retained in local evidence.

## Resolved checkpoint failures

- guest apply, GET persistence and removal use exclusive server identity and JSON
- customer apply, GET persistence and removal use exclusive server identity and JSON
- returned guest token uses established secure cookie persistence; customer never overwrites guest cookie
- safe code errors are retained, HTML/internal errors excluded, 403 is not expired authentication
- malformed success and server failure do not retry or leak private response data
- private route metadata is server validated; ordinary guest Cart reads remain unchanged
- Cart read supplies the configured quantity limit and isolates settings failure
- Guest requests cannot fall back to authenticated or tokenless identity on either private route
- guest real Quote route/transport preserves identity and multipart serialization
- customer real Quote route/transport preserves identity and multipart serialization
- upstream 409 crosses private route and browser boundary without leaking internal errors or retrying
- PDP Add uses the coordinator lock in eligibility and the mutation handler
- Checkout Place is guarded without coupling quote or destination to Browsing City

## Remaining baseline failure inventory

These existing failures remain an explicit validation limitation; no assertion was removed to make the full suite green. They include older runtime stubs, pre-regional route expectations and source/layout snapshots. Prioritize harness migration separately and reassess any implementation defect uncovered.

- success submits once with server identity and invalidates the Join route
- guest, expired session, closed, existing application and missing terms never POST
- rejected applications can be submitted again after fresh server checks
- changed selected terms require renewed reading and consent
- 422 exposes only safe allowlisted field messages
- 401 has distinct feedback and never replays POST
- 403 has distinct feedback and never replays POST
- 409 has distinct feedback and never replays POST
- 429 has distinct feedback and never replays POST
- uncertain outcome reconciles with GET; failed recovery keeps submission locked
- an empty recovery GET is still an uncertain submission snapshot, never a POST retry
- affiliate adapters use isolated bearer identity, locale headers, no-store reads, and no mutation retries
- login stores only the independent HttpOnly Affiliate cookie and never returns the token
- invalid credentials and rate limits are distinct and never create a session
- password and terms actions re-authorize with /me and follow backend next_step
- changed, missing and unavailable Affiliate Terms require review without a consent POST
- explicit consent is required and a 401 clears only the Affiliate cookie
- logout handles documented success envelope and clears only the Affiliate cookie
- logout handles unsuccessful 200 and clears only the Affiliate cookie
- logout handles HTTP failure and clears only the Affiliate cookie
- logout handles malformed envelope and clears only the Affiliate cookie
- logout handles undocumented 204 and clears only the Affiliate cookie
- suspended Affiliates remain authenticated and preserve the backend banner
- a delayed invalid-session login page leaves a newer Affiliate session intact
- ar: rendered login and password forms use native POST only
- en: rendered login and password forms use native POST only
- dashboard periods send exact GET queries and preserve authoritative financial strings
- invalid, reversed, incomplete and repeated custom dates never reach dashboard API
- ar: code renders the exact backend message and only active codes offer sharing
- ar: orders use backend pagination, show signed adjustments, exclude customer data and render responsive cards
- en: code renders the exact backend message and only active codes offer sharing
- en: orders use backend pagination, show signed adjustments, exclude customer data and render responsive cards
- each panel route gates unauthenticated and onboarding sessions before reading data
- panel 401 opens sign-in, 403 redirects only for recognized onboarding steps
- an authenticated payout POST sends only the approved fields and confirms only HTTP 201 pending
- authorization, onboarding, pending requests and eligibility prevent payout POST
- mutation 401, onboarding 403, 409 and 422 produce safe distinct outcomes
- uncertain payout results never replay POST and reconcile against fresh history
- ar: payout page renders empty and historical states with a blank full IBAN field
- en: payout page renders empty and historical states with a blank full IBAN field
- public BFF uses one multipart Laravel POST, exact fields and locale, no identity
- BFF validates locale, JSON, types, and all fields before upstream submission
- malformed/negative success envelopes and empty 2xx fail closed
- rate, network, 422 and service failures are safe, private, and never retried
- backend adapters enforce current locale on actual fetch headers for all methods and HeadersInit forms
- new Guest Add, subsequent Add, and Gift-created Cart reconcile without exposing credentials
- Gift writes retain the safety gate when an existing Cart projection outlives its Guest cookie
- Guest Checkout and Clear remove old results and allow a freshly created Cart
- concurrent first Adds in two tabs stay blocked until both cookie writes settle in either order
- pending first Add overlapping Clear or Checkout cannot publish the earlier Cart
- line changes cannot create a Guest token; ordinary quantity changes keep the generation and recommendations
- null product limit + stock 100 -> 100
- missing product limit + stock 100 -> 100
- product limit 5 + stock 100 -> 5
- product limit 20 + stock 3 -> 3
- product limit 0 + stock 100 -> purchasing blocked
- product limit 10 + stock 0 -> out of stock
- missing selected warehouse stock -> unavailable
- empty warehouse stocks -> unavailable
- cart holds 3 across lines with limit 5 -> only 2 additional units; exhaustion blocks Add
- switching variants recalculates stock and held quantities before Add
- switching warehouses clamps an existing quantity and blocks unavailable stock
- tests/pdp-variant-availability.test.mjs
- viewer is opt-in; default dialog and bottom sheet retain their chrome and motion modes
- Product 33 composes metadata, PDP, selector and purchase; only stocked variant 54 can submit
- PDP robustness matrix renders supported empty, Unicode, attributed and personalized products
- PDP fails closed for unavailable language metadata and honors the supported API subset
- one malformed duplicate ID cannot expose its otherwise valid sibling
- ambiguous combinations block only their own IDs; a unique combination remains purchasable
- optional countdown dates and nullable discount metadata never crash rendering
- many-review UI reuses the canonical deferred RTL-aware carousel with responsive slides
- PDP inserts one independent recommendation Suspense after reviews without awaiting its read
- private route rejects invalid locale, returns no-store data, and hides contract/backend failures

## Evidence and manual acceptance

Local logs and machine-readable comparison are retained under test-results/sprint04-evidence (ignored by Git). Browser captures were reviewed for UAE desktop checkout and Saudi Arabic mobile personalization; broader generated capture coverage is described in IMPLEMENTATION. This does not replace deferred real-device, payment/Odoo or design acceptance in MANUAL_QA.
