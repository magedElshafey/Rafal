# EPIC-12 acceptance traceability — final feature completion

> **Historical fixture assessment:** The owner approved `references/MULTI_COUNTRY_INTEGRATION_GUIDE.pdf` v1.0 on 2026-12-12 as the sole integration and business authority. Earlier classifications below reflect proposed contracts and mock evidence, not current Laravel acceptance. Use [INTEGRATION_STATUS.md](INTEGRATION_STATUS.md) for current verified progress.

## Current completion delta — 2026-12-08

Local and remote `dev` checkpoint: `1dc8050`. This matrix supersedes earlier temporary gates. Sources: User Stories v0.2 (21 Nov), its appendices, and the explicit final completion request. Completed means frontend implementation, not live integration or manual acceptance.

| Feature / source | Classification | Delivered or exact outstanding work |
| --- | --- | --- |
| Blog — US-156 AC-04, Appendix B / EPIC-09 | Frontend completed | Shared list/article routes, navigation and reads in SA/AE; existing localized UI, pagination and metadata reused; no country header on shared reads. |
| Blog publication — US-156 AC-04 | Backend integration required | Return the same shared published articles and language fallback in both stores. |
| About / Contact — US-156 description, Appendix B / US-097, Appendix C / US-096, BR-15 | Frontend completed | Country About read and Contact submission, live-country calling-code selector, E.164 validation, public contact email/phone in the existing support card. |
| Country content population — same source | Backend integration required | Publish About content and populate proposed `contact_email` / `contact_phone` public settings fields. Missing details never substitute Saudi contact data. |
| Offers / public coupons — US-156 description and AC-05, BR-05 | Frontend completed | Country-scoped reads, existing product/coupon presentation, live-store currency for coupon amounts, current locale/city context. |
| Coupon enforcement — US-156 AC-05 | Backend integration required | Country filtering and coupon ownership must be checked again on cart/checkout mutations. |
| Shared settings — BR-08/09, US-153, US-111 AC-04/AS-02 | Frontend partially implemented | Language/logout/settings shell enabled in AE. Preference switches remain disabled. Shared preference read/write, saved account language and account reconciliation still need frontend integration after their contract is supplied. |
| Notifications — BR-09, US-111 AC-04, Appendix B templates | Frontend partially implemented | Shared authenticated read and existing empty/unavailable states enabled. Populated item DTO/rendering, destinations and read/unread actions remain unimplemented; template delivery is backend work. Unknown items never become a fabricated empty inbox. |
| Cancellation / returns / reviews — final request item 5; BR-08, US-153 AC-04, Appendix B orders/returns and shared reviews | Frontend completed | Existing capability-driven forms, pending/error handling and authenticated mutations reused for matching-country orders; return/cancel identity checks preserved. Foreign historical orders stay read-only in the active store. |
| Order action enforcement — same source | Backend integration required | Enforce ownership, historical country, eligibility, return/refund rules and review purchase verification. Reviews retain shared identity. Frontend does not calculate refunds. |
| Reorder — final request item 5; existing `can_reorder` DTO capability | Frontend partially implemented | No existing reorder UI or request consumer to extend. Still needs frontend action, authoritative cart response handling and product-configuration handling; not a backend-only gap. |
| Reorder conflict policy — final request item 5, BR-05/08 | Business decision required | Confirm target cart country, unavailable/changed variants and personalization, partial vs atomic failure, current pricing and duplicate-submit semantics before defining the endpoint/UI. Never replay historical prices. |
| UAE maps — D-20, US-154, US-110 / US-001 | Frontend completed | Existing address/checkout picker supports AE bounds, forward country restriction and reverse-country evidence; missing evidence fails closed. No new geolocation or location state architecture. |
| Delivery coverage — same source, Appendix B cities/warehouses | Backend integration required | Supply consistent country regions/cities and optional `region_name`; backend resolves delivery coverage and warehouse. Provider geography is not delivery authorization. Missing region metadata preserves manual entry. |
| Privacy pages — US-156 AC-02/06, D-12 | Frontend completed | Existing locale-aware privacy links and country policy reads remain isolated. This does not claim a consent banner exists. |
| Localized tracking consent — US-110 AC-08, US-111 AC-07, US-153 AC-07, US-156 AC-06, D-12/13 | Frontend partially implemented | Necessary location/language storage and country privacy destination exist; consent UI, version persistence, revocation and device/account reconciliation are absent and require frontend implementation. |
| Consent base feature — same source, Appendix C / US-127, US-143/152 | Dependency on another epic or user story | Need US-127 lifecycle and shared version/account contract plus its approved Arabic/English copy and interaction specification. v0.2 specifies the country adaptation, not that base UI/contract. Do not create another consent architecture or enable analytics implicitly. |
| Global deletion — US-153 AC-08, BR-08, US-045/152 and explicit protection instruction | Business decision required | Agree cross-country open-order/global deletion contract. Global deletion UI/service integration remains outstanding and protected; analytics erasure also depends on US-152. |
| Loyalty / affiliate — explicit final request | Frontend completed | Saudi-only functionality and AE restrictions intentionally preserved. These are product restrictions, not temporary implementation gates. |

