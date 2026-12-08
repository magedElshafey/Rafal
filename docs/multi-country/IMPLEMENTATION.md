# Multi-country storefront implementation

## Visual parity correction — 2026-12-08

Compared Home page composition, Home components, Header and Footer with pre-EPIC-12 commit `4043426`. The shared production components and Home ordering are preserved. The screenshots compare different response content, not two independently implemented storefront designs.

| Difference | Verified cause / correction |
| --- | --- |
| One category/department, one placeholder Why Rafal card, few products | **A: sparse mock data.** Added four categories/departments and three localized Why Rafal cards. Retained the six existing product records, identities, prices and eligibility; shelves reuse their country projections. Extra categories can legitimately have empty product lists. |
| Missing promotional banners and testimonials | **A + B: absent response fields, existing empty-section suppression.** Added men/gifts banners, two Arabic hero slides, three explicitly synthetic testimonials, and existing product collection fields. No customer data was downloaded. |
| Missing English hero | **B: intended artwork suppression.** Kept hero ID 1 Arabic-only; other banner slots use the existing language-neutral editorial SVG as their English fixture artwork. This is layout coverage, not approved English marketing creative. |
| Missing announcement | **A + B: mock had `free_shipping_enabled:false`.** Saudi settings now expose the existing 200 SAR fixture threshold. UAE remains disabled because checkout/shipping are not available; no fictitious UAE delivery promise. |
| Reduced UAE header/footer | **C: explicit capability gates.** Header offers/about/blog and footer about/returns/shipping/terms/privacy/contact destinations are outside the current UAE route allowlist. Restoring these links alone would redirect users to the foundation notice. Account/cart/wishlist, newsletter submission, loyalty/affiliate and Saudi payment presentation remain unavailable. Existing brand, store badges, supported category navigation, language/location controls and shared layout remain. Footer category links now show the richer directory. No public-content or transaction route was silently enabled. |
| Loyalty content could render in UAE | **D: missing Home country guard.** Restricted the existing loyalty-banner slot to Saudi, even if a future response includes it. No other confirmed Home/Header/Footer design regression was found. |
| Duplicate badges / poor product image detail | **A: existing low-resolution fixture PNGs have badges baked into the pixels.** Kept production badges and existing catalogue media intact; production-quality unbadged media is still needed for pixel-level sign-off. |

### Saudi cart root cause

`GET /api/cart?locale=en-SA` passes regional locale validation and the Saudi guard, then calls `getCurrentCart → getCartDto → serverApi → GET /cart` (optional `city_id`). The shared mock had no `/cart` handler and returned `404 mock-endpoint-unimplemented`. The transport throws `ApiError`; the existing Next cart route catches it and returns `503 {code:"service-unavailable"}`. This is missing fixture coverage, not a rejected Saudi locale or a production cart regression.

Added a minimal **read-only empty Saudi cart** matching `parse-cart-dto.ts`, with no token creation, persistence or mutations. Browser tests verify 200 for `ar-SA`/`en-SA`, both unscoped and `cityId=1`; UAE still returns 403, and mock `POST /cart/items` remains 405. Production cart code is unchanged.

### Hydration investigation

Reproduced the personalization warning during screenshots: React reports only an unexpected inline `caret-color:transparent` style on radios/text input. The installed Playwright screenshot code injects exactly that style into inputs while hiding the caret. Captures now use `caret:"initial"`; the focused PDP reload/language-switch and screenshot rerun passed without that warning. No personalization component workaround or hydration suppression was added.

A separate intermittent Saudi `CartNavigationLink` aria-label mismatch (SSR “Shopping cart” versus cached “Shopping cart, item count: 0”) was observed. That component is unchanged from `4043426`; it is recorded as existing hydration debt, not attributed to Sprint 02. Existing Next Image parent-position/LCP development warnings were also observed; no image/layout redesign was made.

### Verification and captures

