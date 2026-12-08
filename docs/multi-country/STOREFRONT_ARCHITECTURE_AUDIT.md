# RAFAL Storefront Multi-Country Architecture Audit

**Discovery:** EPIC-12, Sprint 00  
**Repository scope:** Next.js storefront only  
**Audit date:** 2026-12-08  
**Deliverable status:** Engineering review; no feature implementation or architectural change was made

## 1. Executive conclusion

The storefront has a sound feature-oriented API boundary and can be extended without duplicating a data-access layer. The safest direction is to introduce one validated, request-scoped `StoreContext` at the route boundary and carry it explicitly through feature APIs, server boundaries, browser route handlers, query keys, cookies, metadata, and mock scenarios.

The current application is not country-safe yet:

- public routes encode only language (`/ar`, `/en`);
- backend requests carry language but no country;
- the guest city and guest cart cookies are global;
- React Query keys usually partition by locale, city, or account, but not country;
- several price/search/product/order types and formatters still hard-code `SAR`;
- authentication and phone input are Saudi-only;
- the checked-in Postman collection contains Saudi-shaped examples and no country/store identifier or country lifecycle contract.

The recommended public URL model is `/sa-ar`, `/sa-en`, `/ae-ar`, and `/ae-en`, backed by regional BCP 47 locales (`ar-SA`, `en-SA`, `ar-AE`, `en-AE`) and `next-intl` custom locale prefixes. This retains the existing localized navigation machinery while allowing country and language to be separate fields inside `StoreContext`. It requires an approved routing ADR and a short compatibility spike because routing is an established architectural decision.

For mocks, do not use MSW as the primary backend. Extend the repository's existing separate local fixture-server pattern into a contract-driven, stateful mock process targeted through `API_BASE_URL` and `NEXT_PUBLIC_API_BASE_URL`. Prefer generation/validation from an OpenAPI document. This exercises both server-side and browser-side requests through the same feature APIs and is easier to remove when Laravel becomes available.

## 2. Scope and evidence

### Included

- Next.js storefront source under `src/app`, `src/components`, `src/features`, `src/i18n`, `src/lib`, and `src/config`.
- Repository configuration, tests, ADRs, design-system documentation, and the checked-in Postman collection.
- Cross-project dependencies and API contracts visible from the storefront repository.

### Excluded

- The administration dashboard source repository. It was not accessed or assumed to be available.
- Feature implementation, refactoring, dependency installation, commits, and pushes.
- Live Laravel, payment, shipping, OTP, Odoo, or dashboard testing.

The `src/app/[locale]/(affiliate)/affiliate` area is a customer-facing affiliate panel inside this storefront, not the separate administration dashboard.

### Evidence limitations

- `src/docs/api/rafal.postman_collection.json` is the only checked-in backend collection found. No OpenAPI/Swagger document was found. Postman examples are useful evidence but are not an executable schema and cannot prove contract completeness.
- The collection contains `/dashboard/*` endpoints. These are shared API evidence only; the dashboard UI/source was not inspected.
- No country/store fields, country lifecycle statuses, `country_id`, or country request header were found in the collection. Existing cart/checkout examples use `SAR`, 15% VAT, Saudi cities, and Saudi phone data.
- Taskplane review orchestration could not initialize because generated `.next*` caches made the source inventory approximately 3.09 GiB, above its 512 MiB limit. The audit therefore used direct repository inspection and preserved all generated/user files.

## 3. Current architecture summary

### Runtime and dependencies

Observed in `package.json`:

| Area | Current version / choice |
| --- | --- |
| Framework | Next.js `16.3.3`, App Router |
| UI runtime | React / React DOM `19.2.8` |
| Language | TypeScript 5, strict mode |
| Localization | `next-intl` `^4.14.1` |
| Server state | `@tanstack/react-query` `^5.102.8` for approved interactive flows |
| Styling | Tailwind CSS 4, PostCSS |
| UI foundations | Radix Dialog and Checkbox, CVA, local Rafal primitives |
| Carousel | Embla through the canonical `AppCarousel` |
| Testing | Node test files plus Playwright `^1.64.1` |
| Maps | Leaflet `~1.9.4`, optional LocationIQ browser token |

`lucide-react` is installed and used by `src/features/offers/components/copy-coupon-button.tsx`, although the design-system rule names local Rafal/Phosphor icons as the approved system. This is existing debt, not a multi-country requirement.

### Repository and module organization

