# EPIC-12 storefront backend API specification

> **Historical proposal, superseded 2026-12-12:** The approved `references/MULTI_COUNTRY_INTEGRATION_GUIDE.pdf` v1.0 is authoritative for both Laravel wire contracts and business behavior. Section 8 differences are approved backend behavior. Do not use the proposed contracts below for active integration where they differ.

Review date: 2026-12-08. Source checkpoint: 3bc2895 plus Sprint 04 stabilization. This document replaces the earlier sprint-by-sprint handoff. It describes current consumer contracts and explicitly separates proposed backend work. It is not proof of Laravel implementation or a production acceptance certificate.

## Approval and ownership

The approved phone OTP architecture supersedes every old email OTP reference. Laravel owns identity, OTP verification/rate limits, country lifecycle, eligibility, prices/taxes/rounding, stock, ownership, payment routing, order creation and reconciliation. Next.js keeps the established server adapters, Server Actions and private browser boundaries; it is not a new domain BFF. No dependency or authentication architecture change is proposed.

All EPIC-12 country additions below require Laravel contract approval. Existing Saudi operations retain their established semantics. The local mock only exercises consumers; synthetic credentials, in-memory state and fixture payment outcomes are not production requirements. Dashboard specifications should merge using the endpoint identifiers below and the common country/header rules.

## Wire conventions applying to every endpoint

- Paths are relative to the configured Laravel API base; browser-private Next /api routes are not Laravel endpoints.
- Accept-Language and X-Locale: ar or en, derived from next-intl locales ar-SA, en-SA, ar-AE, en-AE. URLs use /sa-ar, /sa-en, /ae-ar, /ae-en. A locale is not an identity or an authorization scope.
- Store-scoped calls: X-Country-Code: SA or AE. It is untrusted input; Laravel must validate live status, ownership and city coverage. Country-scoped responses must not be cached across header values. Shared auth calls carry no country header. Historical order reads authorize the account, not the active store.
- Authentication: authenticated calls use the existing server-held Bearer token; guests use X-Cart-Token for commerce. Never send both except the explicit cart merge. Tokens stay in HttpOnly cookies and never in query keys, logs, JSON view models or browser-readable settings.
- JSON requests use application/json. Auth profile and checkout requests use multipart/form-data as specified below, including bracketed field names. Do not set a multipart boundary manually.
- Ordinary success: {"success":true,"message":"...","data":...}. Message-only auth/deletion responses are documented in schemas. Pagination envelope meta contains current_page, last_page, per_page, total; integer pages start at 1. Filter before pagination, never leak omitted foreign records in totals.
- Errors: HTTP status plus {"success":false,"message":"localized safe message","code":"stable-code","errors":{"field":["safe validation message"]}}. Code/errors are optional in existing endpoints; added codes below are proposed until Laravel approval. Never return internal SQL/provider details. Consumers normalize errors through ApiError.
- Common statuses: 400 malformed input; 401 missing/expired identity; 403 forbidden country/feature; 404 unknown or unowned resource; 409 changed checkout/conflict; 422 validation/eligibility; 429 throttled OTP; 503 temporary service failure. Do not treat a failed transport or 5xx placement as proof no order exists.
- IDs: positive safe integers; country codes uppercase ISO alpha-2; currency uppercase ISO code; transactional money decimal strings, never float JSON amounts. Existing public settings use numeric fee/threshold configuration (not charge authority). Timestamps ISO-8601. Null means explicitly absent; ? in the schema appendix means optional. No exchange-rate conversion. Currency minor digits come from currency metadata/Intl (SAR/AED/QAR 2; KWD/BHD/OMR 3); routes currently support SA/AE only.
- Mutations are not automatically retried. Backend must make payment/order reconciliation authoritative; frontend in-flight locks cannot guarantee exactly-once effects across devices.

## Endpoint catalogue

Every row inherits common headers, envelope, errors and backend authority above. M = existing endpoint with country/international extension; U = existing shape retained; N = new proposed country endpoint already consumed by storefront. All country extensions need Laravel approval; no unlisted route is silently proposed.