- 33 focused Node tests passed: PDP runtime, standalone mock, Home arrivals and storefront localization.
- TypeScript (`tsc --noEmit`), affected-file ESLint and `git diff --check` passed. No production build rerun in this focused pass.
- Seven country-catalogue browser tests reported passes, including all four Home locales, desktop/mobile overflow, price/sale/city isolation, lifecycle/SEO, cart read restrictions and product-route language switching with the Dubai city cookie preserved. Two targeted capture/hydration tests passed again after `caret:"initial"`.
- Flags-disabled Saudi compatibility used the existing `PDP_PRESENTATION_E2E` fixtures: English `final refinement 390x844` passed. Arabic failed twice at the enabled-button assertion after personalization entry. A temporary diagnostic copy passed when entry was delayed 1.5 seconds for hydration; the copy was removed and the original test remains unchanged. Logs also show cart-count and cart-controls hydration replacement. This identifies a hydration/input timing issue, not a clean pass of the original Arabic test; attribution of the broader cart hydration issue remains unresolved. These runs use the established synthetic cart fixture, not the new read-only empty cart. Diagnostic evidence is in `sa-diagnostic.log`; no fixed sleep or production workaround was retained.
- Captures: `test-results/country-catalogue-represen-1b03b-across-stores-and-languages/{sa-ar,sa-en,ae-ar,ae-en}-home-{desktop,mobile}.png` (1440×1000 and 390×844). Logs and a capture copy are in `test-results/visual-parity-evidence/`. These generated artifacts are ignored by Git. Screenshots were visually reviewed; fixture content is not intended to duplicate live content.
- Windows teardown still needed interruption after all individual results were printed; no clean Playwright process exit is claimed.

### Manual QA Needed

Validate real CMS/catalogue content and approved English artwork against staging; replace badge-baked fixture photos only when suitable existing product media is supplied. Check real-device touch/keyboard/screen-reader behavior and image loading under throttling. UAE public-content navigation/newsletter need supported contracts/routes before their gates can be removed. Existing cart-count hydration and Next Image advisories remain separate follow-up debt. No Sprint 03 behavior, commits, pushes or deployment were introduced.

## Local development

Start the standalone mock with `node scripts/storefront-mock.mjs`. Its default base URL is `http://127.0.0.1:3111`. Use a separate storefront development shell and keep these settings out of production environments.

```powershell
$env:RAFAL_MULTI_COUNTRY = '1'
$env:RAFAL_MULTI_COUNTRY_MOCK = '1'
$env:RAFAL_MOCK_IP_COUNTRY = 'AE'
$env:API_BASE_URL = 'http://127.0.0.1:3111'
$env:NEXT_PUBLIC_API_BASE_URL = 'http://127.0.0.1:3111'
$env:SITE_URL = 'http://localhost:3000'
npm run dev
```

Open the storefront root on localhost. For the unknown-IP case, set `RAFAL_MOCK_IP_COUNTRY=EG` in the storefront shell. Start the mock with `RAFAL_MOCK_UAE_STATUS=draft` or `paused` to exercise country exclusion and fallback. CORS allows localhost or IPv4 loopback on storefront port 3000 and dashboard port 5173 by default. Use `RAFAL_MOCK_ORIGINS` for other local origins. The mock strips the need for any live service or credentials. The storefront removes authentication and Cart headers when the explicit mock mode is on.

Dashboard fixture accounts use the password `rafal-local-only`. Use `sa-only@example.invalid` for Saudi access, `regional@example.invalid` for both countries, or `no-access@example.invalid` for an empty assignment. These are local fixtures. The supported HTTP shapes are in [Backend handoff](BACKEND_HANDOFF.md).

## Implementation boundaries

- `src/i18n/routing.ts` maps regional locales to public prefixes and existing language bundles. The root layout verifies lifecycle and renders regional HTML language and direction. The E2E Next listener uses localhost because the pinned Next version normalizes the rewrite target hostname to localhost. Binding the listener to 127.0.0.1 classified the rewrite as cross-origin and reapplied the locale proxy.
- Country selection resolves the live directory on the server and revalidates the country and city before saving. Country/city preferences and guest Cart identity are isolated by country. Legacy Cart identity is read only for Saudi Arabia and migrated when a location is confirmed. The shared authentication cookie is preserved. Account preference synchronization is a backend dependency.
- Scoped directory reads use explicit adapter context and request-local caching. City query keys include country and language. Home and settings use uncached country-aware reads. Existing Cart, Checkout, Addresses, Wishlist projections, Search and other commerce query keys and payloads require separate migration before UAE shopping is enabled.
- Locale-only Saudi compatibility remains available when the directory flag is off. Unsupported UAE shopping routes return shoppers to UAE Home with a notice. Direct Saudi deep links retain their paths and query. SEO alternates for Home use the live directory and deeper routes retain Saudi pairs.
- Local fixtures include localized Home text and no banner artwork. The backend must define English artwork availability and content projection before deploying store-specific content.
- The continuation added the paused-store notice, retry and focus restoration improvements, dashboard fixture workflows and API contract tests. The standalone server refuses production startup, and storefront mock mode requires development and identical loopback API URLs.