Completion regression: 100/100 focused tests passed. Manual QA deferred. The numbered matrix below retains all 76 criteria and identifies wider backend/native/dashboard dependencies.

Reviewed 2026-12-08 against User Stories v0.2 (21 November 2026), checkpoint `3bc2895`, and approved phone OTP clarification. Each numbered AC below is copied from the supplied document. Automated status means local frontend/contract-fixture evidence, never Laravel or production acceptance. Manual QA is deferred by user instruction.

Status vocabulary: Frontend completed; Frontend partially implemented; Backend integration required; Business decision required; Dependency on another epic or user story. Frontend completed does not certify live backend behavior or deferred manual acceptance.

## US-110 — Choose My Country Store

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 110/01 | Given a first visit from an IP address in the UAE and a live UAE store, when the picker opens, then the UAE is preselected. | Frontend partially implemented | Deterministic SA fallback exists. GeoIP suggestion read/application still needs frontend implementation after the provider contract is agreed. |
| 110/02 | Given a first visit from an IP address in Egypt, when the picker opens, then Saudi Arabia (the main store) is preselected. | Frontend completed | store-foundation: unknown location defaults to SA. |
| 110/03 | Given a visitor in Saudi Arabia who arrives from a campaign link to /ae-ar, when the picker opens, then the UAE is preselected. | Frontend completed | store-foundation: explicit country prefix wins. |
| 110/04 | Given the app was installed from a OneLink to a UAE product, when it opens for the first time, then the UAE is preselected and, after the city, the consent sheet and (on iOS) the tracking permission, the product opens in the UAE store. | Dependency on another epic or user story | Native app, OneLink and OS permission flow. |
| 110/05 | Given the UAE store is a draft, when a shopper opens the picker, then the UAE isn't listed. | Frontend completed | store-directory parser + draft fixture lifecycle. |
| 110/06 | Given a shopper chooses the UAE and Dubai, when the home page loads, then prices are in AED and the web address starts with /ae-ar. | Frontend completed | store-foundation/country-catalogue: AE city and AED projection. |
| 110/07 | Given a Saudi cart with 2 items, when the shopper switches to the UAE and back, then the Saudi cart still has its 2 items. | Frontend completed | storefront-mock + country-commerce: country cart restoration; exact two-item manual case retained. |
| 110/08 | Given a shopper who refused tracking consent, when they switch country, then the consent banner isn't shown again and the chosen country is still kept on the device. | Frontend partially implemented | Necessary store/city cookies exist; shared tracking consent lifecycle not integrated here. |
| 110/09 | Given a signed-in customer chose the UAE on the web, when they sign in to the app on another phone, then the UAE store opens. | Frontend partially implemented | Device cookie exists; account preference read/write and restore still need frontend integration plus a shared backend contract. |
## US-112 — See Prices in My Country's Currency

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 112/01 | Given the worked-example necklace (140.00 SAR and 150.00 AED in Odoo, VAT-exclusive), when the stores show it, then it costs ١٦١٫٠٠ ر.س in the Saudi store and ١٥٧٫٥٠ د.إ in the UAE store. | Frontend completed | country-catalogue: SAR 161.00 and AED 157.50 fixture; Odoo sync itself backend-owned. |
| 112/02 | Given the UAE cart from the worked example, when the cart loads, then the summary shows "شامل ضريبة القيمة المضافة ٨٫٤٥ د.إ". | Frontend partially implemented | Backend VAT rendered; exact 177.50/8.45 worked fixture not reproduced (existing personalization fee differs). |
| 112/03 | Given a product with no price in the UAE pricelist, when a UAE shopper searches for its name, then it isn't in the results. | Frontend completed | storefront-mock: eligible country products filtered before listing. |
| 112/04 | Given a store in a country without VAT, when a product page loads, then no VAT label is shown. | Frontend completed | country-catalogue zero-VAT branch; checkout now suppresses zero-rate row. |
| 112/05 | Given English is chosen in the UAE store, when a price shows, then it reads "AED 157.50". | Frontend completed | country-catalogue English AED display. |
| 112/06 | Given a store priced in KWD, when a price shows, then it has 3 decimals. | Frontend partially implemented | Rendered checkout KWD 12.345 regression passed; no KWD live route/directory fixture. |
| 112/07 | Given a sale price set for the UAE only, when the Saudi store shows the product, then the Saudi price is unchanged and isn't struck through. | Frontend completed | storefront-mock: country sale isolation. |
## US-111 — Switch Between Arabic and English

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 111/01 | Given a shopper on a Saudi product page in Arabic, when they choose English, then the same product opens at its /sa-en address with a left-to-right layout. | Frontend completed | country-catalogue: preserve product and country across language switch; document dir. |
| 111/02 | Given a product without an English description, when it is viewed in English, then the Arabic description is shown. | Frontend completed | storefront-localization + catalogue parsers: Arabic text fallback. |
| 111/03 | Given a banner without English artwork, when the home page loads in English, then that banner isn't shown. | Frontend completed | country-catalogue Home: missing English artwork suppressed. |
| 111/04 | Given a customer who chose English, when their next order is confirmed, then the confirmation email, SMS and push are in English. | Frontend partially implemented | Device language works; shared account-language persistence still needs frontend integration. Backend owns notification templates and delivery language. |
| 111/05 | Given any storefront page on the web, when it loads, then it declares its Arabic and English alternates for search engines. | Frontend partially implemented | Storefront canonical/alternates maintained; exhaustive all-indexable URL QA remains. |
| 111/06 | Given English in the app, when the app restarts, then it opens in English. | Dependency on another epic or user story | Native app restart persistence. |
| 111/07 | Given English is chosen before any consent choice, when the consent banner shows, then it is in English, and the language stays chosen whatever the consent answer. | Frontend partially implemented | Language cookie independent of consent; consent banner not part of implemented scope. |
## US-153 — Use One Account in Every Country

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 153/01 | Given a customer registered in Saudi Arabia with +966 50 123 4567, when they open the UAE store, then they are signed in with the same account. | Frontend completed | country-commerce: one authenticated customer across SA/AE. |
| 153/02 | Given a shopper registering in the UAE store, when the mobile field opens, then +971 is preselected and a UAE mobile number is accepted. | Frontend completed | country-commerce + auth-phone: +971 OTP and immutable verified phone. |
| 153/03 | Given a customer with saved addresses in Riyadh and Dubai, when they check out in the UAE store, then only the Dubai address is offered. | Frontend completed | country-commerce + storefront-mock: address country ownership. |
| 153/04 | Given orders in both countries, when "طلباتي" opens in the UAE store, then only UAE orders show, and the filter shows the Saudi orders in SAR. | Frontend completed | country-commerce: AE default and SA history in SAR. |
| 153/05 | Given a wishlist item not sold in the UAE, when the wishlist opens in the UAE store, then it shows "غير متوفر في الإمارات" and can't be moved to the cart. | Frontend completed | Shared wishlist projection blocks purchase; country-specific label passed browser rerun. |
| 153/06 | Given a customer with a Saudi and a UAE order, when both reach Odoo, then both are linked to the same Odoo contact, the Saudi order in the Saudi company and the UAE order in the UAE company. | Backend integration required | Odoo contact matching and company attribution. |
| 153/07 | Given a customer who accepted tracking in the Saudi store, when they open the UAE store, then the consent banner isn't shown and the same choice applies. | Frontend partially implemented | Consent banner, versioned decision storage and account reconciliation are not implemented. Dependency: US-127; backend persistence/enforcement also required. |
| 153/08 | Given a customer with orders in both countries, when their account deletion completes, then their personal data is erased for both countries and the analytics deletion requests are sent once (US-152). | Business decision required | Global deletion/open-order contract must be agreed (US-045/152). Settings shell is enabled; deletion remains protected. Global deletion UI/integration is still outstanding, not backend-only. |
## US-154 — Check Out with My Country's Payment and Delivery Options

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 154/01 | Given mada isn't enabled in the UAE store, when the payment step opens, then mada isn't offered. | Frontend completed | country-commerce + payment suites: advertised methods; no UAE mada decoration. |
| 154/02 | Given the worked-example UAE cart paid by card, when the payment succeeds, then 177.50 AED is charged through the UAE gateway account. | Backend integration required | Live payment account and exact worked-example amount must be verified in staging. |
| 154/03 | Given a coupon created for Saudi Arabia only, when it is applied in the UAE store, then "كود الخصم غير صحيح" is shown. | Frontend completed | storefront-mock + coupon/affiliate suites: country coupon rejection; Arabic exact copy manual. |
| 154/04 | Given a signed-in customer with 1,000 points, when they check out in the UAE store, then the points card is replaced by "يمكن استخدام نقاط الولاء في متجر السعودية فقط". | Frontend completed | Sprint 04 Saudi-only loyalty notice passed browser rerun; use_points rejected for AE. |
| 154/05 | Given a placed UAE order, when it is sent to Odoo, then the sales order is in the UAE company, uses the UAE pricelist, AED and the 5% tax included in price, has the RF- number as Customer Reference and totals 177.50 AED. | Backend integration required | Odoo order company/pricelist/tax/RF reference. |
| 154/06 | Given a placed UAE order, when staff open it with the UAE selected, then it shows AED amounts and VAT at 5%. | Dependency on another epic or user story | Dashboard order financial detail and backend projection. |
| 154/07 | Given a customer who chose English, when the UAE order is confirmed, then the confirmation page and messages are in English with AED amounts. | Frontend partially implemented | English confirmation consumes historical AED; email/SMS templates backend. |
| 154/08 | Given marketing consent and the worked-example UAE order, when it is confirmed, then each enabled ad platform receives one purchase with value 169.05, currency AED and store code AE. | Dependency on another epic or user story | US-127 consent UI/account reconciliation remains missing frontend work; US-125/128/143 own consent-aware, deduplicated purchase events. |
## US-113 — Add and Launch a Country Store

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 113/01 | Given a new UAE draft, when it is saved, then it appears in the country switch of users assigned to it and not in the shoppers' picker. | Frontend partially implemented | Public draft exclusion verified; dashboard assignment and persisted launch independent. |
| 113/02 | Given the UAE draft isn't mapped in Odoo yet, when the checklist loads, then "ربط Odoo غير مكتمل" shows ✗, the VAT shows "—" and "إطلاق المتجر" is disabled. | Dependency on another epic or user story | Dashboard/Odoo launch checklist. |
| 113/03 | Given the UAE is mapped to its Odoo company and the 5% tax included in price, when the country page loads, then the VAT shows "5% شاملة" and the UAE company's VAT number. | Dependency on another epic or user story | Dashboard/Odoo tax mapping. |
| 113/04 | Given an active UAE payment method that isn't linked to a UAE journal, when the checklist loads, then that item shows ✗. | Dependency on another epic or user story | Payment journal checklist. |
| 113/05 | Given every blocking item passes and no product feed has been built, when the user launches the UAE store, then the launch succeeds and the feed warning stays. | Dependency on another epic or user story | Backend launch transaction and dashboard feedback. |
| 113/06 | Given a launched UAE store, when a shopper opens /ae-ar, then the UAE store opens and the UAE is listed in the picker. | Frontend completed | store-foundation + mock lifecycle: live AE admitted. |
| 113/07 | Given the main store, when its page opens, then "إيقاف" isn't offered. | Dependency on another epic or user story | Dashboard main-store pause prohibition; fixture rejects it. |
| 113/08 | Given a live UAE store with 3 orders in preparation, when it is paused, then those orders continue and no new UAE order can be placed. | Frontend partially implemented | Mock admission rejects new checkout while paused; existing fulfilment backend-dependent. |
## US-155 — Work on One Country at a Time in the Dashboard

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 155/01 | Given a user assigned to Saudi Arabia only, when they sign in, then the country switch is hidden and every screen shows Saudi data. | Dependency on another epic or user story | Dashboard assignment UX/access enforcement. |
| 155/02 | Given a user assigned to both countries with the UAE selected, when they open the orders list, then only UAE orders show, in AED. | Dependency on another epic or user story | Dashboard order scope. |
| 155/03 | Given the UAE is selected, when the user creates a banner, then it is shown only in the UAE store. | Frontend partially implemented | Country content consumption verified; minimal fixture supports edit, not creation/upload. |
| 155/04 | Given a user assigned to Saudi Arabia only, when they open the address of a UAE order, then access is denied. | Dependency on another epic or user story | Dashboard authorization; fixture isolation tested. |
| 155/05 | Given the UAE is selected, when the user edits a product's description, then the change shows in every country (shared data). | Frontend partially implemented | Shared product model/detail preserved; actual description write/sync outside storefront. |
| 155/06 | Given the UAE is selected, when the sales dashboard loads, then its figures are UAE orders only, in AED. | Dependency on another epic or user story | Dashboard analytics. |
| 155/07 | Given the UAE is selected, when the user opens "التكاملات" → "التسويق والتحليلات", then the cards show the UAE settings, a shared account shows "مشترك مع: السعودية", and there is no store selector. | Dependency on another epic or user story | Dashboard integration settings. |
| 155/08 | Given the UAE is selected, when the user opens "سجل المزامنة", then the UAE rows and the shared rows show, each marked with its country or "مشترك". | Dependency on another epic or user story | Dashboard sync log. |
## US-156 — Publish Content for a Specific Country

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 156/01 | Given a banner created with the UAE selected, when the Saudi home page loads, then the banner isn't shown. | Frontend completed | Sprint 04 dashboard banner mutation/public Home isolation test. |
| 156/02 | Given the Saudi returns page copied to the UAE, when the copy is edited, then the Saudi page doesn't change. | Frontend partially implemented | Country legal page reads implemented; copy/write and publish workflow backend/dashboard. |
| 156/03 | Given a new UAE draft, when it is created, then unpublished privacy, terms, returns and shipping pages exist for the UAE and the launch checklist shows them with ✗ until they are published. | Dependency on another epic or user story | Draft legal-copy initialization and launch gates. |
| 156/04 | Given a blog article, when it is published, then it shows in every country. | Frontend completed | Shared Blog route/navigation/read admission implemented for SA/AE without a country header; existing localized article/list UI reused. Laravel publication integration remains to validate. |
| 156/05 | Given a UAE coupon of 20 AED, when a Saudi shopper applies it, then "كود الخصم غير صحيح" is shown. | Frontend completed | storefront-mock country coupons; localized UI remains existing feedback. |
| 156/06 | Given the consent banner in the UAE store, when the shopper opens "سياسة الخصوصية" from it, then the UAE privacy page opens. | Frontend partially implemented | AE privacy route exists; consent UI integration deferred. |
## US-114 — Translate Content into English

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 114/01 | Given a product with an English name, when it is viewed in English, then the English name shows. | Frontend completed | country-catalogue English name. |
| 114/02 | Given a product without English, when the report opens, then it is listed under products with a link to its form. | Dependency on another epic or user story | Dashboard translation report. |
| 114/03 | Given the order-confirmation template has no English version, when a customer who chose English places an order, then the Arabic template is sent. | Backend integration required | Backend template Arabic fallback. |
| 114/04 | Given the Arabic name of a product is emptied, when saved, then it is blocked with "الاسم بالعربية مطلوب". | Dependency on another epic or user story | Dashboard validation. |
| 114/05 | Given a user without translations.manage, when they open the report, then access is denied. | Dependency on another epic or user story | Dashboard translation permission. |
| 114/06 | Given a product without an English title, when the English feed is built (US-151), then the product isn't in it, it is listed there with "لا يوجد عنوان بالإنجليزية", and the report counts it. | Dependency on another epic or user story | Backend product feeds and dashboard report. |
| 114/07 | Given an English name entered in Rafal, when the product's name changes in Odoo and the catalogue syncs (US-076), then the English name is unchanged. | Backend integration required | Odoo synchronization must preserve manual English. |
## US-157 — Choose Where Each Product Is Sold and See Its Country Prices

