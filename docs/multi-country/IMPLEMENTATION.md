# Sprint 01 storefront foundation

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
