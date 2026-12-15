# EPIC-12 storefront review checkpoint

## Final storefront UX refinement — 2026-12-15

On the `dev` baseline `1485eaa`, Products and Category now preserve decimal price strings through the URL and API. Applying a range creates a history entry. Invalid ranges can be cleared directly, and filtered empty states can clear listing filters while retaining market, search and sort.

Cart quantity rejections appear at the affected line. Checkout shows a neutral payment hint only when discovery offers a selectable method and all other Place requirements are met. Mobile navigation, engraving counters and order metadata use higher-contrast tokens. Empty city directories and directory errors have wrapping text associated with the select.

Verification: 304 focused regressions plus 9 active-country and guest-cart checks passed, as did TypeScript, changed-file ESLint and the webpack production build. The local Playwright fixture did not become ready within its 180-second startup budget. The Arabic/English 360, 390, 768 and 1440 px browser matrix, keyboard/touch interactions and screen-reader announcements remain manual QA items. No real orders or payments were created.

## Final QA delivery: RAF-779, RAF-780 and payment discovery

Sanitized API evidence supplied for this batch: suspending an Affiliate changed GET `/cart` coupon `ALI50` from an applied 10% / 11.10 discount to `{code, applied:false, reason:"Coupon not found."}` with no discount metadata. Checkout Quote returned 409, `Order total was updated, please review.`, and updated totals; a subsequent Cart read had `coupon:null`. Guest self-referral Quote succeeded, but Place returned 409, `You cannot use your own code.`, with updated totals; subsequent Cart had `coupon:null` and `affiliate_discount:"0.00"`. The supplied shipping-inclusive Checkout total changed from SAR 132.14 to 144.90; refreshed Cart without shipping had amount due 127.65. No live mutations were performed in this patch.

Final QA correction: an unapplied invalid coupon is now informational because Cart totals are already authoritative. The confirmed Quote 409 triggers one bounded fresh Quote read and presents the updated total notice; other failures remain errors. Place 409 with validated `errors.totals` carries the actual backend message through the private boundary for display in any language, refreshes Quote and requires explicit reconfirmation under the documented no-order guarantee. Invalid or missing totals leave the uncertain-order lock intact. The exact Arabic upstream self-referral message has not been captured, so no affiliate-specific classification is inferred from language or status alone.

GET `/checkout/payment-methods` advertised card, Apple Pay, bank transfer, TAP, Tabby and Tamara. Tabby and Tamara supplied the same BNPL availability, range and installment shape; the discovery response's installment amount was null. Checkout Quote supplied installment amounts. Bank transfer remains excluded from the storefront. Provider availability, eligibility and financial totals remain backend owned. A live Tamara hosted return URL and order completion still need authorized QA; the frontend accepts only HTTPS Tamara-domain hosted handoffs plus the existing TAP and Tabby hosts.

## Final QA handover, 2026-12-15

| Area | Status | Evidence / remaining work |
| --- | --- | --- |
| Multi-country frontend | IMPLEMENTED | Country-aware routes, Cart identity, Checkout context and safeguards remain intact; 16 focused country/guest-cart tests passed. AE/KW delivery-city checkout is BLOCKED on backend location provisioning. |
| RAF-779 | VERIFIED for QA | Inactive Affiliate coupon is removed from discount presentation; authoritative Cart totals and a quiet notice appear without manual retry. Recoverable Quote 409 with validated totals gets one fresh read independent of backend message language. Product owner accepted the Cart and Checkout recovery manually. |
| RAF-780 | VERIFIED for QA | Place 409 with validated `errors.totals` displays the backend message, reconciles Quote and requires an explicit second customer action. The existing confirmed backend contract guarantees no order was created on Place HTTP 409; invalid/missing totals, transport and other ambiguous outcomes remain locked. Product owner accepted self-referral recovery manually. |
| Payment discovery / Tamara | VERIFIED for QA | Backend-advertised methods and Tamara selection passed reported manual smoke; hosted handoff, Tabby and Guest verification have fixture regression coverage. Live Tamara payment completion and return remain DEFERRED to authorized deployed QA. |
| Automated gate | VERIFIED | 273/273 affected Cart, coupon, Quote, Place, payment and result tests plus 16/16 country/guest-cart tests passed. TypeScript, changed-file ESLint, staged and unstaged `git diff --check`, and `next build --webpack` passed. Counts are separate runs. |

