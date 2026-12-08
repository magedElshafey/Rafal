# Sprint 01 backend handoff

These HTTP contracts are provisional. Both applications can use the standalone local mock to evaluate the shapes.

| Request | Result |
| --- | --- |
| `GET /countries` | Live shopper stores. Each row has uppercase `code`, `name: {ar,en}`, `currency`, `currency_decimals`, `dial_code`, `status`, `is_main`, `vat_rate`, and `languages`. |
| `GET /countries/AE/cities` | Active covered cities. Each row has `id`, localized `name`, `region_id`, `country_code`, `is_active`, and `is_covered`. |
| `GET /settings/public` | Existing settings response shape with country-specific currency and VAT. |
| `GET /home?city_id=101` | Existing Home envelope with country-specific location and content. The city query is optional. |

All successful JSON responses use `{success:true,message,data}`. For example, UAE has `code:"AE"`, `currency:"AED"`, `languages:["ar","en"]`, and a city row `{"id":101,"name":"Dubai","region_id":101,"country_code":"AE","is_active":true,"is_covered":true}` in English. Use `X-Locale: ar|en` and `X-Country-Code: AE` on store-scoped reads. The directory is shared. The mock returns `404 store-unavailable` for a non-live country, `422 country-mismatch` for a conflicting city path/header, `422 city-country-mismatch` for a city from another store, and `404 mock-endpoint-unimplemented` for missing endpoints. Mock fixture IDs, VAT, and currency display data are examples.

The mock returns `404 store-paused` for a paused store on country-scoped reads. An omitted country without that error receives the general unavailable message. The public country list never reveals draft or paused records.

## Dashboard mock

Set `VITE_API_BASE_URL=http://127.0.0.1:3111` and restart Vite. The mock supports the dashboard contracts below, taken from the local dashboard's Sprint 01 handoff, services and order parsers.

| Request | Shape and scope |
| --- | --- |
| `POST /dashboard/auth/login` | Multipart `email` and `password`. Returns `data.admin`, `data.token`, `data.roles`, and `data.permissions`. |
| `GET /dashboard/auth/profile` | Bearer required. Returns identity and grants plus `country_access`, `assigned_countries` and `default_country_code`. |
| `GET /dashboard/countries` | Global country catalogue with the configured draft, live or paused status. |
| `GET /dashboard/admins/:id`, `POST /dashboard/admins`, `PUT /dashboard/admins/:id` | Admin record incl. `country_access`. Writes accept the dashboard multipart form with `roles[]`, `country_access[mode]` and repeated `country_access[country_codes][]`. The editable fixture starts at ID 4. Read-only fixture login accounts occupy IDs 1–3. |
| `GET /dashboard/admins`, `GET /dashboard/roles` | Minimal paginated lists to open the assignment form. |
| `GET /dashboard/orders`, `GET /dashboard/orders/:id`, `GET /dashboard/orders/statuses`, `PATCH /dashboard/orders/:id/status` | Bearer and assigned `X-Country-Code` required. List includes `meta`; statuses use `value`, `label` and `customer_status`. PATCH accepts JSON `{"status":"confirmed"}` for a new fixture order. |
| `GET /dashboard/warehouses` | Paginated country-scoped fixture for the Orders filter. |

Unassigned country requests return 403. Missing fixture sessions return 401. Order and warehouse identifiers are fixture data. All fixture writes reset when the mock restarts. Real platform permissions and staff grants remain backend work; the Sprint 02 fixture lifecycle writes below supersede the earlier read-only limitation.

Confirm production registry and lifecycle behavior, settings/cache variation, covered city shape and server-owned detection. Define account preference sync, shared identity and UAE phone/OTP, country cart ownership and merge, addresses, checkout, orders, payment returns, consent and content fallback before enabling those journeys.

## Sprint 02 provisional catalogue contract

| Scoped GET path | Result |
| --- | --- |
| /home | Country-owned content and product shelves. English banner artwork uses image_url_en. |
| /settings/public | Existing public settings response. |
| /categories and /categories/:slug | Localized country category navigation and detail. |
| /products | Paginated catalogue, category listing and search. Accepts city_id, category_id, search, min_price, max_price, new_arrival, on_discount, personalizable, sort, page and per_page. |
| /products/:slug | Shared product identity with the current country's sellable variants. |
| /products/:slug/related and /products/:slug/complementary | Ordered scoped product arrays, including alternatives for known unavailable slugs. |
| /products/:id/reviews | Existing shared product reviews shape. |

For example, send GET /products/silver-name-necklace?city_id=101 with Accept-Language and X-Locale set to en and X-Country-Code set to AE. The mock returns the existing success, message and data envelope. Product data includes country_code AE, currency AED, vat_rate 5 and available_countries ["SA","AE"]. Its eligible variant has is_sellable true, effective_price_incl_vat "157.50" and discounted_price_incl_vat null. The personalization_fee is "25.00". Use a null sale field when no sale applies. A live sale supplies the effective discounted amount plus its percentage and expiry where available. A known unsellable product returns HTTP 404 with code product-unavailable-in-country. Unknown slugs use the ordinary product 404.

