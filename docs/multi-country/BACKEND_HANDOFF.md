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