| ID / stories | Method and path | Change; scope / identity | Request and result | Validation / backend responsibility |
| --- | --- | --- | --- | --- |
| AUTH-01 / 153 | POST /auth/phone/otp/request | M; shared, anonymous | JSON RequestOtpDto → AuthMessageResponseDto | Normalize E.164, throttle, preserve Saudi national compatibility; no account creation from unverified input. |
| AUTH-02 / 153 | POST /auth/phone/otp/verify | M; shared, anonymous | JSON VerifyOtpDto → VerifyOtpResponseDto | Bind OTP to exact normalized phone; expiry/attempt limits; reuse shared customer; token stays server-only. |
| AUTH-03 / 153 | GET /auth/me | U; shared, authenticated | No body → AuthUserResponseDto | One customer across countries; 401 expires session. |
| AUTH-04 / 153 | POST /auth/complete-profile | M; shared, authenticated | Multipart first_name, last_name, phone, terms_accepted; update may include email → AuthUserResponseDto | Verified phone must equal authenticated identity; read-only in UI and server-checked. Email optional, never an OTP identity. |
| GEO-01 / 110,113 | GET /countries | N; public directory | No body → array of Country below | Public rows must only advertise live shopper stores; main SA remains available. |
| GEO-02 / 110,153 | GET /countries/:code/cities | N; scoped public | Path country, matching header → array of City below | Only active covered cities belonging to that country. |
| GEO-03 / 110,154 | GET /regions | M; scoped public | No body → region/city hierarchy | Existing Saudi shape retained; no foreign city or coverage leakage. |
| GEO-04 / 154 | POST /locations/resolve | M; scoped | JSON {city_id:number} → {city:{id,name},region:{id,name},in_coverage:boolean,warehouse_id:number|null,message:string|null} | Backend resolves warehouse/city within country; do not use geolocation as country preference. UAE map uses the existing picker; provider labels never authorize delivery coverage. |
| PUB-01 / 112,156 | GET /settings/public | M; scoped public | No body → existing public settings object | Country currency/VAT, published policies and configuration only; no integration secrets. |
| PUB-02 / 110,111,156 | GET /home | M; scoped public | Optional city_id → Home response below | Country published banners/announcements/content and eligible products; shared category identity. |
| CAT-01 / 112,114,157 | GET /products | M; scoped public | Existing pagination/search/category/filter/sort; optional city_id → product list + meta | Apply live country, availability, supported price, variant/city stock and sale rules before pagination. |
| CAT-02 / 112,157 | GET /products/:slug | M; scoped public | Slug, optional city_id → Product detail DTO | Known ineligible slug: 404 product-unavailable-in-country; unknown slug ordinary 404. No foreign price fallback. |
| CAT-03 / 110,114 | GET /categories; GET /categories/:slug | M; scoped public projection of shared taxonomy | Existing category DTO/list | Shared labels/localization; project only eligible assortment. |
| CAT-04 / 153 | GET /products/:id/reviews | U; shared public | page/per_page → existing reviews + meta | Reviews shared across stores; normal publication and pagination rules. |
| CART-01 / 110,154 | GET /cart | M; scoped guest or customer | Optional city_id → CartResponseDto | Revalidate country price/city; signed-in cart distinct per country; missing guest session may return empty projection. |
| CART-02 / 154 | POST /cart/items | M; scoped guest/customer | JSON AddCartItemDto → CartResponseDto | Quantity, stock, variant country eligibility, personalization server validated; create guest token if needed. |
| CART-03 / 154 | PATCH /cart/items/:id | M; scoped guest/customer | JSON {quantity:number} → CartResponseDto | Line ownership, availability and current price. |
| CART-04 / 154 | DELETE /cart/items/:id; DELETE /cart | M; scoped guest/customer | No body → CartResponseDto | Only selected-country cart/line can be removed. |
| CART-05 / 153,154 | POST /cart/merge | M; scoped customer plus guest token | Existing merge request → CartResponseDto | Merge selected country only, verify token country; other-country guest cart retained. |
| CART-06 / 154,156 | POST /cart/coupon; DELETE /cart/coupon | M; scoped guest/customer | JSON {code:string} on POST, no body DELETE → CartResponseDto | Country campaign eligibility, currency, stacking/expiry authoritative; localized invalid-code rejection. |
| CART-07 / 154 | PUT /cart/gift | M; scoped guest/customer | JSON UpdateCartGiftDto → CartResponseDto | International recipient phone; recipient city and warehouse in cart country; gift options/fees authoritative. |
| WISH-01 / 153 | GET /wishlist | M; shared membership, scoped offers, authenticated | page/per_page → WishlistResponseDto | Preserve unavailable membership without a fabricated foreign offer; meta.unavailable described in appendix. |
| WISH-02 / 153 | POST /wishlist/:productId; DELETE /wishlist/:productId | U; shared authenticated | No business body → existing success response | Shared product ownership/membership; not one wishlist per store. |
| WISH-03 / 153 | GET /wishlist/count | U; shared authenticated | No body → count DTO | Count shared membership, including unavailable items. |
| ADDR-01 / 153 | GET /addresses | M; scoped authenticated | page, per_page=15 → AddressListResponseDto | Customer + country filter; country_code required in multi-country mode. |
| ADDR-02 / 153 | POST /addresses | M; scoped authenticated | JSON CreateAddressDto → AddressResponseDto | Country fixed to route/header; reject foreign city. Phone independent of store calling code. |
| ADDR-03 / 153 | PUT /addresses/:id | M; scoped authenticated | JSON UpdateAddressDto → AddressResponseDto | Preserve ownership and country; default address per country. |
| ADDR-04 / 153 | DELETE /addresses/:id | M; scoped authenticated | No body → DeleteAddressResponseDto | Reject unowned/foreign ID; never trust UI filtering as authorization. |
| PAY-01 / 154 | GET /checkout/payment-methods | M; scoped guest/customer | No body → CheckoutPaymentMethodsResponseDto | Only configured eligible country methods; no Mada implied by card outside SA. Unimplemented codes remain hidden in UI. |
| CHECK-01 / 112,154 | POST /checkout/quote | M; scoped guest/customer | Multipart CheckoutQuoteRequestDto → CheckoutQuoteResponseDto | Address/city ownership, current shipping/payment eligibility, prices, discounts, VAT and stock recalculated by backend. |
| CHECK-02 / 154 | POST /checkout/place | M; scoped guest/customer | Multipart CheckoutPlaceRequestDto → CheckoutPlace result union | Revalidate latest quote conditions; refuse paused country before creating/charging; payment account/company selected server-side. Never accept client totals. |
| CHECK-03 / 154 | POST /checkout/orders/:orderNumber/verify | U; scoped existing verification flow | JSON CheckoutVerifyRequestDto → existing verification result | Preserve approved phone verification and payment state boundaries. |
| ORDER-01 / 153 | GET /orders | M; authenticated historical | country_code, page, status[] filters → OrdersPageResponseDto | Default active country; allow owned other-country history; amounts/currency/tax captured at placement. |
| ORDER-02 / 153 | GET /orders/countries | N; authenticated | No body → [{code,name,count}] | Only account-owned history counts; no other customer data. |
| ORDER-03 / 153,157 | GET /orders/:orderNumber | M; authenticated historical | RF identifier → OrderDetailsResponseDto | Ownership independent of active storefront; never reprice from live catalogue. |
| ORDER-04 / 154 | POST /orders/lookup | M; guest historical | Multipart order_number and contact fields → guest order DTO | Rate limit and verify contact, not merely RF number; no cross-account disclosure. |
| CMS-01 / 156 | GET /pages/:slug | M; scoped public | terms/ privacy/returns/shipping registry slugs → existing page DTO | Published country-specific page only; sanitize rich content in existing boundary. No fallback to another country's legal text. |