- `src/app/[locale]`: localized App Router root.
- `src/app/[locale]/(storefront)`: customer storefront routes and shared shell.
- `src/app/[locale]/(auth)`: login, OTP verification, registration, and cart-recovery routes.
- `src/app/[locale]/(affiliate)`: storefront affiliate portal.
- `src/app/api`: narrowly scoped browser-to-Next server boundaries for cookie/auth-sensitive operations.
- `src/features/<feature>`: feature API, server, actions, hooks, components, types, and utilities.
- `src/components/ui`: reusable design-system primitives.
- `src/lib/api`: runtime-neutral HTTP core and runtime adapters.
- `src/i18n`: locale routing, navigation, and message loading.

This is one storefront application. No administration dashboard application structure exists in this repository.

### Server and client boundaries

The root locale layout, storefront layout, route pages, feature API modules, and server boundaries default to Server Components/server-only modules. Interactive features are narrow client islands. Examples include:

- server shell and data composition: `src/app/[locale]/(storefront)/layout.tsx`;
- global client server-state provider: `src/components/providers/query-provider.tsx`;
- city selection context: `src/features/location/components/browsing-city-provider.tsx`;
- search autocomplete: `src/features/search/components/SearchController.tsx`;
- Cart/PDP interactive state: `src/features/cart/**` and `src/features/products/components/product-details/product-purchase-experience.tsx`.

The `QueryProvider` wraps localized content in `src/app/[locale]/layout.tsx`. Server Components can still be passed through it, while interactive descendants share one per-tab `QueryClient`.

### Environment configuration

- `src/config/server-env.ts`: validates server-only `SITE_URL` and `API_BASE_URL`.
- `src/config/client-env.ts`: validates public `NEXT_PUBLIC_API_BASE_URL` and reads optional `NEXT_PUBLIC_LOCATIONIQ_TOKEN`.
- `.env.example`: documents these values plus obsolete-looking `USE_MOCK_API`, `USE_MOCK_AUTH`, and `MOCK_AUTH_STATE` flags. Source search found no runtime consumers for those mock flags.
- `next.config.ts`: configures the `next-intl` plugin, API storage image origin, and an isolated E2E dist directory.

No per-country origin, country code, currency, or default-store environment setting exists. Country availability should come from a backend/public store registry rather than environment variables duplicated per deployment.

## 4. Routing and localization analysis

### Current behavior

- `src/i18n/routing.ts` defines `ar` and `en`, defaults to `ar`, always prefixes URLs, and disables automatic locale detection.
- `src/proxy.ts` applies `next-intl` to all non-API application paths and records the original path for safe post-auth return handling.
- `src/app/[locale]/layout.tsx` validates the route locale, generates static locale params, sets `<html lang>` and `dir`, loads Tajawal, and supplies messages/client providers.
- `src/i18n/request.ts` loads separate Arabic/English message JSON bundles.
- `src/i18n/navigation.ts` exports the localized `Link`, router, redirects, and pathname helpers used throughout the app.
- `src/components/shared/locale-switcher.tsx` preserves pathname, query, and hash when switching between Arabic and English.
- Existing deep links are `/ar/...` and `/en/...`.

### SEO behavior

- `src/app/[locale]/layout.tsx` establishes `metadataBase` from `SITE_URL`.
- `src/lib/seo/alternates.ts` generates canonical and language alternate URLs from the current locale list.
- Product, category, blog, offers, contact, affiliate-program, and static-page routes reuse this helper.
- `src/app/[locale]/(storefront)/products/[slug]/page.tsx` derives PDP metadata and structured data from page data.
- Private/transactional routes explicitly use `robots: noindex` in several page modules.
- No `sitemap.ts` or `robots.ts` implementation was found under `src/app`.

### Recommended route architecture

Create an approved store-routing configuration with the supported cross-product:

| Public prefix | `next-intl` locale | Country | Language | Direction | Currency source |
| --- | --- | --- | --- | --- | --- |
| `/sa-ar` | `ar-SA` | `SA` | `ar` | RTL | country registry/backend (`SAR`) |
| `/sa-en` | `en-SA` | `SA` | `en` | LTR | country registry/backend (`SAR`) |
| `/ae-ar` | `ar-AE` | `AE` | `ar` | RTL | country registry/backend (`AED`) |
| `/ae-en` | `en-AE` | `AE` | `en` | LTR | country registry/backend (`AED`) |

`next-intl` 4.14.1 exposes custom `localePrefix.prefixes`, so public country-language prefixes can map to valid regional locales. Message loaders should select the message bundle by `language`, not duplicate all messages per country.

Recommended model:

```ts
type StoreContext = Readonly<{
  countryId: string;
  countryCode: "SA" | "AE";
  language: "ar" | "en";
  intlLocale: "ar-SA" | "en-SA" | "ar-AE" | "en-AE";
  routePrefix: "sa-ar" | "sa-en" | "ae-ar" | "ae-en";
  currency: string;
  status: "live";
}>;
```

Important boundaries:

- The route mapping identifies a requested store; a backend/public country registry confirms that it exists and is live.
- Currency is read from the selected country/backend response. The frontend must not offer an independent currency selector or perform conversion.
- `Accept-Language`/`X-Locale` remain language concerns. A separately contracted country/store value must accompany country-scoped API requests.
- Only live stores should render shopper routes. The UX/status code for draft and paused stores needs a product/SEO decision; do not infer it.
- Replace current `/ar` and `/en` canonicals with permanent compatibility redirects to `/sa-ar` and `/sa-en`, unless product/SEO explicitly requires the old URLs to continue serving content. Redirects preserve existing Saudi deep links while avoiding duplicate pages.
- Locale switching changes only language and preserves country/path/query/hash. Country switching changes country, preserves language when supported, and must safely reconcile location/cart/availability.

Alternatives considered:

1. **Recommended: regional `next-intl` locales plus custom public prefixes.** Lowest disruption to localized navigation, valid Intl locale identifiers, and clear route mapping. Requires widening the locale type and testing every navigation helper.
2. **New custom `[store]` segment with separate manual language resolution.** Conceptually pure, but replaces more of the established `next-intl` routing integration and creates a larger migration surface.
3. **Proxy rewrite from `/sa-ar` to current `/ar` plus hidden country headers.** Useful only as a prototype. It makes generated links, redirects, metadata, client navigation, and cache identity easy to get wrong and should not be the production design.

Because this changes the established URL and locale model, Sprint 01 must begin with an Architecture Decision Record and a focused Next.js 16.3.3/`next-intl` navigation spike.

## 5. API and data-access architecture

### Existing request flow

```text
route/component
  -> feature API or server boundary
    -> serverApi | createClientApi
      -> backendRequest(locale, request)
        -> createHttpClient()
          -> Laravel/configured mock
```

Key files:

- transport: `src/lib/api/http-client.ts`;
- normalized error: `src/lib/api/api-error.ts`;
- locale/header enforcement: `src/lib/api/backend-request.ts`;
- server adapter: `src/lib/api/server-api.ts`;
- browser adapter: `src/lib/api/client-api.ts`;
- feature DTO parsing/mapping: feature-local `api` modules, for example `src/features/products/api` and `src/features/cart/api`.

The HTTP core provides URL composition, typed query serialization, JSON/FormData handling, 204 support, timeout/cancellation, dynamic headers, `ApiError`, and conservative GET-only retry. It has no interceptor stack; runtime and identity headers are composed explicitly.

Server reads normally call Laravel directly through `serverApi`. Client interactions either call a browser-safe API through `createClientApi` or use a narrowly justified Next route handler/Server Action when HttpOnly session or cart identity is required. Examples:

- direct server feature read: `src/features/products/api/product-api.server.ts`;
- browser client request: `src/features/products/api/get-catalogue-products.client.ts`;
- cookie-sensitive Cart boundary: `src/app/api/cart/route.ts` -> `src/features/cart/server/cart-boundary.ts`;
- auth mutations: `src/features/auth/actions`;
- checkout boundary: `src/app/api/checkout/**` -> `src/features/checkout/server/checkout-boundary.ts`.

### Introducing country without duplicating the API layer

Change the runtime adapter contract, not every component's transport implementation:

```text
StoreContext
  -> feature API input
    -> serverApi/clientApi backend context adapter
      -> language headers + contracted country/store context
        -> unchanged createHttpClient transport core
```

Recommended rules:

- Keep `http-client.ts` runtime-neutral and unaware of country, locale, cookies, or Next.js.
- Extend `backend-request.ts` (or a narrowly named sibling adapter) to accept explicit language plus country/store context.
- Server Components resolve `StoreContext` at the route/server boundary and pass it to feature APIs.
- Client components receive the minimal immutable public context from a storefront provider and pass it to browser API/query factories.
- Next route handlers validate country and language from the request and cross-check them against the route/session/cart. Do not trust a caller-provided header alone.
- Backend responses for country-scoped aggregates should echo stable country/store identity and currency so parsers can fail closed on mismatches.
- Shared endpoints such as auth/profile may deliberately omit country; feature ownership decides this explicitly.