## Verification

- Focused Node regressions and mock contract tests passed 145 checks. TypeScript and affected-source lint passed.
- Playwright verified UAE IP suggestion with a live UAE, Saudi fallback with simulated Egypt IP, explicit country precedence, draft exclusion and paused fallback. The switch scenario exercised both countries' cookies, cancelling, restoring the preferred store from the root URL, and preserving the UAE country when changing language. Live-only cases are skipped in draft and paused runs.
- Saudi Arabic and English payment-result regressions passed against a Webpack production fixture build with `RAFAL_MULTI_COUNTRY=0` and `RAFAL_MULTI_COUNTRY_MOCK=0`. The Turbopack attempt hit a Windows Node shim failure. A broader optional city-commerce run also encountered a pre-existing Checkout source assertion about the position of `cityTransitionLocked`; that assertion remains intact.
- The browser used synthetic providers and cookies. Cookie preservation establishes isolation and continuity of the stored identifiers. Real authentication across stores, restored cart contents, account preference sync, real GeoIP, genuine tracking-consent integration and the dashboard UI end-to-end need separate verification.

## Manual QA Needed

Run `$env:STORE_FOUNDATION_E2E='1'; npx playwright test tests/e2e/store-foundation.spec.ts` against the default live mock, then repeat with Egypt IP, draft UAE and paused UAE. At desktop and mobile widths, use keyboard and touch to open the picker, choose a country and city, cancel or confirm, and validate focus restoration. Check both text directions, country and currency labels, query/hash preservation, refreshing and navigating back, and city and Cart cookie isolation. Apply a normal network throttle and switch during city loading to check for stale city options. Verify real signed-in and consent-rejected sessions when the corresponding backend surfaces are available.

## Sprint 02 — storefront catalogue

- The existing proxy, regional layout and API adapters share a catalogue allowlist. With RAFAL_MULTI_COUNTRY enabled, the UAE shell exposes Home, categories, products and search. Catalogue reads vary by country and language, and include the selected city where applicable. Product list and autocomplete query keys include the regional locale and city. Scoped upstream reads bypass the shared fetch cache.
- The product DTO parser requires confirmed sellability and a VAT-inclusive amount in scoped variants. The PDP, list cards, search suggestions, recommendations and Home shelves format the backend-provided amounts and currency. The PDP keeps the existing gallery, variant options, personalization and reviews. UAE purchase controls are restricted pending Sprint 03, including quick-add and checkout.
- Known country-unavailable products show a localized state with alternatives. The PDP canonical uses its regional URL. Alternates use live stores and the backend's published availability. Country-unavailable products are excluded from indexing. UAE PDP structured data omits the Offer while UAE purchasing is gated.
- The existing development mock serves one set of catalogue fixtures across surfaces. Use RAFAL_MOCK_UAE_ZERO_VAT=1 for the zero-tax presentation scenario. Production integration depends on confirmation of the provisional projection and error contract in BACKEND_HANDOFF.md.

### Manual QA Needed

Compare the UAE PDP and unavailable page with the supplied Arabic screenshots at desktop and mobile widths. Use keyboard and touch to confirm picker selection and focus behavior. Switch SA to AE on a shared PDP, then change language and confirm the destination city, prices and variant availability. Compare Arabic and English Home for a banner with Arabic artwork only. Check pagination and autocomplete after switching country or city, and use the zero-VAT fixture to confirm the tax label is absent. Validate staging with Laravel before enabling the new catalogue in production.

