# EPIC-12 implementation and Sprint 04 engineering review

Reviewed 2026-12-08. Work continues on dev from 3bc28956dda30ccdb6cff70ad4ecca564629437e, verified against remote dev with read-only ls-remote. Pre-EPIC-12 baseline 4043426 exists. No historical patch was reapplied, branch created, reset, commit, push, merge or deploy performed.

## Findings and fixes

| Finding | Resolution |
| --- | --- |
| Explicit UAE number could switch to Saudi code while a digit was deleted | Preserve explicit prefix independently of complete-number validity; normalize pasted complete numbers before composing a calling code. Verified read-only phone unchanged. |
| UAE signed-in checkout lacked required loyalty explanation | Reuse CheckoutSummary loyalty slot for translated Saudi-only notice. Redemption remains backend-rejected. |
| Shared wishlist used generic unavailable copy | Show translated active-country label; unavailable offers still have no price/purchase action. |
| Zero-rate cart and checkout still displayed VAT rows | Suppress zero-rate rows; retain backend total/amount_due and normal currency precision. Added KWD three-decimal rendered-summary regression. |
| Historical UAE detail could expose unsupported actions from permissive capabilities | Gate operations by both active route and historical order country; retain legacy Saudi behavior. |
| Shared product-detail mock required country although Dashboard service can omit it | Permit assigned-staff shared read without country; reject explicit unauthorized country. |
| Banner naming differed across apps | Preserve Dashboard image_en_url and public image_url_en; map at public projection. Minimal title/active/English-art removal mutation tested across countries. |
| Saved gift destination was omitted when rebuilding mock assortment on GET | Use persisted recipient city when no new recipient destination is supplied. |
| Linked Hero image emitted invalid parent position warning | Add relative positioning to existing full-size link; dimensions, tokens and composition unchanged. |
| Eleven affiliate/recommendation tests used pre-regional locale/cookie contracts | Migrate route/action input locales and scoped guest cookie in harnesses; keep transport/security assertions. All 41 cases passed. |
| Two city-lock checks assumed guard must be the first expression | Match the current conjunction while still requiring city lock and handler guard. Nine cases passed. |
| Old catalogue E2E still expected gated UAE checkout/no offers/no cart requests | Assert enabled checkout, AED structured offers and AE-scoped cart reads. English Home fixture count includes Saudi loyalty banner. |

## Architecture and isolation review

The root QueryProvider remains keyed by country and customer identity, not tokens. Its QueryClient is owned per mounted provider and old queries/mutation callbacks cannot write into the new provider cache. This is proportionate to the existing cache architecture; replacing it with a new state mechanism is unwarranted. Same-account country switches retain the shared HttpOnly auth identity. Browser/private transport still resolves credentials server-side, and mutation inputs capture their country rather than changing an in-flight operation's country. Guest cart cookies and checkout cleanup remain country-specific with legacy Saudi migration. Backend must validate every token, city/address/cart ownership and country status.

useSyncExternalStore hydration readiness remains in place. No useEffect hydration workaround, delayed personalization input or arbitrary waiting was added. Checkout still requires current quote, eligible destination/shipping/payment selection and non-pending mutations; uncertain placement remains locked and no mutation retries were added. Amounts and historical currency are backend-authoritative. Future currencies have display support but no unapproved routes.

## Design Preservation

Reviewed source differences against 4043426 for shell/mobile controls, Home/cards, auth, cart/drawer, checkout/coupons/summary, addresses and history. Home section ordering and base layout remain shared; country projections explain missing/extra content. Necessary differences are country/city selection, calling codes, historical-country filter, country-unavailable messages, UAE payment/loyalty controls and unsupported-feature gates. No global CSS/token/spacing/typography redesign. NativeSelect is the documented default; no approved equivalent generic custom select was found, so it was retained. Hero's positioning correction is local and has no dimension change.

Representative browser captures cover 1440px desktop and 390px mobile, Arabic RTL/English LTR, all four Home routes, UAE PDP/unavailable state, checkout, history and verified phone. These are engineering visual checks, not pixel-diff certification against an executed old checkout. Exact real-device/commercial-content acceptance remains deferred in MANUAL_QA.

## Single local mock

Run node scripts/storefront-mock.mjs (loopback default port 3111); point API_BASE_URL and NEXT_PUBLIC_API_BASE_URL at it, with RAFAL_MULTI_COUNTRY=1 and RAFAL_MULTI_COUNTRY_MOCK=1 only in development. Production rejects mock mode. Synthetic phone/OTP fixtures are documented in scripts/mock-customer.mjs and used only by tests; no real provider is contacted. All mutations reset on restart. Dashboard may use VITE_API_BASE_URL=http://127.0.0.1:3111.

Existing switches: RAFAL_MOCK_UAE_STATUS=live|draft|paused, RAFAL_MOCK_UAE_ZERO_VAT=1, RAFAL_MOCK_CHECKOUT_RESULT=failed|cancelled. Default successful fixture order is synthetic, not a live payment. Lifecycle, eligibility, price/sale, identity, country carts/merge, addresses, wishlist, checkout/history and one banner mutation share the same process. Nonessential missing dashboard endpoints, uploads, scheduling, copy workflows, real OTP/Odoo/payment/analytics and persisted backend storage are deferred. Mock behavior is not a production specification.

## Verification

- Focused final Node run: 413/413 passed (auth, country mock/localization, checkout/payment/VAT, affiliate/cart lifecycle, historical order operations and city guards).
- Final ESLint passed; production build with mock mode disabled and country mode enabled passed, including TypeScript and 95 generated pages. Standalone TypeScript also rerun.
- Full bounded Node suite: 914 cases, 841 passed / 73 failed. Isolated committed checkpoint: 912 cases, 826 passed / 86 failed. All 73 current failure names also fail at the checkpoint; no newly failing case. Thirteen previously failing cases corrected (11 locale/cookie harness cases plus two guard assertions). This is not an all-green full-suite claim.
- Final targeted regression after cart VAT update: 29 checkout/order/cart cases passed; the cart file with the added zero-VAT test passed 12/12. These overlap the focused/full runs and must not be summed as unique tests.
- Country catalogue/commerce browser scenarios: nine passed in the final ten-case run; after correcting translation scope, the one remaining wishlist/history/loyalty scenario passed its targeted rerun. All ten have passing per-test evidence. Original Saudi Arabic/English mobile final-refinement cases both passed. Windows server teardown required interruption after per-test results; no clean runner-shutdown claim.
- Build setup initially included the temporary baseline snapshot in TypeScript discovery. Snapshot moved outside workspace; dependency files disturbed through its junction were restored and byte-compared before final successful build. No package manifest/lockfile change.
- See VERIFICATION.md for exact failure inventory and evidence. Manual QA remains deferred.

## Backend and approval dependencies

See the rewritten BACKEND_HANDOFF for endpoint-level consumer shapes, ownership, errors, examples and approval decisions. Outstanding: GeoIP/account preferences, shared consent/global deletion, country price/Odoo contracts, real merchant routing/idempotency/callbacks, exact worked-example money, CMS publishing and shared blog/contact admission. No new architectural decision was silently implemented. All 76 story criteria are classified in TRACEABILITY.

### Manual QA Needed

Deferred by user instruction: follow the exact prioritized journeys in MANUAL_QA.md. In particular, real-device Saudi input/hydration, slow cross-country/session transitions, staging payments/OTP/Odoo, permission-negative Dashboard flows, content publication and shared consent/deletion still need acceptance. Engineering test success does not imply production readiness or authorization to deploy.
