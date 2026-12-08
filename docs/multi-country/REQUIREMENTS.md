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

## Sprint 03 approved correction and delivered scope (2026-12-08)

The current explicit approval supersedes the outdated email-OTP sentence in the Sprint 03 brief: **preserve phone OTP**, the existing server-managed session and verification flow, and the verified, read-only profile phone. Do not restore email OTP or create country-specific customer accounts. Email remains optional profile/contact information under the existing contract, not a replacement login factor.

- New phone entry defaults to the active store; the login calling-code selector lists supported live SA/AE stores. Normalize SA (+966) and AE (+971) mobile numbers to E.164, retaining explicit saved international prefixes across stores. Profile completion and profile editing display the verified number read-only; the server compares it with the authenticated identity. Backend OTP eligibility, delivery, throttling and global phone uniqueness remain authoritative.
- Authentication, profile and wishlist membership are shared. Carts, addresses, offers, shipping, payment eligibility and legal content are country-specific. Switching language does not create a different backend cart. Guest cart cookies remain country-scoped; Saudi legacy-cookie compatibility is retained.
- UAE purchasing, cart, wishlist, profile, address book, checkout and order history are enabled through existing components. The history country filter is separate from the active shopping store; amounts remain historical snapshots in their original currency. Unsupported routes remain gated.
- Checkout money remains backend supplied, VAT-inclusive, with no conversion or added frontend tax engine. The existing AED 25 personalization fixture remains unchanged. AED 177.50 is a separate illustrative historical order, not a replacement product price. UAE points are rejected; Saudi loyalty/affiliate capabilities remain Saudi-only. Backend-returned payment methods drive UAE selection; no Mada fallback is advertised there.
- Account deletion remains one global backend operation; the backend must reject it for open orders in ANY country. No country-specific deletion or mock deletion success is implemented. UAE settings/deletion remains gated pending a reliable contract.
- Public legal, shipping and return pages now have scoped representative fixtures and links. Existing banners, announcements and Home visual-parity fixtures are preserved. UAE contact/about/blog/offers/notifications and operational return/cancellation/reorder flows remain gated where unsupported. Blog identity must remain shared when that integration is enabled.
- The attached Sprint 03 screens are functional references. Existing pre-EPIC-12 components, layout, typography and tokens remain the visual baseline. The calling-code control and order-country filter are narrow additions, not a shell or checkout redesign.

### Deferred QA retained

Sale-price isolation, product availability, create-country and permission enforcement remain in the manual backlog. Saudi Arabic hydration has an automated fix and passing Arabic/English purchase checks, but final real-device verification remains pending. Cross-device preferences, GeoIP, consent integrations, real OTP, payments, Odoo and analytics deletion remain integration work. No Sprint 04 work is included.