Backend/deployed dependencies: retain the documented Place 409 no-order guarantee; provide eligible AE/KW delivery cities and real provider handoff outcomes for end-to-end verification. Exact Arabic self-referral upstream text was not captured, but the frontend presents the returned message without language matching. Deployed QA still needs authenticated and Guest affiliate rejection/reconfirmation, unavailable or changed coupon totals, country-specific Cart/Checkout, Tamara/Tabby return and payment reconciliation, and network/uncertain-order safeguards. No live order or payment was created in this handover.

## QA-12 personalization VAT

Live Postman verification for AE product 51, variant 77, city 35, quantity one showed a VAT-exclusive public `personalization_fee` of AED 7.25. The cart added the same `personalization_total` to an AED 80.00 subtotal, giving a taxable amount of 87.25. At 5% VAT, tax was 4.36 and both total and amount due were 91.61, with no other charges or discounts. PDP and Quick Add therefore display AED 7.61 per unit. Laravel owns payable amounts.

User Stories v0.2 BR-05 describes VAT-inclusive dashboard configuration. This runtime evidence establishes the public response behavior for the verified case. Dashboard input semantics and alignment with BR-05 remain unresolved.

## Targeted UX sprint

Started from clean `dev` at `1b0dbdf`. Changes remain local.

- **SF-01.** The price editor displayed an error but committed reversed bounds through its blur and timer handlers. Product and category listings now validate both drafts before Apply or Enter. Clear removes only the price bounds. A malformed or reversed range in an incoming URL is ignored for the catalogue request and remains visible for correction in the editor. Other filters stay applied. Zero, one-sided bounds and KWD fractions are preserved.
- **SF-02.** Linked banners now announce a localized product or category destination using the supplied title where meaningful. Category and department images beside a visible category name are decorative. The storefront's first keyboard link skips to and focuses the main landmark.
- **SF-03.** Under English SA and KW headers, Laravel returned Arabic values in both language fields of Why Rafal. For example, the English title was “التوسع”. Category names included “قسم جديد1” alongside English names such as “Gifts”. The home adapter selects the requested language for Why Rafal and uses Laravel's category name. English editorial content remains a backend dependency.
- **SF-05.** Previously the home notice treated a missing selection as a request to choose a city, even after a successful empty directory read. The notice and picker now use the same country/language city query. An empty directory permits browsing and offers market selection. A failed read offers retry. Country authorization, cart-switch confirmation and purchase eligibility retain their existing checks.
- **Responsive.** Local production Chromium covered 360, 390, 768 and 1440 CSS pixels in Arabic RTL and English LTR for the picker, price filters, listing, PDP, cart and checkout. The document width matched each viewport. Populated guest cart and checkout layouts also passed at all eight width/language combinations. The disposable line was cleared after testing.
- **Verification.** Chromium confirmed invalid URL recovery, retained applied bounds after an invalid edit, keyboard skip focus, KWD fractions, Kuwait country-only confirmation and failed-directory retry. Four focused tests, changed-file ESLint, whitespace verification and one webpack production build passed, including TypeScript and 95 prerenders. The final department image alt-text adjustment followed that build and passed a separate Chromium accessible-name check in both languages.

### Manual QA Needed

On the next deployment, repeat the mobile price-range correction and Kuwait country-only flow on the designated alias, and spot-check skip-link and banner announcements with a screen reader.

## Round 03 deployed QA

The designated alias served `dev` commit `9e4208345f1805decd8dffc5841f64960ed329b4` on Vercel deployment `dpl_D6LVo3r7mGhuH9PTrWJ98jVKiLxi`. Local HEAD matched, with no staged or working-tree changes at the start. The provider hotfix and Round 02 corrections are in this revision.

**BUG-09 — Could not reproduce on this deployment.** In English with Jeddah selected, a fresh Chromium guest and the authorized QA customer after normal sign-out both started with an empty cart. Each added Abigail Whitehead and the rosary (size 33, English temporary engraving), increased the plain line to two, and retained both lines on navigation. Each obtained a fulfillable SAR quote with two shipping options and zero unavailable lines. The one-time synthetic address was used for quoting only. Both comparison carts were cleared and verified empty. No order or payment was initiated. The QA browser was left signed out.