Laravel owns store lifecycle, supported currencies, city-to-warehouse resolution, sellable variant selection, Odoo price rules, VAT inclusion and rounding, discounts and personalization amounts. Its projection must filter ineligible products before pagination and provide Arabic fallback for missing English text. available_countries should reflect live markets where the product has a public, sellable projection for metadata. Confirm lifecycle, taxonomy, localization, pricing and city eligibility with backend and dashboard owners before integration. Product administration write contracts and UAE transactional contracts require separate agreement.

## Sprint 02 dashboard fixture integration (2026-12-08)

Verified against the local dashboard `country-management.service.ts`, `product-markets.service.ts`, `products.service.ts` and their parsers. These are provisional development contracts, not Laravel implementation claims.

| Request | Implemented fixture behavior |
| --- | --- |
| `GET /dashboard/countries` | Existing assignment directory, now with `odoo` fields. Available to assigned fixture staff; management detail and commands require the exact `countries.manage` permission. |
| `GET /dashboard/countries/supported`, `GET /dashboard/countries/:code` | Supported SA/AE/QA records and managed detail with `odoo.has_company`, `mapping_complete`, `vat_registration_number`, `vat_inclusive`, `warning`. |
| `POST /dashboard/countries` | `{code:"QA"}` creates a draft Qatar fixture. Duplicate creation returns 409. No Qatar storefront routes are added. |
| `GET /dashboard/countries/:code/launch-checklist` | Precomputed `eligible_to_launch` and `items` (`code`, `description`, `state`, `severity`). Qatar has blocking unmapped configuration; SA/AE have a nonblocking feed warning. |
| `POST /dashboard/countries/:code/launch`, `/pause`, `/resume` | Empty JSON for launch/resume; pause requires `{reason}` of 10–250 trimmed characters. AE transitions draft→live→paused→live; invalid transitions return 422. Main-store pause and unmapped QA launch are intentionally unsupported. |
| `GET /dashboard/products` | Selected-country `country_offer:{country_code,state,regular_price,sale_price}`, shared identity and list fields, `meta`; supports `missing_price=1` and search. Six existing records, one fixture page; full dashboard filtering/CRUD is not simulated. |
| `GET /dashboard/products/:id` | Existing dashboard detail shape, localized identity/media and stable variants. Allows the market panel to open; stock CRUD remains out of scope. |
| `GET/PUT /dashboard/products/:id/country-availability` | `{mode:"all"}` or `{mode:"specific",country_codes:[...]}`. All includes future countries but does not create missing price projections. |
| `GET /dashboard/products/:id/country-prices` | Assigned-country variant rows with `country`, `variant_id`, `variant_sku`, `state`, `odoo_net_price`, `regular_price`, `sale_price`, `sale_expires_at`, `synced_at`, `warning`. Net prices remain null; no Odoo calculation. |
| `PUT /dashboard/products/:id/country-sale-price`, `/dashboard/products/:id/variants/:variantId/country-sale-price` | Selected `X-Country-Code`, `{sale_price:string|null,sale_expires_at:string|null}`; validates fixture price/variant, updates only that country. Product-level writes reset variant overrides. |

`regional@example.invalid` receives `countries.manage` in login and profile. `sa-only@example.invalid` retains no management permission for negative tests, despite its display role. Existing fixture password is unchanged. Mutable lifecycle, eligibility and sale state is shared with shopper Home, listings, PDPs and recommendations; restart resets everything. Dashboard HTML/browser integration and real backend enforcement still require validation. Dashboard fixture image paths refer to storefront assets and are not an asset-hosting contract.

## Sprint 03 contracts and authentication correction (2026-12-08)

**Approved authentication: phone OTP.** Ignore the outdated email-OTP instruction in the Sprint 03 brief. Keep POST `/auth/phone/otp/request`, POST `/auth/phone/otp/verify`, POST `/auth/complete-profile`, GET `/auth/me`, shared HttpOnly authentication/pending-phone cookies and existing verification/payment flows. The verified profile phone stays read-only and server-checked; updating a phone requires a separately approved verification contract. No alternative auth/session architecture was introduced.

Request OTP: JSON `{ "phone": "+971501234567" }`; verify: `{ "phone": "+971501234567", "otp": "123456" }` (code is local fixture only). Responses retain existing auth DTOs. Registration/profile completion retain multipart first_name, last_name, phone, optional email, terms_accepted. Phone uniqueness/customer identity is global, independent of active store. Laravel must normalize/validate E.164, enforce verified identity, throttle OTP and retain Saudi compatibility. No real OTP messages are sent by the fixture.

Scoped requests use `X-Country-Code: SA|AE`, `X-Locale: ar|en`, and `Accept-Language: ar|en` through existing adapters. Auth is shared; the route country must never create a different user. All contracts below are **provisional pending Laravel agreement**; the fixture demonstrates DTO compatibility, not production business-rule completeness.