The final feature completion extension below admits Blog, country content/Offers/Contact and matching-country cancellation/returns/review submission using existing contracts. Saudi loyalty/affiliate and unimplemented reorder remain restricted. Historical orders viewed from a different shopping country stay read-only for these actions.

## Public foundation schemas

Country: code:string, name:{ar:string,en:string}, currency:string, languages:('ar'|'en')[], status:'draft'|'live'|'paused', is_main:boolean. Proposed additional configuration fields: dial_code:string, currency_decimals:integer, vat_rate:number|null. Current directory consumer checks live status, supported country/language and localized name; it does not dynamically create future country routes.

City: id:positive integer, region_id:positive integer, name:localized string, country_code:string, is_active:boolean, is_covered:boolean. Example: {"id":101,"region_id":101,"name":"Dubai","country_code":"AE","is_active":true,"is_covered":true}.

Home retains existing banners, categories, new_arrivals, featured, best_sellers, on_discount, personalizable, why_rafal and testimonials fields. Product arrays use the scoped catalogue projection. Arabic text is fallback for absent English text. English banner artwork is never replaced by Arabic artwork.

Dashboard banner image_en_url maps to public Home image_url_en. Keep both existing consumer field names. Admin title is {ar,en}; public title is the selected language with Arabic fallback. Backend must omit inactive, unscheduled, wrong-platform or ineligible-destination banners before public response. Country duplication creates independent unpublished content. The local fixture verifies edit/removal/unpublish only; uploads, scheduling and copying are not fully simulated.

Catalogue additions: country_code:string, currency:string, vat_rate:number, available_countries:string[]; variant is_sellable:boolean and effective_price_incl_vat/discounted_price_incl_vat decimal strings (sale nullable), sale end and percentage where advertised. Do not derive an unavailable country's offer from SAR. Odoo net price/rule eligibility, tax-inclusive projection, missing prices and last-good snapshots are backend-owned. No formula/quantity rule computation is implemented in storefront.

## Request/response examples and financial rules

OTP request: POST /auth/phone/otp/request with {"phone":"+971501234567"}. Verification: {"phone":"+971501234567","otp":"<user-entered-code>"}. Response contains a shared AuthUserDto and secret token; only the Next server consumes the token. Phone remains immutable during profile completion/update. Preserve existing +966 accounts and normalize legacy numbers in Laravel before uniqueness matching; migration/deduplication is an approval item, not a UI migration.

Add example: POST /cart/items, X-Country-Code: AE, JSON {"product_variant_id":1010,"city_id":101,"quantity":1,"personalization_text":"Demo","personalization_language":"en"}. Result is the complete scoped cart snapshot, including current totals and a guest token only when applicable.

Quote example (multipart): city_id=101, address_id=201, shipping_method_id=101, use_points=0. Guest/raw address instead supplies address[recipient_name], address[recipient_phone] in E.164, address[city_id], address[district], address[street_details]; never send an unrelated saved address too. Place adds payment_method=card plus guest[name], guest[email], guest[phone] for guest checkout. Backend selects currency/tax/gateway from country; browser sends no price or VAT amount.

Successful envelope example: {"success":true,"message":"OK","data":{"country_code":"AE","currency":"AED"}} is an envelope illustration only, not a complete cart/order response. Complete required payload fields are in the schema appendix below. Validation example: HTTP 422 {"success":false,"code":"address-country-mismatch","message":"Choose an address in this store","errors":{"address_id":["Address is not available in this store"]}}. Country mismatch code is proposed; existing UI safely handles generic 422. Changed-checkout response uses 409 and existing conflict parsing; never send internal financial commission data to UI.

Current Cart/Quote contract supplies VAT-exclusive component amounts plus backend final total/tax. Existing presentation applies the approved VAT-inclusive display helper to component rows only, never recalculates total, amount_due or charge. Cart VAT is included_amount; Quote VAT is amount. Preserve parser compatibility instead of silently renaming either. Zero-rate UI omits the VAT line. Backend must define fee/tax rounding at currency precision. Historical orders use stored monetary snapshots. The story's 177.50 AED / 8.45 VAT worked example is a staging acceptance case; the existing personalized fixture totals 207.50 because its fee is 25, not the worked example's fees.

UAE use_points must be 0; backend rejects redemption/earning outside SA. Frontend replaces the points card with the Saudi-only notice. Affiliate eligibility/coupons likewise require backend country checks; hiding controls is not authorization.

## Pending contracts requiring Laravel approval