| Operation | Sanitized evidence |
| --- | --- |
| Public Laravel, SA / en | `GET /api/v1/cart?city_id=5` → 200, empty. `POST /api/v1/cart/items` with `{product_variant_id:68,city_id:5,quantity:1}` → 201. Variant 4 with the same city/quantity plus `personalization_language:"en"` and temporary text → 201. Both responses reported success, SA and SAR, contained a guest token and passed the existing parser. Token values were omitted. |
| Quantity | `PATCH /api/v1/cart/items/{line}` with quantity 2 and city 5 → 200 for the plain product. Trying two of size 33 returned 422 with a one-unit stock limit. This is a separate stock constraint. |
| Deployed browser | Both PDP Server Action POSTs succeeded. `GET /api/cart?locale=en-SA&cityId=5` returned 200 with line counts 0 → 1 → 2. `POST /api/checkout/quote?locale=en-SA` returned 200 before and after selecting shipping. The final cart read returned zero lines after cleanup. |

The original generic failure remains unassigned. A failing cart read or Server Action trace from the affected session would distinguish upstream rejection, parsing and session persistence. Two preliminary anonymous diagnostic carts (one direct API cart and one first-pass browser cart) lost their session handles before cleanup. Their deletion could not be verified. These are separate from the two cleared comparison carts.

**BUG-10 — Parsing compatibility implemented locally; browser verification pending.** The authorized synthetic browser rendered the account profile and shared addresses. The Orders document returned 200 with its temporary error for page 1 and for cancelled, completed and in-progress filters. Page 999 rendered the legitimate empty state. Correlation IDs for page 1 and page 999 were `fra1::iad1::8m4dm-1797170747365-7713093b8449` and `fra1::iad1::zrnv7-1797170748462-e9dad15d4065`. The application requests `GET /api/v1/orders?page=1` with server-side Bearer authorization, `X-Country: SA` and `X-Locale: en`. The page catches read/validation exceptions and renders the same error. A separate direct Laravel request using ordinary browser authentication returned 401; that is not the status of the application's authenticated request.

The approved guide specifies decimal strings and the order's own currency object. A direct authenticated Laravel sample instead returned `currency: "SAR"` for populated list rows; the existing list parser rejected `response.data[0].currency`. The approved BUG-10 decision accepts both formats inside Orders: supported string codes receive Intl-derived decimals and a code display symbol; object metadata retains strict shared validation. List and details normalization keep historical amounts as decimal strings and do not consult the active market. The supplied sanitized row passes when normalized. Read-only browser verification of populated orders, filters, pagination and details remains outstanding because the browser access host was unavailable in this session. Focused Orders list tests passed (29/29); guest tracking and loyalty passed (27/27). The existing cancellation UI country-visibility assertion fails independently of this parser change (one of four cancellation tests); no cancellation code was changed. TypeScript, changed-file ESLint and `git diff --check` passed.

**BUG-12 — Corrected.** The authenticated UAE address book displayed “Delivery available”. The shared address card rendered that badge directly from `address.is_serviceable`, with no comparison to the selected store. The integration guide assigns destination validation to checkout. Removed the delivery badge and its copy from the shared address card. The card still shows the saved city and region, and checkout retains its existing eligibility checks.

Four focused regression tests passed, including the address-card render with both serviceability values. Three additional local Orders envelope/currency checks passed. Changed-file ESLint and the production webpack build passed, including TypeScript and 95 prerenders. After deployment, check the same Saudi address in the authenticated UAE address book and confirm checkout continues to validate the destination.

## Round 02 deployed QA

The test alias served `dev` at `1560172d3bb44b72d597262c90601f8d28680530` (Vercel deployment `dpl_7eZPM9MtqxfWYex8Lid5yGX1RYrv`). The local working tree was clean at the same revision.