## Sprint 02 continuation — 2026-12-08

Local `dev` and remote `dev` both resolved to `054129585611186d790f2eea2ede7ce97856b035` before edits. The clean checkpoint was preserved; historical diffs were read as references. No branch creation, reset, commit, push or deployment.

Completed gaps:

- Added QAR to the existing catalogue currency allowlist, retaining ISO minor units.
- Corrected successful-but-invalid PDP projections: mismatched country/currency and unusable variants are contract failures, not confirmed country unavailability. Explicit backend unavailability and unknown-slug behavior remain distinct.
- Extended the existing standalone mock with country management, product index/detail, country eligibility, pricing and sale writes using the dashboard's actual local parsers. Reused all six catalogue identities; only process-local eligibility/sale/lifecycle state was added. Shared reviews now resolve a known product identity independently of city eligibility.
- Regional fixture staff receive the exact management permission; Saudi-only staff remain a negative permission fixture. Qatar creation stays draft with a blocking fixture checklist and no public route.
- Expanded existing Node/browser tests, without replacing the checkpoint suites.

Validation performed:

- `tsc --noEmit`: passed. `next build --webpack`: passed, including TypeScript and all 95 generated pages, with `RAFAL_MULTI_COUNTRY=1`, `RAFAL_MULTI_COUNTRY_MOCK=0`, loopback API URLs and `SITE_URL=http://localhost:3100`. Production mock guard was preserved.
- Focused Node tests: 31 passed across PDP runtime, standalone mock, Home arrivals and storefront localization; after the added contract-error regression, the final PDP/mock rerun passed 19 tests (15 PDP + 4 mock). Home/localization remained unchanged after their passing run.
- Affected-file and full-repository ESLint: passed. `git diff --check`: passed.
- Browser run: four individual passes for SA/AE prices and purchase gating; country/city unavailable products and discovery; regional SEO/English artwork/mobile RTL; dashboard sale and eligibility reaching the rendered PDP.
- Zero-VAT run: five individual passes for prices/VAT suppression; regional SEO and mobile RTL; paused lifecycle/direct URLs/hreflang; explicit UAE language switching/API cart rejection; mobile picker recovery and invalid-city rejection.
- Flags-disabled Saudi regression: Arabic and English `final refinement 390x844` each passed against the existing PDP fixtures, including personalization-enabled purchasing and existing cart controls.
- Windows Playwright teardown hung after individual test completion and was interrupted. These are per-test passes, not clean runner exits. The initial line-reporter run was interrupted without a final result and is not counted. Postman CLI is installed but does not support `postman status`; existing Node HTTP contract tests were used.