1. GeoIP suggestion provider/endpoint and account country/city/language preference persistence. Current cookies are device-local; no account preference API has been invented.
2. Shared tracking consent, global deletion with open orders across all countries, analytics erasure and purchase deduplication. Existing UI gates do not fulfill these backend requirements.
3. Live lifecycle failure codes and status semantics, especially pause between quote and place and recovery of already-created orders.
4. Payment idempotency key/replay contract, uncertain-outcome lookup, callbacks and country merchant routing. Preserve existing reconciliation flows; do not add blind placement retries.
5. Country price projection fields, VAT-exclusive component compatibility, money precision, Odoo company/pricelist/tax mapping and historical snapshots.
6. Explicit banner mapping above, published CMS filtering, shared blog admission, international Contact form and country privacy/consent links.
7. International phone eligibility beyond SA/AE, supported country directory metadata and future locale routes. Current implementation supports the two approved markets, not an arbitrary global phone selector.

## Dashboard integration boundary

Existing Dashboard shared GET /dashboard/products/:id may omit country; access still requires assigned staff and existing product permissions. An explicit unauthorized country must be rejected. Selected-country lists, availability/sale controls and country prices remain scoped as documented in the Dashboard handoff. Do not require a country header for every shared-resource detail call.

DASH-CONTENT-01 (US-155/156): GET /dashboard/banners, GET/PUT /dashboard/banners/:id use assigned-country header and existing staff authorization. Update remains multipart title[ar], title[en], position, placement, platform, destination IDs, is_active, sort_order, schedule, optional image/image_en, remove_image_en=1. Required/nullable shapes remain Dashboard-owned. Public Home projection is described above; this is a mapping agreement, not a renamed Dashboard DTO. The shared local mock supports GET and minimal title/active/artwork-removal PUT for one repeatable integration path. No new server is introduced.

## Consumer DTO appendix

The following TypeScript declarations are a snapshot of the actual wire consumers, included so the backend handoff is self-contained. A property without ? is required; | null permits explicit null; readonly has no wire meaning. Imported view-only helper types do not create new JSON fields. Error behavior and ownership rules above apply in addition to these structural shapes. A broad string does not authorize arbitrary payment methods, identifiers or country codes.

### auth/api/auth-dto.ts

```ts
export const authEndpoints = {
  requestOtp: "/auth/phone/otp/request",
  verifyOtp: "/auth/phone/otp/verify",
  completeProfile: "/auth/complete-profile",
  me: "/auth/me",
} as const;

export type AuthUserDto = {
  id: number;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string;
  profile_complete: boolean;
  created_at: string;
};

export type RequestOtpDto = { phone: string };
export type VerifyOtpDto = { phone: string; otp: string };
export type CompleteProfileDto = {
  first_name: string;
  last_name: string;
  phone: string;
  terms_accepted: boolean;
};
export type UpdateProfileDto = {
  email?: string;
  first_name: string;
  last_name: string;
  phone: string;
};

export type AuthMessageResponseDto = { success: boolean; message: string };
export type AuthUserResponseDto = {
  success: boolean;
  message: string;
  data: AuthUserDto;
};
export type VerifyOtpResponseDto = {
  success: boolean;
  message: string;
  data: {
    user: AuthUserDto;
    token: string;
    profile_complete: boolean;
  };
};

```

### addresses/api/address-dto.ts

```ts
export type AddressRegionDto = { id: number; name: string };

export type AddressCityDto = {
  id: number;
  name: string;
  region: AddressRegionDto;
};

export type AddressDto = {
  country_code?: string;
  id: number;
  label: string;
  recipient_name: string;
  recipient_phone: string;
  city: AddressCityDto;
  district: string;
  street_details: string;
  is_default: boolean;
  is_serviceable: boolean;
  created_at: string;
};

export type CreateAddressDto = {
  country_code?: string;
  label: string;
  recipient_name: string;
  recipient_phone: string;
  city_id: number;
  district: string;
  street_details: string;
  is_default: 0 | 1;
};

type AtLeastOne<T> = {
  [Field in keyof T]: Required<Pick<T, Field>> & Partial<Omit<T, Field>>;
}[keyof T];

export type UpdateAddressDto = AtLeastOne<Omit<CreateAddressDto, "country_code">> & { country_code?: string };

export type AddressListResponseDto = {
  success: boolean;
  message: string;
  data: readonly AddressDto[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: 15;
    total: number;
  };
};

export type AddressResponseDto = {
  success: boolean;
  message: string;
  data: AddressDto;
};

export type DeleteAddressResponseDto = {
  success: boolean;
  message: string;
};

```

### cart/api/cart-dto.ts