- **BUG-04.** With `X-Country: AE` or `KW`, `X-Locale: en`, `Accept-Language: en` and no city, Laravel returned banner 21 in the `men` slot of `GET /home`. Its title was “Luxury Handcrafted Rosary” and its `product_slug` was `boks-hdy-fakhr`. The deployed links preserved their respective country prefixes. `GET /products/boks-hdy-fakhr` returned 404 in both markets with only `success` and `message` (“Product not found”). Neither country's regions supplied an active city for a city-scoped comparison. Under SA, the same PDP returned 200 both without a city and with `city_id=1`, with product ID 3 and SAR variant prices of 575.00 and 860.20. The home catalogue also returned this slug in its Saudi product sections with city 1. AE/KW supplied no PDP price, stock or eligibility evidence.
- **Frontend disposition.** The localized PDP 404 now explains that the product is unavailable in this store and links to that store's catalogue. The banner target and HTTP not-found handling follow Laravel. Backend/content owners must reconcile the published product destination with the market catalogue. No per-banner detail requests, foreign prices or inferred eligibility.
- **BUG-08.** The storefront dialogs received localized region names but defaulted to the city name for each option. The store picker and legacy location picker now pass checkout's existing duplicate-name label formatter. Searchable labels and native option text include the region for ambiguous names. The selected value remains the canonical city ID.
- **Verification.** Five focused tests passed. Changed-file ESLint and the production webpack build passed, including TypeScript and 95 prerenders. In Chromium against the local production build and public Laravel API, the banner opened the store-specific unavailable state in AE and KW, with a link back to the correct catalogue. The Saudi banner opened the product. In both Arabic and English the picker distinguished Riyadh IDs 1 and 14 by region, and selection of ID 14 survived a reload. AE/KW delivery validation still requires eligible products and test cities.

Updated 2026-12-13. Branch `dev` started clean at `287f2a5e1da983df9d3b5b14d6aadae57cfc3638`. All changes since that commit belong to this implementation. The Laravel integration guide v1.0 remains authoritative.

## Final senior review, 2026-12-13

- The ISO registry supplies URL spellings. The layout resolves the active Laravel country and language before rendering. SA, AE and KW retain their prefixes. Static params enumerate the two Saudi locales. The repository has no sitemap generator. Shared metadata now emits hreflang links for directory-supported languages and retains the route canonical.
- Both transport adapters validate explicit country overrides before the directory shortcut or preflight. The outgoing headers use the validated route country and language. React request caching shares server directory reads within a render. Concurrent browser preflights share a promise, and subsequent requests check availability again.
- Authentication preserves verified international identities across switches. New delivery, guest checkout and gift numbers require the destination dial code supplied by the directory, with the existing Saudi default for legacy routes. Laravel remains authoritative for national validity and city eligibility.
- The product parser excludes explicit false sellability in both legacy and country-priced responses. Explicit true and omitted flags still require positive warehouse stock. Country price alone cannot enable purchase. PDP and Quick Add use existing warehouse availability checks.
- Production startup has no fixture-server dependency. Regression tests still consume the isolated fixture server. The existing cleanup manifest identifies historical documentation and fixture archive candidates for owner review.
- Final verification covered 120 distinct tests across seven affected suites. Four address harness cases passed on targeted rerun after supplying the new dial-code dependency. TypeScript passed once, changed-file ESLint and whitespace checks passed. The earlier webpack build generated 95 pages. This correction did not change routing registration, static params or build configuration.
- Release evidence still needed includes AE/KW delivery regions, authenticated commerce smoke and device-level QA. No live mutations were performed.

