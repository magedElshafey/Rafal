# EPIC-12 Sprint 01 requirements

US-110 adds live-country discovery, a country and covered-city picker, and confirmation when an existing shopper changes stores. An explicit store URL takes priority over the mock IP suggestion and main-store default. Confirmation saves the destination city and language. Cancel discards the draft. Necessary preferences are independent of tracking consent.

US-111 keeps Arabic and English available in each live store. The approved routes are `/sa-ar`, `/sa-en`, `/ae-ar` and `/ae-en`. Language switching keeps the store and destination. Legacy Saudi routes redirect permanently. Draft and paused stores fall back to the live main store with a localized notice. A distinct pause notice depends on the availability response carrying the provisional `store-paused` code.

The UAE storefront in this sprint covers discovery, location selection and Home. Backend integration remains necessary for transactional journeys, account preference sync, and complete country-specific content projection.

## Sprint 02 — country catalogue, pricing and availability

US-112 covers country currency, backend-provided VAT-inclusive prices and personalization fees, and sales limited to their country. Zero and unmapped VAT suppress the VAT label. Currency formatting uses the selected country's minor units. Transactional acceptance for US-112 remains pending Sprint 03.

US-157 applies country and city eligibility consistently to Home, listings, category products, search, autocomplete, PDPs and recommendations. A known product unsellable in the selected scope has a localized unavailable state and links to that store's assortment. Unknown slugs use the storefront 404.

US-111 adds localized catalogue projection with Arabic fallback and suppresses banners that lack English artwork in English. US-113 continues to exclude draft and paused stores from shopping and SEO. UAE catalogue routes open under the existing multi-country flag. UAE cart, checkout, wishlist and account journeys remain gated.

### Continuation acceptance (2026-12-08)

- Preserved checkpoint `0541295` on `dev`, verified against remote `dev`; no historical diff reapplied.
- SAR/AED/QAR use two decimal places; KWD/BHD/OMR use three. QAR acceptance does not add QA public routing.
- Only explicit backend `product-unavailable-in-country` establishes the country-unavailable state. Malformed/mismatched successful projections use the existing safe contract-failure state; transport failures still reach the error boundary.
- Shared mock lifecycle, sale and eligibility writes now drive shopper projections. Dashboard contracts and fixture limitations are recorded in BACKEND_HANDOFF.md.
- Automated evidence covers shared identity/different SA–AE prices, independent sales, city filtering, unavailable alternatives, Arabic product fallback, English banner suppression, VAT-zero suppression, UAE purchasing gates and regional SEO. See IMPLEMENTATION.md for exact runs and outstanding QA; this is not a declaration of production readiness.