The exact transport (`X-Country`, `X-Store`, country ID, country code, or a path segment) is a missing backend contract, not a frontend choice. A cross-cutting header is the least invasive recommendation, but it requires backend/CDN `Vary` and cache-key agreement.

### Error contract additions needed

The existing `ApiError` can carry the new backend codes; no new transport error class is required. The backend contract should define safe codes for at least:

- invalid/unknown country;
- store not live or paused;
- resource unavailable in country;
- cart/address/order country mismatch;
- payment/shipping method unavailable in country;
- coupon not valid in country;
- currency/context mismatch;
- country not authorized for a staff operation (shared dashboard contract only).

## 6. Current state management and persistence

### Existing state

| State | Current implementation | Current scope | Required multi-country treatment |
| --- | --- | --- | --- |
| Language | URL prefix via `next-intl` | Route | Expand to country-language prefix; preserve language independently |
| Country | None | None | New route-derived, backend-validated `StoreContext` |
| City/location | `rafal_guest_city_id` cookie plus `BrowsingCityProvider` | Global cookie, locale cache | Partition by country; a Saudi city must never resolve in UAE |
| Authentication | `rafal_auth_access_token` HttpOnly cookie | Shared | Keep shared across countries |
| Pending OTP | `rafal_auth_pending_phone` HttpOnly cookie | Shared/temporary | Phone contract must become country-aware before UAE auth |
| Guest Cart | `rafal_cart_token` HttpOnly cookie | Global | One independent token per country; keep tokens across country switches |
| Cart server state | React Query key `['cart','current',locale,cityId]` | Locale/city | Add country before locale/city; validate backend country echo |
| Addresses | Query key `['account','addresses',locale]` | Account/locale | Add country; backend owns country-specific address validity |
| Wishlist | Account/locale keys | Shared membership, localized projection | Keep membership shared; partition priced/availability list projection by country/language |
| Checkout quote | `['checkout','quote',locale,request]` | Locale/request | Add country and country-bound cart identity |
| Catalogue/search | URL filters plus country-less query inputs | Locale/city | Add country to feature request and every query key |
| Payment handoff | `sessionStorage` in `src/features/checkout/utils/checkout-handoff.ts` | Browser session | Include country/order identity and reject cross-country restore |
| Account preferences | Mock HttpOnly JSON cookie | Shared customer | Keep consents shared; replace mock with backend contract |

Cookie recommendations:

- Keep the authentication cookie global.
- Use per-country guest-cart cookie names (for example a validated suffix) with `path=/` so Arabic and English share the same country Cart.
- Use per-country city cookie names or a validated server-owned mapping. Do not scope a city cookie to `/sa-ar`, because it would split the same country across languages.
- On country switch, clear only transient in-memory projections for the old country; preserve its cookie-backed Cart for a later return.
- Do not store country authority, prices, totals, payment availability, or permissions in local storage.

No general-purpose client global-state library is present or needed. Server/request data, URL state, React Query for interactive server state, a narrow public store provider, and feature-local state are sufficient.

## 7. Cache isolation strategy

Every cache key for country-variable data must begin with stable store identity. Locale alone is not enough.

Recommended shape:

```text
[domain, countryId, language, ...resource identity]
```

Examples:

- `['catalogue', countryId, language, filters]`;
- `['product', countryId, language, slug, cityId]`;
- `['cart', 'current', countryId, language, cityId]`;
- `['checkout', 'quote', countryId, language, request]`;
- `['addresses', accountId, countryId, language]`;
- `['wishlist', accountId, 'list', countryId, language]` while membership/mutation identity remains shared;
- `['countries', language]` for public country selection data.

Additional safeguards:

- Country changes must cancel in-flight old-country queries before rendering new-country results.
- Do not bulk-copy a Cart snapshot into another country's key.
- Browser route handlers and CDN/backend caches must vary by country and language.
- RSC/request memoization inputs must include `StoreContext`; do not cache a country-less function that reads hidden headers.
- Country status changes require an agreed freshness/revalidation policy. Do not invent a long-lived frontend cache for live/paused state.
- SSR hydration payloads must be dehydrated under country-inclusive keys.

The current keys in `src/features/cart/api/cart-query.ts`, `src/features/location/api/city-query.ts`, `src/features/addresses/api/address-query.ts`, `src/features/checkout/api/checkout-query.ts`, catalogue/search query modules, and wishlist query keys are the primary contamination audit surface.

## 8. Storefront feature inventory and impact