| Phase | Status | Evidence and remaining work |
| --- | --- | --- |
| 00 Repository | VERIFIED | Local HTTPS origin and dev HEAD matched. No staged or pre-existing work. |
| 01 Cart and checkout | VERIFIED | Focused guest identity, country confirmation, quote, Place, payment and uncertainty regressions passed with mocked transport. Authenticated smoke is pending. |
| 02 Country directory and routing | IMPLEMENTED | Active-country directory drives selection, language and phone metadata. Existing country-language URLs now cover Kuwait and other ISO regions. Unsupported country/language combinations fail the country guard. |
| 03 Currency, catalogue, location, phone | IMPLEMENTED | Country-specific settings, selected-city quick add, PDP location resolution, international phone presentation and decimal filters updated. Catalogue cards, search, variant and personalization prices preserve original display strings and backend currency precision/symbol. Product currency alone no longer marks a variant in stock. Empty location results and failed requests remain distinct. |
| 04 Account and orders | IMPLEMENTED | Historical list, line and summary formatting use order currency. Shared address ownership and checkout city validation preserved. Removed unsupported country-filter controls. |
| 05 Loyalty | IMPLEMENTED | Account navigation and home banner support non-SA stores. Summary uses authoritative decimal strings and wallet metadata. |
| 06 Affiliates | IMPLEMENTED | Per-wallet and commission currency formatting, international IBAN labels and validation, country-scoped threshold and exact payout amounts. Omit optional country_id for the current X-Country wallet. |
| 07 Functional verification | VERIFIED | Public read evidence below. The initial 263 focused tests passed. Recovery found stale fixture contracts and cart hook stubs in catalogue tests; corrected fixtures exercise actual currency metadata and stocked variants. Authenticated and browser evidence outstanding. |
| 08 Picker | IMPLEMENTED | Compact country rows, flags, currency codes, keyboard controls and explicit cart-clear confirmation. An active store with an empty city directory allows browsing with no city. |
| 09 Cleanup | IMPLEMENTED | Removed the dead mock order reader/data, unsupported order-country reader and mock GeoIP suggestion. Fixture server remains referenced by return and E2E tests. Production rejects mock mode. The separate mock uses a historical contract and is unsuitable for multi-country release sign-off. |
| 10 Consolidated verification | VERIFIED | TypeScript, changed-file ESLint, git diff --check and the final webpack production build passed (95 static pages). 263 original focused tests passed. Final affected checks passed 41/41, plus 4/4 directory tests. These counts overlap. |

Public GETs on 2026-12-13 returned SA/SAR/2, AE/AED/2 and KW/KWD/3 from the active directory, with +966, +971 and +965 respectively. All three supported ar/en. Settings country and catalogue currency matched each requested country. Regions returned 14 Saudi regions and zero UAE/Kuwait regions. Delivery-city checkout for AE/KW is **BLOCKED** on location provisioning. No authenticated operations or commerce mutations were executed. KWD loyalty checkout, non-SA gateways and additional-country Odoo pricing remain externally unverified.

### Recovery and verification

Build recovery used Node v24.19.0 and the documented public SITE_URL and API URLs in the process environment. The initial build stopped on missing SITE_URL. The final build passed after correcting a catalogue formatter typing error. Browser interaction and authenticated end-to-end tests remain outstanding. See the external engineering report, command list, cleanup manifest and ten-group smoke checklist.

## Historical checkpoint from December 12

The following evidence predates the three-country directory observed above.

# EPIC-12 real backend integration status

Updated 2026-12-12. Approved authority: `references/MULTI_COUNTRY_INTEGRATION_GUIDE.pdf` v1.0 for wire contracts and business behavior. Historical handoff and User Stories differences are superseded.

## S01 targeted correction

- Checkout Place uses the freshly revalidated quote's exact `expected_total`; optional Loyalty does not block points-off checkout. Upstream HTTP 409 remains an uncertain order outcome, while private preflight failures alone permit a deliberate retry.
- A single guest token is shared across country routes. Clear and merge remove both the shared cookie and obsolete country cookies. A switch reads the cart's actual country and requires explicit confirmation before clearing populated items; direct cart conflicts do not render another country's cart.
- Cart and checkout display formatting retains the backend decimal strings, supports three-decimal currency display, and reconciles VAT display rounding at the currency's precision.
- S01 focused cart, checkout, guest-token, and switch tests pass; TypeScript passes. No browser run or production build was performed for S01.
- AE/KW remain inactive; no live country checkout claim. Authenticated cart/Place mutations remain unverified without authorized test credentials.

## Implemented in this storefront checkpoint