| AC | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 157/01 | Given the necklace at 140.00 SAR in Odoo and 150.00 AED in the UAE pricelist, when synced, then the Saudi row shows 140.00 and 161.00 SAR and the UAE row 150.00 and 157.50 AED. | Frontend partially implemented | Frontend consumes gross projection; Odoo net/gross computation is backend. |
| 157/02 | Given "متاح في" excludes the UAE, when the UAE pricelist has a price for the product, then the product is hidden in the UAE store and the UAE row shows "غير مفعّل". | Frontend completed | storefront-mock country availability mutation filters AE. |
| 157/03 | Given a variant removed from the UAE pricelist, when synced, then the UAE row shows "بلا سعر", the product is hidden in the UAE store and it is still sold in Saudi Arabia. | Frontend completed | storefront-mock missing-price projection omitted. |
| 157/04 | Given a UAE price that comes from a formula rule, when synced, then the UAE row shows "قاعدة غير مدعومة" and the product is hidden in the UAE (US-141 AC-03). | Frontend completed | storefront-mock unsupported-rule projection omitted. |
| 157/05 | Given a sale price set for the UAE only, when the Saudi store shows the product, then the Saudi price is unchanged. | Frontend completed | storefront-mock country-only sale update. |
| 157/06 | Given "كل الدول" and a country launched later, when its pricelist gets a price for the product, then the product is sold there with no change on the product page. | Frontend partially implemented | All-country eligibility mode exists; routes currently SA/AE only, future currency launch requires extension. |
| 157/07 | Given the UAE pricelist can't be read, when the sync runs, then the UAE keeps its last prices and the sync log (US-137) shows the error under the UAE. | Backend integration required | Last-good Odoo price snapshot and country sync error. |
| 157/08 | Given a price change after an order was placed, when the order is viewed, then it keeps its original price. | Frontend completed | storefront-mock historical order snapshot independent of catalogue price. |