| Endpoint | Sprint 03 behavior |
| --- | --- |
| GET/DELETE `/cart`; POST `/cart/items`; PATCH/DELETE `/cart/items/:id` | Existing DTOs and JSON mutations, server-returned totals. Each country owns guest and authenticated carts. Add includes city_id, product_variant_id, quantity, optional personalization_text/language. |
| PUT `/cart/gift`; POST/DELETE `/cart/coupon` | Existing gift/recipient fields; country city validation. Fixture coupons DEMO-SA / DEMO-AE are country-specific. |
| POST `/cart/merge` | Authenticated identity plus originating country's guest token. Backend-owned same-country merge only. |
| GET `/wishlist`, GET `/wishlist/count`, POST/DELETE `/wishlist/:productId` | Account-wide membership. List contains current-country product DTOs. Provisional `meta.unavailable: [{id,slug,name,image_url}]` carries identity only, never foreign prices. Frontend checks country/currency before rendering purchasable offers. |
| GET/POST `/addresses`; PUT/DELETE `/addresses/:id` | Existing address DTO plus explicit country_code; create/update sends country_code. Country/city and owner validation required. No foreign address may be returned or selected for checkout. |
| GET `/regions`; POST `/locations/resolve` | Country-scoped city/region fixtures using existing shapes. The existing Saudi map provider remains Saudi-only; UAE uses manual address/city entry. No new mapping integration. |
| GET `/checkout/payment-methods` | Existing method dictionary with label/icon. Fixture advertises card and apple_pay; never Mada in AE. Laravel determines support, including BNPL. |
| POST `/checkout/quote` | Existing multipart destination, city, shipping_method_id, use_points. Returns totals, currency, VAT, shipping_options, coverage and eligibility. Authenticated Saudi loyalty shape retained; AE omits loyalty and rejects use_points=1. |
| POST `/checkout/place` | Same multipart plus payment_method and existing guest fields where applicable. Validates local shipping/payment selection and lifecycle before admitting an order. Returns existing paid synthetic order DTO on success. |
| POST `/orders/lookup` | Existing guest order_number plus phone/email identity contract; phone supports E.164 SA/AE. Fixture checks stored guest identity and country; no lookup by order number alone. |
| GET `/orders/countries` | Provisional `data:[{code,name,count}]`, customer-owned order countries only. |
| GET `/orders?country_code=SA` | History filter distinct from active X-Country-Code. Existing status[] and pagination shape retained. Backend must authorize ownership across countries. |
| GET `/orders/:RF-number` | Historical country_code, currency and monetary snapshot; no repricing. Country is mapped on details and list models. |
| GET `/pages/privacy-policy`, `/pages/terms-and-conditions`, `/pages/return-policy`, `/pages/shipping-policy` | Existing page DTO, localized scoped fixture content. Illustrative text is not publishable legal content. |

Example AE quote: one silver name necklace 157.50 + existing personalization 25.00 + fixture shipping 25.00 = AED 207.50 inclusive of VAT. The fixture derives included VAT in its backend substitute; the frontend only presents returned totals. Production minor-unit rounding, discounts, tax, gift and shipping fees must come from Laravel/Odoo. Never convert a Saudi cart or historical order to AED.

Local fixtures run only in development, on loopback, under the existing `scripts/storefront-mock.mjs` owner. Synthetic identities: +966501234567 (901, completed) and +971501234567 (902, incomplete), OTP 123456; tokens `rafal-local-customer-901/902`. Sessions are shared across stores. Mutable fixture state resets on restart. New helper modules split this same process; they are not extra servers/databases. The server API mock adapter passes only these allowlisted synthetic credentials and local cart tokens, stripping real credentials.

For deterministic checkout rejection, start the mock with `RAFAL_MOCK_CHECKOUT_RESULT=failed` or `cancelled`; it returns 422 synthetic-payment-failed/cancelled and does not admit/clear the order/cart. Default is immediate synthetic paid confirmation with a global process RF sequence. No hosted provider is simulated. Existing production payment-result/verification handling is retained; hosted success/failure/cancellation must be verified with Laravel on staging. Odoo sync failure after accepted payment must not become a customer payment failure.

Fixture errors include 401 fixture-auth-required/cart-session-required; 404 order-not-found/store-unavailable; 409 cart-product-unavailable; 422 invalid-cart-item, invalid-personalization, city-country-mismatch, cart-country-mismatch, address-country-mismatch, coupon-unavailable, loyalty-unavailable, shipping-method-unavailable, payment-method-unavailable, invalid-otp. Existing frontend boundaries sanitize failures rather than exposing backend internals. Paused lifecycle is checked before quote/place in the mock; Laravel must enforce admission transactionally before charging. Frontend gates cannot guarantee that safety.

Remaining backend work: production phone uniqueness/OTP delivery, account preferences, cart merge/inventory reservation and idempotency, actual currency/tax/warehouse/Odoo mappings, global RF numbering, shipping/payment providers and callbacks, account-wide deletion/open-order checks, analytics/consent, supported return/cancel/reorder endpoints, shared blog/contact content and dashboard publication contracts. UAE settings/deletion, loyalty/affiliate, notifications, contact/about/blog/offers and unsupported operational actions remain gated. Do not silently return Saudi content for these routes.