Reproduce with an installed Node on PATH (this machine's default NVM shim had no configured version):

```powershell
$env:PATH = 'C:\Users\geexar\AppData\Local\Author Software\nvm\installs\v24.19.0;' + $env:PATH
node --test tests/product-pdp-runtime.test.mjs tests/storefront-mock.test.mjs tests/home-new-arrivals.test.mjs tests/storefront-localization.test.mjs
$env:STORE_FOUNDATION_E2E = '1'
node node_modules/@playwright/test/cli.js test tests/e2e/country-catalogue.spec.ts --reporter=list --trace=off
# Repeat selected tests with RAFAL_MOCK_UAE_ZERO_VAT=1.
# For Saudi legacy fixtures: remove STORE_FOUNDATION_E2E; set both
# RAFAL_MULTI_COUNTRY and RAFAL_MULTI_COUNTRY_MOCK to 0 and PDP_PRESENTATION_E2E=1.
```

The ordinary mock/storefront startup remains documented above. Set `RAFAL_MOCK_UAE_STATUS` and `RAFAL_MOCK_UAE_ZERO_VAT` in the **mock process** environment before startup. Dashboard uses `VITE_API_BASE_URL=http://127.0.0.1:3111`. All mock mutations reset at restart. Only SA/AE public routes exist. No Sprint 03 flows were enabled.

### Manual QA Needed

- Reviewed captured English desktop PDP and Arabic mobile PDP/unavailable layouts; automated mobile overflow checks passed at 390px with reduced motion. Fixture artwork is low-resolution and contains baked-in badges, so these captures do not establish production image quality or pixel parity with the supplied original designs.
- Check desktop Arabic and mobile English listings/search, picker selected-country styling, keyboard focus restoration, touch selection and slow-network autocomplete/country switching. Test real device screen readers and full reduced-motion behavior. No performance/LCP/CLS benchmark was performed.
- Exercise the dashboard UI itself against the shared mock, including opening product details and permission-negative management navigation; HTTP contracts and storefront effects were verified, not a complete dashboard browser journey.
- Investigate a development hydration-attribute warning seen around personalization fields in the zero-VAT browser run; no failing assertion or production crash was observed. Existing image LCP advisories and expected paused-store read errors also appeared in development logs.
- Confirm Laravel contracts and staging behavior, localized category fallback, real GeoIP, shared login/account preferences, real city/warehouse eligibility and metadata publication rules. Cart/checkout/account mutations, Odoo, payments, feeds and operational CRUD remain deferred. The known unrelated Checkout source assertion was not modified.

## Sprint 03 implementation (2026-12-08)

Continued on `dev` at `d89c4c3b29c047d44e8cd8ba0a6e726405113c76`; a read-only remote query confirmed `origin/dev` has the same checkpoint. Historical Sprint 02 diffs were not reapplied. No branch, commit, push, merge or deployment was made.

### Implemented changes

- Preserved approved phone OTP and verified read-only profile phone. `store-mobile.ts` composes existing Saudi validation with UAE validation/E.164 normalization. `StoreMobileField` composes the existing PhoneInputField and NativeSelect; new login entry selects a live calling country, while an existing verified phone retains its own prefix. Server actions/session and profile validation use the shared normalization. Commerce recipient/buyer/gift phones and guest order lookup accept explicit E.164 phones. The existing Saudi helper remains available for Saudi-only features.
- Fixed the reproduced streamed cart/PDP hydration mismatch with `useSyncExternalStore` server/client hydration snapshots. Initial server count/cart remains stable through hydration even if the shell has already populated the query cache. Live cache becomes visible after hydration. No timeout, warning suppression, SSR disabling or personalization assertion weakening was used.
- Root QueryProvider is keyed by active country and server-confirmed user ID (or guest). A country/account transition gets a new query client, so callbacks from the previous tree reconcile only its old cache. Locale-based existing query keys retain country separation; backend cart ownership is country/customer or country/guest-token, not language. Auth cookies remain shared and HttpOnly. Country cart cookies, post-login merge and checkout cleanup use the originating country. No client token storage or new state library.
- Enabled existing UAE cart, PDP/card purchasing, wishlist, account profile/addresses/orders, checkout and payment-result routes. Existing server API and private boundaries remain in place. Header/mobile/account links expose only supported destinations; Saudi loyalty/settings/other unsupported UAE capabilities retain gates.
- Shared wishlist membership projects country prices, rejects mismatched offer country/currency, and displays identity-only unavailable entries using the existing unavailable card. Addresses now explicitly carry country_code and reject foreign read/write results. Saudi map behavior is preserved; UAE uses existing manual fields.
- Checkout resolves the country cart, retains authoritative totals and existing submission/verification handling, rejects UAE loyalty, and presents backend-advertised methods without Saudi Mada labels/icons. UAE requires a discovered method selection; Saudi legacy Card behavior stays intact. Authenticated order history now offers country counts/filter links independent of the active store, preserving monetary snapshots and country on parsed order models.
- Added scoped legal/shipping/returns reads and footer links. No replacement shell, forms, cards, account layout, carousel or design system. Original visual-parity Home fixtures remain. No new dependency.
- Extended the single loopback mock process using mock-customer/account/commerce/checkout modules. Deterministic local phone sessions, cart mutations/merge, wishlist, addresses, quote/place, rejection scenarios and historical orders exercise existing DTOs. No real OTP, payment, mapping, Odoo, email or customer service was contacted.

### Local execution

Use the established mock command `node scripts/storefront-mock.mjs` (default 127.0.0.1:3111) and matching `API_BASE_URL`/`NEXT_PUBLIC_API_BASE_URL`, with `RAFAL_MULTI_COUNTRY=1` and `RAFAL_MULTI_COUNTRY_MOCK=1` only in development. See BACKEND_HANDOFF for the two synthetic phones, fixed OTP and checkout rejection switches. Production still rejects mock mode. Existing Saudi-only tests can run with both flags disabled.

The focused browser suite is `STORE_FOUNDATION_E2E=1 node node_modules/@playwright/test/cli.js test tests/e2e/country-commerce.spec.ts --reporter=list --trace=off`. Saudi original purchase regression uses the existing `pdp-presentation.spec.ts` final-refinement scenarios with `PDP_PRESENTATION_E2E=1` and both country/mock flags disabled.

### Verification and limits

- TypeScript passed; full src/scripts ESLint passed without warnings after cleanup. Production `next build --webpack` passed with mock mode disabled and country mode enabled. All checks use the installed Node v24.19.0 binary because the default NVM shim is not configured.
- Saudi original Arabic and English 390x844 purchase/hydration checks passed individually, including immediate personalization and enabled purchase controls. No arbitrary production delay was added.
- Browser commerce scenarios passed individually: shared account/verified Saudi phone in UAE, scoped address book, Saudi history inside the UAE route; UAE personalization/add/cart restoration/checkout methods plus real private quote/place parsers and synthetic confirmation; UAE phone OTP/complete-profile followed by Saudi Arabic profile displaying the same verified +971 phone.
- Focused Node coverage spans 184 cases across auth-phone, account-profile-update, pdp-cart-controls, cart-navigation-link, orders-filters-timeline, storefront-mock, checkout-payment-contract, checkout-place-diagnostics and checkout-payment-ui. The combined 182-case run had one outdated RTL source assertion; after correction its 10-case file passed. Two added failed/cancelled/paused fixture cases also passed (mock file 10/10). Thus all cases in this focused set have passing evidence; this is not a single 184-case runner invocation.
- The broader initial 435-case selection returned 360 passes/75 failures. A read-only HEAD-source comparison (no checkout/reset) reproduced 52 failures in five older files. Payment contract/diagnostic harnesses were updated to real regional routing, and their scenarios now pass. Remaining older cart-affiliate-integration, cart-recommendation-lifecycle and checkout-affiliate-quote tests still use pre-migration bare ar/en inputs/legacy cookie assumptions (11 failing cases); these baseline harness migrations are not claimed as passing. No transport/auth guard was relaxed to satisfy them.
- Windows Playwright teardown hung after per-scenario completion and was interrupted; report these as individual passes, not clean runner exits. An initial login test timed out during first dev compilation; it now waits for the actual route change with a bounded timeout, not a sleep. Existing low-resolution/baked-badge assets and development image advisories do not establish pixel-perfect production parity.

### Remaining gates and integration dependencies

UAE settings/global deletion, loyalty/affiliate, notifications, offers, contact/about/blog and unsupported cancel/return/reorder actions stay gated. Global deletion must be refused by Laravel for open orders in any country; no per-country deletion is simulated. Public legal text is illustrative. Real OTP/delivery, hosted provider callbacks and country-specific eligibility, warehouse/inventory, customer preferences, consent, GeoIP, analytics, feed generation, Odoo and dashboard content publication still require backend integration. The frontend is not a payment admission/security boundary.

### Manual QA Needed

Deferred until after working hours; not a prerequisite for continuing this sprint:

- Saudi Arabic/English and UAE Arabic/English phone selection, OTP, verified read-only profile, logout/login, guest merge, country/language switching, and restoring both carts. Include switching account/country during a slow mutation.
- Desktop/mobile, keyboard/screen-reader and touch checks for selector/filter focus, address fields, checkout methods, RTL and reduced motion; compare changed screens against the pre-EPIC-12 baseline. No measured performance/LCP/CLS benchmark was performed.
- Guest/authenticated gift, coupons, city stock/price changes, invalid/foreign addresses, interrupted payment, failure/cancellation/result recheck, paused admission, historical order detail currency and unavailable wishlist entries against Laravel staging.
- Retain Sprint 02 sale isolation, product availability, create-country and permission enforcement backlog, including actual dashboard browser behavior. Final Saudi Arabic hydration verification remains a manual item despite automated passes.
