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