| Feature | Existing implementation | Multi-country impact |
| --- | --- | --- |
| Header/navigation | `src/components/shell/storefront/header`, `src/components/shell/storefront/quick-acess`, `src/components/shared/locale-switcher.tsx` | Add country selector and country-preserving language switch; reuse existing shell and modal primitives |
| City/location | `src/features/location`, `src/components/ui/city-picker-dialog.tsx`, `docs/CITY_CONTEXT.md` | Country-scoped city catalogue/cookie; reset or request a city after country change |
| Auth/registration | `src/features/auth`, `src/app/[locale]/(auth)`, `src/features/auth/server/auth-session.ts` | Account remains shared; phone entry/normalization is currently Saudi-only and cannot serve UAE unchanged |
| Phone controls | `src/lib/phone/saudi-mobile.ts`, `src/components/ui/saudi-mobile-field.tsx`, `src/components/ui/input.tsx` | Introduce country-supplied phone metadata/validation after backend contract; keep generic `PhoneInputField` |
| Product cards | `src/features/products/components/product-card` | Product identity may stay shared; price, badges, availability, quick add, and wishlist projection require country context |
| PDP | `src/app/[locale]/(storefront)/products/[slug]/page.tsx`, `src/features/products/server/product-boundary.ts`, `src/features/products/components/product-details` | Country-scoped product read, metadata availability, price, VAT, stock, personalization fee, payments |
| Listings/categories | `src/app/[locale]/(storefront)/products`, `src/app/[locale]/(storefront)/categories`, `src/features/categories`, `src/features/products/components/listing` | Country in filters/query keys/API; category entity shared but catalogue visibility can differ |
| Search | `src/features/search`, `src/features/search/components/SearchController.tsx` | Country in autocomplete/listing keys and API; remove hard-coded SAR formatter |
| Price/money | `src/types/money.types.ts`, `src/features/products/api/product-price-projection.ts`, Cart/Checkout/Order types | Replace legacy `currency: 'SAR'` types and SAR-only rounding rules with backend currency while preserving backend-owned totals |
| Cart/coupons/gifts | `src/features/cart`, `src/app/api/cart`, `docs/ADR-Guest Cart Ownership & Persistence.md` | Country-bound token, cookie, keys, prices, coupons, VAT, and location; never merge across countries |
| Checkout | `src/features/checkout`, `src/app/api/checkout`, `docs/PAYMENT_LIFECYCLE.md` | Country-bound quote/place/verify, address, shipping/payment availability, hosted return validation, and session handoff |
| Addresses | `src/features/addresses`, `src/app/api/account/addresses` | Country-scoped list/mutations and phone/city validation |
| Orders | `src/features/orders`, `src/features/order-returns` | Backend orders are country-scoped; include country in list/detail/return/cancel routing and safe identity checks |
| Wishlist | `src/features/wishlist` | Shared membership; country-specific presentation of price/availability |
| Loyalty | `src/features/loyalty`, `docs/implementation/loyalty` | Scope is not specified by EPIC-12; points/value/currency behavior needs a product/backend decision |
| Offers/coupons | `src/features/offers`, Cart coupon modules | Country-scoped eligibility/value/currency; backend authoritative |
| Content/static pages | `src/features/static-pages`, `src/features/blog`, `src/features/home`, `src/features/about` | Resolve the stated shared-blog vs country-specific-content model; publication/visibility likely store-scoped |
| Settings | `src/features/settings` | `/settings/public` must become country-scoped and provide currency/VAT/store configuration |
| Consent/preferences | `src/features/account/settings/server/mock-account-preferences-store.ts` | Shared across countries per requirement; current storage is explicitly mock-only |
| Analytics/marketing | No analytics platform or consent manager implementation found | New decision and contract required; events must include country and currency without leaking PII |

Existing functionality to preserve:

- Arabic/English message coverage, RTL/LTR document direction, logical CSS, localized navigation, and deep links.
- Server-first rendering and narrow client islands.
- Guest shopping/checkout, authenticated checkout, Cart merge/recovery, OTP lifecycle, and safe return URLs.
- City/warehouse availability safeguards and backend-authoritative stock/totals.
- URL-owned catalogue filters/search state.
- Backend DTO parsers/mappers and safe error presentation.
- Product metadata/structured data, localized alternates, and noindex behavior for private routes.
- Accessibility behavior in dialogs, forms, product actions, loading, empty, and error states.

## 9. Reusable design-system inventory

Reusable primitives already available under `src/components/ui`:

- modal/dialog: `rafal-modal.tsx`, `city-picker-dialog.tsx`;
- form controls: `input.tsx`, `textarea.tsx`, `native-select.tsx`, `checkbox.tsx`, `switch.tsx`, `field.tsx`;
- phone foundations: generic `PhoneInputField` in `input.tsx`, Saudi composition in `saudi-mobile-field.tsx`;
- actions/status: `button.tsx`, `icon-button.tsx`, `badge.tsx`, `info-notice.tsx`;
- async/feedback: `skeleton.tsx`, `empty-state.tsx`, `error-state.tsx`, `rafal-toaster.tsx`;
- layout/navigation: `container.tsx`, `section.tsx`, `breadcrumbs.tsx`, `app-carousel.tsx`;
- content/security: `app-image.tsx`, `safe-html.tsx`;
- theme/tokens/typography: `src/app/globals.css` and `docs/DESIGN_SYSTEM.md`.

No shared table, tabs, radio-group, or general searchable-select primitive was found. Product option radios and search/city selection are feature-specific. Do not create parallel controls during country work; extend the existing primitives only when the approved UX requires it.

## 10. Mock backend recommendation

### Existing mock infrastructure

- `tests/e2e/server.mjs` already starts a separate local Node HTTP fixture backend and points both server and browser API base URLs at it.
- It supports controlled Cart, address, settings, checkout/payment, order, product, city, and error scenarios.
- It is test-specific, hand-written, only partially stateful, and not a complete contract mock.
- Some feature-local mocks exist, including Orders, Loyalty, related products, and account preferences. These should not become the EPIC-12 system-of-record mock.

### Recommended approach

1. Obtain or define one versioned OpenAPI contract shared by Laravel, storefront, and the separately audited dashboard.
2. Run a separate local mock service on its own origin, selected only through `API_BASE_URL` and `NEXT_PUBLIC_API_BASE_URL`.
3. Generate or validate baseline responses from OpenAPI; layer a small scenario/state engine around the generated contract for mutation workflows.
4. Keep state in memory for a test/development server lifetime, with deterministic seed/reset controls. Add durable local storage only if a concrete workflow requires persistence across process restarts.
5. Model at least `SA/live`, `AE/live`, `AE/paused`, invalid country, permission denied, validation errors, country-specific catalogues/prices/VAT/shipping/payment/coupons/content, shared accounts/wishlists/consents, and independent carts/addresses/orders.
6. Continue calling the existing feature API functions. Switching to Laravel must be an environment change plus removal of mock implementation, not a UI rewrite.

This is the least-complex fit because it reuses the existing runtime topology, covers Server Components and browser requests, and respects the approved temporary mock boundary.

### MSW assessment

MSW is suitable for isolated browser/component tests and can intercept Node fetch with a separate server setup. It is not the recommended primary EPIC-12 backend because:

- it is not installed;
- browser workers do not intercept Server Component/server-side requests;
- Node interception must be initialized in every relevant Next/test runtime;
- persistent multi-request mutation state and scenario administration still need a shared service/state owner;
- using different interception paths for server and browser increases drift risk.

Adding MSW solely for this feature would add dependency and lifecycle complexity without replacing the need for a contract/stateful mock server. It may be reconsidered later for narrow tests through an approved dependency decision.

### Mock rules

- Never import mock fixtures into UI components or feature presentation modules.
- Validate request country/language/cart/account consistency.
- Return backend-style validation and permission failures.
- Calculate mock totals, tax, discount, and availability only to simulate the agreed backend contract; never promote mock logic to production frontend authority.
- Record scenario names rather than production/customer data.
- Keep payment URLs synthetic and prevent real OTP, payment, provider, or order operations.

## 11. Shared versus country-scoped data

| Domain | Scope | Notes |
| --- | --- | --- |
| Account/auth identity | Shared | One session across stores |
| Customer profile | Shared | Country switch must not fork identity |
| Wishlist membership | Shared | Display price/availability remains country-specific |
| Consent/preferences | Shared | Current implementation is mock cookie storage |
| Product/category entity | Shared | Stable IDs/content model; store association controls availability |
| Blog entity | Shared per brief | Publication/content visibility needs country rules |
| Staff/roles | Shared cross-project | Dashboard authorization still needs country entitlements |
| Country/store lifecycle | Country | Draft/live/paused; shopper sees only live |
| Catalogue availability | Country | May also depend on selected city/warehouse |
| Product price/discount/VAT | Country | Backend-owned; no conversion |
| Home/static/promotional content | Country | Language variant inside each country context |
| Shipping/payment methods | Country | Backend quote/configuration authority |
| Coupons/fees | Country | Backend eligibility and totals |
| Cart | Country | Independent token and data per country |
| Address | Country | Country-specific validation and serviceability |
| Order/return | Country | Immutable country/currency snapshot |
| City/warehouse | Country | IDs must not be assumed globally meaningful |
| Loyalty | Undecided | Points and monetary value may need country/currency policy |