## Cross-cutting and alternative scenarios

- Deep links, draft/paused fallback, picker city reset, unsupported-IP fallback: store-foundation and mock lifecycle coverage; real GeoIP/account preference synchronization remains backend-dependent.
- Price changes/removal and changed checkout: existing 409 reconciliation and purchase guards; live last-price synchronization requires Laravel.
- Existing phone normalization: explicit +966/+971 is never converted when switching stores. Verified profile phone stays read-only; outdated email OTP instructions are superseded. Legacy non-E.164 database migration and duplicate-account reconciliation are backend-owned.
- Duplicate placement/uncertain outcomes: existing in-flight and outcome locks, no mutation retries; true exactly-once charge/order requires backend idempotency/reconciliation approval.
- Global deletion with open orders, cross-device consent, privacy nudges, app language, feeds and attribution remain outside this storefront implementation or backend-dependent.
- Shared blog admission and international Contact form remain unimplemented for AE; do not infer full content parity from Home/checkout.
- No exchange-rate conversion, live Tabby/Tamara integration, foreign-country cancellation/returns/reorder, future-country routes, or new auth architecture introduced.

76 acceptance criteria inventoried. See [MANUAL_QA.md](MANUAL_QA.md) for deferred exact journeys and [BACKEND_HANDOFF.md](BACKEND_HANDOFF.md) for API approval gaps.