```ts
export type CartCityDto = { id: number; name: string };
export type CartGiftRecipientDto = {
  name: string;
  phone: string;
  city: CartCityDto;
  district: string;
  street_details: string;
};

export type CartLineAvailabilityDto = {
  city_id: number;
  available: number;
  in_stock: boolean;
};

export type CartLineDto = {
  id: number;
  quantity: number;
  personalization: unknown | null;
  stock: { status: "ok" | "low" | "out_of_stock"; available: number };
  availability?: CartLineAvailabilityDto;
  product: {
    id: number;
    name: string;
    slug: string;
    image: string | null;
    personalizable: boolean;
  };
  variant: {
    id: number;
    sku: string;
    attributes: VariantAttributes;
  };
  unit_regular_price: string;
  unit_price: string;
  discount_active: boolean;
  personalization_fee: string;
  line_total: string;
};

export type CartTotalsLineDto = {
  unit_regular_price: string;
  unit_price: string;
  discount_per_unit: string;
  quantity: number;
  line_subtotal: string;
  personalization_fee: string;
  line_total: string;
  discount_active: boolean;
};

export type CartCouponDto = {
  code: string;
  applied: boolean;
  discount: string;
} & (
  | { type?: "fixed" | "percent"; name: string }
  | { type: "affiliate"; name?: string; percent: string }
);

export type CartDataDto = {
  token: string | undefined;
  city: CartCityDto | undefined;
  items_count: number;
  lines_count: number;
  items: readonly CartLineDto[];
  totals: {
    lines: readonly CartTotalsLineDto[];
    items_count: number;
    lines_count: number;
    subtotal: string;
    product_discount_total: string;
    personalization_total: string;
    coupon_discount: string;
    affiliate_discount?: string;
    discount_total?: string;
    taxable_amount?: string;
    amount_due?: string;
    gift_wrap_fee: string;
    shipping_fee: string | null;
    free_shipping: {
      enabled: boolean;
      threshold: string | null;
      qualifies: boolean;
      remaining: string | null;
    };
    total: string;
    vat: { rate: string; included_amount: string };
    currency: string;
  };
  coupon: CartCouponDto | null;
  gift: {
    is_gift: boolean;
    is_anonymous: boolean;
    gift_message: string | null;
    gift_wrap: boolean;
    recipient: CartGiftRecipientDto | null;
  };
};

export type CartResponseDto = { success: boolean; message: string; data: CartDataDto };
export type AddCartItemDto = {
  product_variant_id: number;
  city_id: number;
  quantity: number;
  personalization_text?: string;
  personalization_language?: "ar" | "en";
};
export type UpdateCartItemDto = { quantity: number };
export type ApplyCartCouponDto = { code: string };
export type UpdateCartGiftDto =
  | {
      is_gift: false;
      gift_wrap: boolean;
      is_anonymous: boolean;
      gift_message: string | null;
    }
  | {
      is_gift: true;
      gift_wrap: boolean;
      is_anonymous: boolean;
      gift_message: string | null;
      recipient: {
        name: string;
        phone: string;
        city_id: number;
        district: string;
        street_details: string;
      };
    };

export const cartContractEndpoints = {
  current: "/cart",
  items: "/cart/items",
  merge: "/cart/merge",
  coupon: "/cart/coupon",
  gift: "/cart/gift",
} as const;
import type { VariantAttributes } from "@/lib/variant-attributes";

```

### Wishlist wire response

Unlike the parser's normalized unavailable property, the Laravel wire places unavailable rows inside meta. Available data uses ProductDto. Missing price is not zero-price merchandise.

```ts
type WishlistPageWire = {
  success: boolean; message: string; data: ProductDto[];
  meta: ProductListMetaDto & {
    unavailable?: { id: number; slug: string; name: string; image_url: string | null }[];
  };
};
type WishlistMutationWire = { success: boolean; message: string };
type WishlistCountWire = { success: boolean; message: string; data: { count: number } };
```

### checkout/api/checkout-dto.ts

```ts
export type CheckoutApiResponse<TData> = {
  success: boolean;
  message: string;
  data: TData;
};

type CheckoutQuoteRequestBaseDto = {
  use_points?: "0" | "1";
  city_id: string;
  shipping_method_id?: string;
};

export type CheckoutSavedAddressQuoteRequestDto =
  CheckoutQuoteRequestBaseDto & {
    address_id: string;
  };

export type CheckoutRawAddressQuoteRequestDto =
  CheckoutQuoteRequestBaseDto & {
    "address[recipient_name]": string;
    "address[recipient_phone]": string;
    "address[city_id]": string;
    "address[district]": string;
    "address[street_details]": string;
  };

export type CheckoutQuoteRequestDto =
  | CheckoutSavedAddressQuoteRequestDto
  | CheckoutRawAddressQuoteRequestDto;

export type CheckoutQuoteTotalsLineDto = {
  unit_regular_price: string;
  unit_price: string;
  discount_per_unit: string;
  quantity: number;
  line_subtotal: string;
  personalization_fee: string;
  line_total: string;
  discount_active: boolean;
};

export type CheckoutQuoteTotalsDto = {
  loyalty?: {
    available: number;
    usable: number;
    points_used: number;
    amount_applied: string;
    amount_due: string;
    disabled_reason: string | null;
  } | null;
  amount_due?: string | null;
  lines: readonly CheckoutQuoteTotalsLineDto[];
  items_count: number;
  lines_count: number;
  subtotal: string;
  product_discount_total: string;
  personalization_total: string;
  coupon_discount: string;
  affiliate_discount?: string;
  discount_total?: string;
  taxable_amount?: string;
  gift_wrap_fee: string;
  shipping_fee: string | null;
  free_shipping: {
    enabled: boolean;
    threshold: string | null;
    qualifies: boolean;
    remaining: string | null;
  };
  total: string;
  vat: {
    rate: string;
    amount: string;
  };
  currency: string;
};

export type CheckoutQuoteCouponDto = {
  code: string;
  valid: boolean;
  reason: string | null;
};

export type CheckoutQuoteShippingOptionDto = {
  id: number;
  code: string;
  name: string;
  eta_label: string;
  price: string;
  fee: string;
  is_free: boolean;
  is_pickup: boolean;
};

export type CheckoutQuoteWarehouseDto = {
  id: number;
  name: string;
};

export type CheckoutQuoteLocationDto = {
  in_coverage: boolean;
  city: {
    id: number;
    name: string;
  };
};

export type CheckoutUnavailableLineDto = {
  cart_item_id: number;
  product_name: {
    ar: string;
    en: string;
  };
  requested: number;
  available: number;
  variant_total_requested: number;
};

export type CheckoutQuoteDataDto = {
  totals: CheckoutQuoteTotalsDto;
  shipping_options: readonly CheckoutQuoteShippingOptionDto[];
  fulfillable: boolean;
  warehouse: CheckoutQuoteWarehouseDto | null;
  unavailable_lines: readonly CheckoutUnavailableLineDto[];
  coupon: CheckoutQuoteCouponDto | null;
  location: CheckoutQuoteLocationDto;
};

export type CheckoutQuoteResponseDto =
  CheckoutApiResponse<CheckoutQuoteDataDto>;

export const checkoutContractEndpoints = {
  paymentMethods: "/checkout/payment-methods",
  quote: "/checkout/quote",
  place: "/checkout/place",
  verifyOrder: (orderNumber: string) =>
    `/checkout/orders/${encodeURIComponent(orderNumber)}/verify`,
} as const;

```