The backend should return immutable order snapshots for country, currency, VAT, shipping, payment method, and prices. Historical orders must not be reinterpreted using the shopper's current country.

## 12. Cross-project API contracts required

The following contracts must be agreed with Laravel and consumed by both frontend repositories where applicable:

1. **Public country registry:** stable ID/code, localized name, supported languages, currency, phone metadata, status, default language, and shopper availability.
2. **Country context transport:** header/path field, validation, response echo, CDN/cache behavior, and mismatch errors.
3. **Country lifecycle:** draft/live/paused semantics, shopper status codes/UX, dashboard transitions, and cache invalidation.
4. **Authorization:** shared staff identity plus allowed country IDs; dashboard country selection is not an authorization boundary.
5. **Shared/store projections:** stable shared product/category/customer/blog identifiers and country-specific catalogue/price/discount/content records.
6. **Commerce identity:** country-bound cart token, address, quote, checkout, order, coupon, shipping, payment, VAT, and idempotency contracts.
7. **Wishlist:** shared membership with country-projected product data.
8. **Phone/auth:** supported country calling codes, normalization, OTP routing, uniqueness, and account identity rules.
9. **SEO/content availability:** country-language slugs, missing translations, canonical/alternate eligibility, and content publication scope.
10. **Mock/OpenAPI ownership:** schema versioning, scenario fixtures, compatibility checks, and which team approves contract changes.

The current Postman collection already documents many storefront and `/dashboard/*` endpoints, but it contains no multi-country fields. It must not be silently extended only in one frontend.

## 13. Risks and blockers

### Critical blockers before Sprint 01 feature work

1. No approved country/store backend contract or executable OpenAPI schema.
2. No decision on the country context transport and backend cache variation.
3. No approved routing/legacy URL migration ADR.
4. No definition of draft/paused shopper behavior and SEO status.
5. Saudi-only auth phone rules conflict with UAE support.
6. No migration policy for existing Saudi guest Cart/city cookies, saved addresses, and deep links.

### High-risk implementation areas

- Country-less query keys can show old-country products, Cart, checkout, address, or search data after switching.
- Global `rafal_cart_token` and `rafal_guest_city_id` can cross-contaminate stores.
- `src/types/money.types.ts`, `src/features/orders/types/order.types.ts`, `src/features/search/components/SearchController.tsx`, `src/features/products/components/listing/product-grid.tsx`, and `src/lib/vat-presentation.ts` include Saudi-specific assumptions.
- Backend headers currently enforce only locale. Hidden implicit country reads would make caching and tests unreliable.
- A shared wishlist containing unavailable products needs an explicit presentation rule.
- Hosted payment return/session state must carry and validate country.
- Country content vs shared blog content is ambiguous.
- Loyalty scope/value across SAR and AED is unspecified.
- There is no implemented analytics/marketing consent platform to extend.
- No repository CI configuration was found, and `package.json` has no explicit `typecheck`, unit-test, or E2E script.

### Existing quality debt relevant to the epic

- `.env.example` advertises mock flags with no source consumers.
- The generated README is stale and does not describe the current architecture/test workflow.
- Installed Lucide usage conflicts with the documented icon policy.
- Sitemap and robots route files are absent.
- The repository contains large generated `.next*` artifacts, which can interfere with tooling and review inventory.

## 14. Testing and quality baseline

### Existing tools

- ESLint 9 with Next core-web-vitals and TypeScript configuration: `eslint.config.mjs`.
- TypeScript strict/noEmit: `tsconfig.json`.
- Production build: `npm run build`.
- Playwright configuration and E2E fixture server: `playwright.config.ts`, `tests/e2e/server.mjs`.
- Numerous Node `.test.mjs` contract/unit tests under `tests` and feature-local utility tests.
- Existing retained QA evidence under `docs/qa`.

### Gaps

- `package.json` exposes only `dev`, `build`, `start`, and `lint` scripts.
- No CI workflow was found in the repository.
- Existing E2E configuration starts at `/en/checkout` and assumes the current two-locale route model.

### Required multi-country coverage