- Shared Laravel adapter sends `X-Country` and `X-Locale` on every request with a store route; country-scoped reads are uncached. Local `.env.local` has multi-country enabled and mock mode disabled.
- Public country directory accepts the live localized name, currency object, `locales` and `is_default`; inactive AE/KW routes redirect instead of rendering SA fallback. City selection uses country-filtered `/regions` response.
- Public settings accepts country-scoped decimal strings and currency object; product catalogue/home/wishlist parsers accept currency objects without invented `country_code`. Product rows are checked against the active directory currency.
- Cart parser accepts `country_code` and currency object and rejects a mismatched country/currency. Country switch prompts before clearing a populated source cart and clears it through Laravel only after confirmation.
- Checkout placement carries the exact `expected_total` string from the current quote. Saved checkout addresses are filtered by the active country's city IDs and address writes no longer send the proposed `country_code`. Historical order display reads each order's currency object. The unsupported order-country endpoint/filter is no longer called; existing order actions follow backend capability and authorization fields.
- Loyalty summary reads `value` and wallet currency rather than the deprecated `value_sar` alias. Checkout no longer blocks non-SA redemption solely because of store code.
- Affiliate dashboard, commission rows and payout consumers now read currency objects, with payout validation using the wallet's decimal precision and international IBAN shape. Country mismatch is rejected on wallet reads.
- Public offers now parse coupon currency objects and decimal strings; fixed coupons preserve string precision and coupon display uses the currency's decimal count. Cart coupon options reject mismatched currency.
- Categories now consume Laravel's unpaginated `/categories` array without relying on the mock pagination fields. Shared About and legal-page reads remain on their documented public endpoints.
- All API adapters preflight non-SA requests against the active public directory. Live AE/KW headers were observed to resolve to SA settings and regions, confirming the need for the guard.

## Remaining frontend integration

- Audit remaining monetary DTOs and rendering paths (shipping, checkout result, historical order variants) for currency objects and 2/3 decimal precision.
- Validate `meta.guest_cart_discarded` feedback with authenticated test accounts; the parser and localized toast are implemented.
- Validate affiliate wallet/payout response shapes with authorized affiliate test data, including wallets across countries and three-decimal payout input.
- Review other active proposed-contract assumptions and migrate historical affiliate test fixtures to the approved DTOs. Checkout-loyalty fixtures now include Place `expected_total` and pass.

## Confirmed backend limitations and unavailable endpoints

- The public `/countries` response currently lists SA only; AE and KW are inactive. Their shopper flows cannot be live exercised.
- Orders have currency but no `country_code`; `/orders/countries` and country filter are not supported. Existing cancellation, return and review actions remain subject to backend capability and authorization.
- One cart exists per customer/token. Country switching clears populated cart after confirmation; separate country cart restoration is unavailable.
- Addresses are shared. Backend validates city country at checkout; client filtering cannot act as authorization.
- About/contact details are shared; legal pages can fall back to all-country content. Announcement, translated banner artwork, product SEO, translation report, content copy, launch checklist and GeoIP endpoints are unavailable.
- Dashboard country CRUD, manual country pricing, scoped content write screens, loyalty settings, and affiliate settings are owned by the separate `rafal-dashboard-v2` repository, outside this storefront workspace.

## Verification evidence

- Actual read-only `https://api.rafal.shop/api/v1` requests on 2026-12-12: `/countries` returned active SA with `{code,symbol,decimals}` currency; `/settings/public` returned `country:"SA"`, string money and currency object; `/regions` and `/regions/1/cities` returned the documented city DTOs; `/products?per_page=1` returned a currency object and no `country_code`; `/home` returned the documented country projection; anonymous `/cart` returned `country_code:"SA"`, currency object and `totals.currency:"SAR"`. `/shipping-methods` returned no-separator decimal prices and currency objects; `/offers` returned coupon decimal strings and currency objects; `/categories` returned an unpaginated array, and `/blog`, `/about-us`, and `/pages/privacy-policy` returned content. Repeating `/countries`, `/settings/public` and `/regions` with AE and KW headers still returned SA data.
- No authenticated, OTP, cart mutation, placement or payment requests were made. No authorized test account was supplied.
- Prior checkpoint: TypeScript and ESLint passed (two pre-existing warnings in `docs/features/partial-returns/backend-handoff/tools/validate.mjs`); 58 focused tests and `next build --webpack` passed. The default Turbopack build failed because its CSS worker spawned the inactive local Node shim. Earlier affiliate fixture tests still require the approved DTOs. S01 validation is recorded above.

## Changed-file summary

Transport and shared currency parser; country directory/location preference; public settings; product/home/wishlist; cart; checkout Place; orders; loyalty; localized switch copy; multi-country documentation.

### Manual QA Needed

Deferred until integration is complete: SA/AE mobile and desktop, RTL/LTR, keyboard and touch country picker, reduced motion, slow network and 409 cart states, checkout/payment uncertainty, and performance.