### checkout/api/checkout-place-dto.ts

```ts
import type { CheckoutQuoteRequestDto } from "@/features/checkout/api/checkout-dto";
import type { CheckoutOrderLoyalty } from "@/features/checkout/types/checkout.types";

type CheckoutPlaceFieldsDto = {
  shipping_method_id: string;
  payment_method: string;
  "guest[name]"?: string;
  "guest[email]"?: string;
  "guest[phone]"?: string;
};

export type CheckoutPlaceRequestDto = CheckoutQuoteRequestDto &
  CheckoutPlaceFieldsDto;

export type CheckoutVerifyRequestDto = {
  phone: string;
  otp: string;
};

type CheckoutPlaceMoneyBaseDto = {
  subtotal: string;
  discount_total: string;
  shipping_fee: string;
  personalization_total: string;
  gift_wrap_fee: string;
  total: string;
  currency: string;
};

export type CheckoutPlaceMoneyDto = CheckoutPlaceMoneyBaseDto & (
  | { taxable_amount: string; vat: { rate: string; amount: string }; vat_amount?: never }
  | { vat_amount: string; taxable_amount?: never; vat?: never }
);

export type CheckoutPaymentDto = {
  method: string;
  status: string;
  paid_at: string | null;
};

export type CheckoutPaymentHandoffDto = {
  payment_url: string;
  charge_id: string;
  expires_at: string;
};

export type CheckoutPlaceShippingAddressDto = {
  recipient_name: string;
  recipient_phone: string;
  city: { id: number; name: string } | null;
  district: string;
  street_details: string;
};

export type CheckoutPlaceDataDto = {
  loyalty?: CheckoutOrderLoyalty | null;
  id: number;
  order_number: string;
  display_number: string;
  status: string;
  requires_verification: boolean | null;
  payment: CheckoutPaymentDto | null;
  placed_at: string;
  shipping_address: CheckoutPlaceShippingAddressDto;
  money: CheckoutPlaceMoneyDto;
  verification_expires_at: string | null;
};

export type CheckoutPlaceResponseDto = {
  success: boolean;
  message: string;
  data: CheckoutPlaceDataDto;
  meta: {
    payment: CheckoutPaymentHandoffDto | null;
    requires_verification: boolean | null;
    verification_expires_at: string | null;
  } | null;
};

```

### checkout/api/checkout-payment-methods-dto.ts

```ts
export type CheckoutBnpl = Readonly<{
  available: boolean;
  reason: string | null;
  min_amount: string;
  max_amount: string;
  instalments: number;
  instalment_amount: string | null;
}>;

export type CheckoutPaymentMethodsResponseDto = {
  success: boolean;
  message: string;
  data: Record<string, { label: string; icon: string; bnpl?: CheckoutBnpl | null }>;
};

```

### orders/api/orders-dto.ts

```ts
import type { VariantAttributes } from "@/lib/variant-attributes";

export type OrderLoyaltyDto = {
  points_earned: number | null;
  earned_status: string | null;
  available_on: string | null;
  return_window_days: number | null;
  points_redeemed: number | null;
  amount_applied: string | null;
  amount_due: string | null;
  points_returned: number | null;
};

export type OrderListItemDto = {
  country_code?: string;
  order_number: string;
  display_number: string;
  placed_at: string;
  customer_status: string;
  status_label: string;
  total: string;
  currency: string;
  items_count: number;
  first_item: {
    name: string;
    image_url: string | null;
  };
};

export type OrdersPageResponseDto = {
  success: true;
  data: OrderListItemDto[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
};

export type OrderDetailsDto<
  TProductId extends number | null = number,
> = {
  id: number;
  country_code?: string;
  order_number: string;
  loyalty?: OrderLoyaltyDto | null;
  display_number: string;
  status: string;
  customer_status: string;
  requires_verification: boolean | null;
  placed_at: string;
  items: Array<{
    id: number;
    product_id: TProductId;
    product_name: string;
    variant_sku: string | null;
    variant_attributes: VariantAttributes;
    quantity: number;
    unit_price: string;
    discount_amount: string | null;
    line_total: string;
  }>;
  gift: {
    is_gift: boolean;
    is_anonymous: boolean | null;
    gift_message: string | null;
    recipient: {
      name: string | null;
      phone: string | null;
      city: { id: number; name: string } | null;
      district: string | null;
      street_details: string | null;
    } | null;
  } | null;
  shipping_address: {
    recipient_name: string;
    recipient_phone: string;
    city: { id: number; name: string } | null;
    district: string;
    street_details: string;
  };
  shipping_method: {
    id: number | null;
    code: string | null;
    name: string | null;
  } | null;
  money: {
    subtotal: string | null;
    discount_total: string | null;
    shipping_fee: string | null;
    personalization_total: string | null;
    gift_wrap_fee: string | null;
    taxable_amount: string | null;
    vat: { rate: string | null; amount: string | null } | null;
    total: string;
    currency: string;
  };
  payment: {
    method: string | null;
    status: string;
    paid_at: string | null;
  };
  verification_expires_at: string | null;
  timeline: Array<{
    step: string;
    reached: boolean;
    reached_at: string | null;
  }>;
  can_cancel: boolean;
  can_reorder: boolean;
  can_request_return: boolean;
};

export type OrderDetailsResponseDto<
  TProductId extends number | null = number,
> = {
  success: true;
  data: OrderDetailsDto<TProductId>;
};

```