- Route parsing, invalid prefixes, `/ar` and `/en` redirects, deep links, query/hash preservation.
- Arabic/English switching within the same country and country switching within the same language.
- RTL/LTR for both SA and AE.
- Canonical and `hreflang` output using `ar-SA`, `en-SA`, `ar-AE`, and `en-AE`; exclude unavailable store/product combinations.
- Country query-key isolation, request cancellation, and hydration isolation.
- Independent Cart/city cookies and restoration after switching back.
- Shared login/profile/wishlist/consent behavior.
- Country-scoped addresses/orders and mismatch rejection.
- Backend-authoritative SAR/AED prices, VAT, shipping, payment, coupons, and totals.
- Live/draft/paused and permission-failure scenarios.
- No real OTP, payment, provider, or order side effects in tests.

## 15. Decisions required

### Architecture Decision Request: country-language routing and store context

**Problem:** Current routes and APIs represent language but not country.  
**Constraint:** Preserve `next-intl`, App Router, localized navigation, SEO, and existing Saudi deep links.  
**Options:** regional locales with custom prefixes; custom store segment/manual locale resolution; proxy rewrite with hidden country context.  
**Recommendation:** regional BCP 47 locales with custom `/country-language` prefixes and explicit `StoreContext`.  
**Affected areas:** `src/i18n`, `src/proxy.ts`, localized layouts/routes/navigation, metadata/alternates, API adapters, tests.  
**Approval required before implementation:** Yes.

### Contract questions

- What is the authoritative country/store identifier and request transport?
- Does `X-Locale` accept language only or regional locale?
- What endpoint lists shopper-visible live countries, and what is its freshness policy?
- What response/status should draft and paused stores produce?
- Are slugs shared across countries/languages or can country content override them?
- Are city IDs globally unique or unique only within a country?
- How are guest Cart tokens bound to country, and can one customer hold multiple active country carts?
- Are customer addresses country-scoped records or shared records with a country field?
- Are wishlist membership and review identity global by product ID?
- Is loyalty global, country-specific, or converted/valued per country?
- What UAE phone formats and OTP provider rules apply, and is phone still the global account identity?
- Which payment/shipping methods and hosted-return origins are allowed per country?
- Is blog publication global with country visibility, or independently managed per country?
- What are the analytics and consent requirements, especially across jurisdictions?

## 16. Recommended implementation sequence

1. **Approve contracts and ADRs.** Freeze country registry, context transport, lifecycle errors, URL migration, shared/scoped ownership, and OpenAPI version.
2. **Build the contract mock boundary.** Create deterministic country scenarios in a separate mock process and run contract validation; do not touch UI fixtures.
3. **Introduce store routing/context.** Add regional locale mapping/custom prefixes, route validation, legacy redirects, country-preserving language navigation, and metadata helpers.
4. **Harden transport and caching.** Carry explicit `StoreContext` through adapters/route handlers and add country to all scoped query/cache keys.
5. **Partition persistence.** Migrate guest city and Cart cookies safely; bind checkout handoff state to country.
6. **Migrate public catalogue.** Countries, header selector, cities, home/content, categories, products, search, price/currency/VAT projection, and SEO.
7. **Migrate commerce.** Cart, coupons, gift, addresses, checkout, payment/shipping, order confirmation/history/returns.
8. **Migrate shared-account projections.** Auth phone rules, profile, wishlist, consents, notifications, and the explicitly decided loyalty behavior.
9. **Complete SEO and quality gates.** Sitemap/robots decision, alternate/canonical tests, unit/contract/E2E matrix, RTL/LTR and accessibility QA, production build, and backend integration verification.
10. **Coordinate the separately audited dashboard.** Consume the same country/OpenAPI/authorization contracts without coupling source repositories or duplicating domain definitions manually.

Each step should be independently releasable behind mock scenarios and must keep Saudi behavior passing before UAE is enabled.

## 17. Proposed documentation location

This report is stored at:

`docs/multi-country/STOREFRONT_ARCHITECTURE_AUDIT.md`

Recommended adjacent future artifacts, after approval:

- `docs/multi-country/ADR-COUNTRY_LANGUAGE_ROUTING.md`;
- `docs/multi-country/API_CONTRACT_QUESTIONS.md`;
- `docs/multi-country/MOCK_SCENARIO_MATRIX.md`;
- the backend-owned versioned OpenAPI document or a repository link to its authoritative location.

## 18. Manual QA Needed

None for this discovery-only report. No visual or interactive implementation was changed. Sprint 01 must execute the route, locale, country-switch, cache-isolation, cookie, RTL/LTR, accessibility, SEO, and commerce scenario matrix listed above.