### products/api/product-dto.ts

```ts
import type { VariantAttributes } from "@/lib/variant-attributes";

export type ProductCategoryDto = {
  id: number;
  name: string;
  slug: string;
};

export type ProductWarehouseStockDto = {
  warehouse_id: number;
  /** Available physical stock; caps the PDP product limit. */
  quantity: number;
};

export type ProductImageDto = string;

export type ProductVariantDto = {
  is_sellable?: boolean;
  id: number;
  sku: string;
  attributes: VariantAttributes;
  effective_price: string;
  effective_price_incl_vat: string | null;
  discounted_price: string | null;
  discounted_price_incl_vat: string | null;
  images: readonly ProductImageDto[];
  warehouse_stocks: readonly ProductWarehouseStockDto[];
};

export type ProductDto = {
  country_code?: string;
  currency?: string;
  vat_rate?: number | null;
  available_countries?: readonly string[];
  id: number;
  /** Null or omitted means stock-only; zero prevents adding quantity. */
  max_cart_item_quantity?: number | null;
  sku: string;
  name: string;
  description: string | null;
  slug: string;
  base_price: string;
  discount_percentage: number | null;
  discount_end_at: string | null;
  badges: readonly string[];
  is_personalizable: boolean;
  is_wishlist: boolean;
  personalization_max_length: number | null;
  personalization_languages: readonly string[] | null;
  personalization_fee: string | null;
  viewers_now: number;
  times_ordered: number;
  rating_average: number;
  reviews_count: number;
  images: readonly ProductImageDto[];
  category: ProductCategoryDto | null;
  variants: readonly ProductVariantDto[];
};

export type ProductListMetaDto = {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

export type ProductListResponseDto = {
  success: boolean;
  message: string;
  data: readonly ProductDto[];
  meta: ProductListMetaDto;
};

export type ProductDetailsResponseDto = {
  success: boolean;
  message: string;
  data: ProductDto;
};

export type ProductRecommendationsResponseDto = {
  success: boolean;
  message: string;
  data: readonly ProductDto[];
};

```


## Additional public wire details

/settings/public data requires vat_rate:number>=0, free_shipping_enabled:boolean, free_shipping_threshold:number|null, gift_wrap_enabled:boolean, gift_wrap_fee:number>=0, max_addresses_per_user:positive integer, max_cart_item_quantity:positive integer, otp_resend_cooldown_seconds:number>=0 and currency:string. These are existing configuration fields, not order amounts.

/pages/:slug returns {success:boolean,message:string,data:{id:positive integer,slug:string,title:string,content:string}}. Slug must equal the requested registry slug; content is raw backend HTML handled only by the existing sanitizer. Missing/unpublished page returns 404; empty content remains a deliberate empty-state, not another-country fallback.

/orders/lookup multipart fields: order_number:string and exactly one email:string or phone:E.164 string. The UI supplies a single identity method; it does not authenticate an account through email OTP.

Example Country envelope:

```json
{"success":true,"message":"OK","data":[{"code":"SA","name":{"ar":"السعودية","en":"Saudi Arabia"},"currency":"SAR","languages":["ar","en"],"status":"live","is_main":true,"dial_code":"+966","currency_decimals":2,"vat_rate":15},{"code":"AE","name":{"ar":"الإمارات","en":"United Arab Emirates"},"currency":"AED","languages":["ar","en"],"status":"live","is_main":false,"dial_code":"+971","currency_decimals":2,"vat_rate":5}]}
```

Example address envelope (synthetic identifiers):

```json
{"success":true,"message":"OK","data":{"id":201,"country_code":"AE","label":"Home","recipient_name":"Demo Buyer","recipient_phone":"+971501234567","city":{"id":101,"name":"Dubai","region":{"id":101,"name":"Dubai"}},"district":"Demo district","street_details":"Demo street","is_default":true,"is_serviceable":true,"created_at":"2026-01-01T00:00:00Z"}}
```

Example payment discovery envelope:

```json
{"success":true,"message":"OK","data":{"card":{"label":"Credit card","icon":""},"apple_pay":{"label":"Apple Pay","icon":""}}}
```

Example historical country filter envelope:

```json
{"success":true,"message":"OK","data":[{"code":"AE","name":"United Arab Emirates","count":2},{"code":"SA","name":"Saudi Arabia","count":5}]}
```

Banner wire DTO (public only; admin mapping remains above):

```ts
export type BannerPosition = "hero" | "men" | "gifts" | "loyalty";

export type BannerDto = {
  id: number;
  title: string;
  image_url: string;
  image_url_en?: string | null;
  link_url: string | null;
  product_id: number | null;
  category_id: number | null;
  product_slug: string | null;
  category_slug: string | null;
  sort_order: number;
  position: BannerPosition;
};


```

### Supporting schema aliases

```ts
type VariantAttributes = Readonly<Record<string, string>>;
type CheckoutOrderLoyalty = Readonly<{
  points_earned: number; earned_status: string | null; available_on: string | null;
  return_window_days: number; points_redeemed: number; amount_applied: string;
  amount_due: string; points_returned: number;
}>;
```

All current SA wire types above remain compatible in single-country mode. Country code is optional only where the legacy DTO permits it; multi-country address ownership checks require it. Historical country and currency must be supplied for multi-country orders. Existing token/OTP response fields must stay server-only even though their structural types are documented.

### Query parameters and list validation

CAT-01 optional query fields: category_id and city_id positive integers; min_price/max_price nonnegative numbers in the selected currency with min<=max; new_arrival, on_discount and personalizable flags serialized as 1 when selected (otherwise omitted); page/per_page positive integers; search trimmed string; sort one of newest, price_asc, price_desc, relevance. Unsupported semantic sorts such as best-selling are deliberately omitted pending Laravel approval. Limits and default page sizes must preserve the existing endpoint contract; do not invent a new maximum. Product list pagination has current_page, last_page, per_page, total; city eligibility must be applied before those counts.

ORDER-01 optional status[] values are processing, completed, cancelled; omission means all. country_code selects owned historical orders without changing the shopping store. WISH-01 and ADDR-01 use per_page=15. Reject malformed/foreign IDs and inconsistent pagination with the common safe errors. No pagination is used for country/city directories or method discovery.

Pending storefront integration is deliberately not represented by invented endpoints: authenticated preference sync, GeoIP, shared consent, global deletion/analytics remain approval items until their contracts are supplied. Existing AE public content consumers are now admitted under the explicitly proposed extension below.

## Final completion: proposed extensions to existing endpoints

2026-12-08, based on `1dc8050`. **Proposed for Laravel integration, not a claim of deployed backend support.** Reuse the existing DTOs and authentication. No new gateway, token mechanism, dependency or frontend business-rule service.

| Endpoint | Scope / request | Response and required enforcement |
| --- | --- | --- |
| GET `/blog`, `/blog/{slug}` | Shared; language only, no country header; existing pagination | Existing BlogListDto / BlogPostResponseDto (`features/blog/api/blog-dto.ts`). Shared publication/Arabic fallback, safe existing 404/service errors. |
| GET `/about-us` | `X-Country-Code`, language, no-store | Existing AboutUsDto. Return published content of exactly that country; never substitute Saudi content for absent UAE content. |
| GET `/offers` | Country, language, existing city/page query, optional authenticated personalization | Existing OffersDto: coupons and paginated discounted products. All coupon amounts are in the directory currency of this country; products keep authoritative currency. Filter country eligibility before pagination. |
| POST `/contact-messages` | Country, language; existing public multipart `name,email,phone,subject,message`; no identity or retry | Existing success envelope. Phone accepts supported international +966/+971 E.164 without changing customer identity. Country controls receiving store; validate/rate-limit server-side. Existing safe 422/429/service UX retained. |
| GET `/settings/public` | Existing country-scoped request | Optional `contact_email:string`, `contact_phone:string` in `data`; email syntax and E.164 phone checked before rendering links. Omission preserves existing page structure without fabricated details. BR-15 launch gate must require configured country contact details. |
| GET `/notifications` | Shared authenticated account read, language; no country header | Existing verified paginated empty envelope; unverified populated items remain unavailable. No invented read/unread contract. Never expose another customer's inbox. |
| POST `/orders/{RF-number}/cancel` | Country + existing server-held session; existing empty-body request, no retry | Existing OrderDetails DTO, exact requested order number, immutable historical currency. Verify account ownership, order country and cancellable state atomically; reject foreign-country/missing order using safe existing 403/404 and invalid-state response. |
| GET/POST `/orders/{RF-number}/return-request` | Country + session; POST existing `{reason}` enum only; no retry | Existing OrderReturn DTO; exact order number, new request must be pending. Backend owns eligibility, return window, refunds and duplicate prevention. |
| POST `/products/{id}/reviews` | Country + session; existing rating/comment request, no retry | Existing ProductReviewSubmission DTO. Country identifies purchase context; shared product/review identity must not fork. Backend verifies eligible purchase/duplicate review and rejects invalid ownership. |
| GET `/regions`, `/countries/{code}/cities`; POST `/locations/resolve` | Existing scoped location contracts | Country directory city may optionally carry `region_name:string`; `/regions` supplies canonical region labels. LocationIQ `countrycodes=ae` and reverse `country_code=ae` provide only address suggestions. Backend retains delivery/warehouse authority. |

Mutations still use the existing private server boundary; request country is untrusted, not authorization. The UI only shows order actions when historical country matches active store (legacy absent country means SA). Backend must independently reject mismatches and enforce ownership even for direct requests. Existing safe errors, cancellation and no automatic mutation retries remain unchanged. Cross-country historical viewing does not switch the shopping country.

No reorder endpoint is proposed until target cart, partial-failure/configuration policy and idempotency are agreed. `can_reorder` alone does not define a safe mutation. Shared preference switches and populated notification actions still require frontend implementation as well as contracts. Consent UI/storage/account reconciliation are absent frontend work dependent on US-127, not backend-only. Required consent invariant: one versioned bilingual choice across stores, current-country privacy link, no reprompt solely for country/language change, necessary storage independent of tracking. Account deletion remains protected until global open-order checks and US-152 erasure are agreed.

No mock fixtures were added for these extensions. Lack of mock coverage did not block valid frontend consumers; staging acceptance must validate these proposed contracts. Phone OTP, shared session and verified read-only profile phone remain unchanged.
