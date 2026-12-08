# Partial Returns — canonical cross-project requirements

Shared-document version: **PR-REQ-0.1.0**. Documentation bootstrap: 2026-12-08.
Source: **Partial Returns User Stories v0.1, 30 November 2026**, preserved in [the original DOCX](references/user-stories-v0.1.docx).

This is the canonical feature text for Storefront, Dashboard, warehouse and backend reuse. The source body below preserves all six stories, all eight sections per story, D-01–D-04, BR-01–BR-17, all acceptance criteria and alternatives, settings, examples and Appendices A–D. Formatting is converted to Markdown; repeated UI constraints are retained where the source assigns them to a story.

Status: requirements transcription, not approval of proposed policies or a final API contract. Phase 00 authorizes documentation only. Source statements about ClickUp describe document usage, not authorization to create tasks.

## Engineering annotations — not changes to source requirements

- Selected technical direction is recorded in [architecture-decisions.md](architecture-decisions.md). It does not confirm proposed business assumptions.
- The consolidated single-page form is the preferred engineering UX, **pending Product Owner confirmation**. The written three-step flow remains below; every selection, reason, attachment, bank and review validation must remain if consolidation is confirmed.
- Partial returns are Phase 1 (D-01). Loyalty, affiliate adjustments and Odoo credit notes apply when their Phase 2 features are live. Whole-order pre-shipment cancellation is unchanged. Exchanges, partial pre-shipment cancellation, staff-created returns and carrier booking remain excluded unless separately approved.
- The source specifies Asia/Riyadh for submission deadlines. UAE financial behavior uses the historical order currency and VAT (US-160 AC-07); non-Saudi bank rules remain unresolved.
- Preserve legacy return records without inventing order lines, quantities or financial allocations. Historical backfill is a backend/finance decision, not a frontend inference.
- Unresolved decisions, including production guest authorization, are registered separately in [architecture-decisions.md](architecture-decisions.md#pending-business-and-contract-decisions).

## Coverage register

| Story | Numbered acceptance criteria | Alternatives |
| --- | --- | --- |
| US-044 | AC-01–09 (9) | AS-01–04 (4) |
| US-158 | AC-01–06 (6) | AS-01–03 (3) |
| US-051 | AC-01–07 (7) | AS-01–02 (2) |
| US-075 | AC-01–05 (5) | AS-01–02 (2) |
| US-159 | AC-01–09 (9) | AS-01–02 (2) |
| US-160 | AC-01–07 (7) | AS-01–02 (2) |
| Total | **43** | **15** |

## Original source content
RAFAL

Partial Returns — User Stories

Order returns · Phase 1 scope change · Storefront (web and apps), admin panel, warehouse panel and backend

| Project | Rafal e-commerce platform |
| --- | --- |
| Feature | Partial returns — change to the Phase 1 returns scope |
| Version | 0.1 — first version |
| Date | 30 November 2026 |
| Prepared by | Business Analysis / Product Owner |
| Scope | 6 user stories: 2 for customers (web and apps), 3 for Rafal staff (admin and warehouse panels), 1 for the refund calculation (backend). 3 rewrite Phase 1 stories and 3 are new. |

## 1. About This Document

This document adds partial returns to the current scope. A customer can return a whole delivered order, one product of it, or only some units of a product. For example, from an order of 5 units of product X and 2 units of product Y, they can return everything, all of X, all of Y, 2 of the 5 units of X, or 1 of the 2 units of Y. Each return is reviewed item by item, received and checked at the warehouse, and refunded for exactly the units that came back.

What changes from Phase 1. US-044 already lets the customer pick items and quantities, but the order moves through the return statuses as one block (Order Lifecycle v0.5: ReturnRequested → ReturnApproved / ReturnRejected → Returned → Refunded), a second return is blocked, staff approve or reject the request as a whole, and the refund of part of an order has no written rule. This version gives each return its own record and statuses, lets an order have several returns over time, lets staff decide each item and quantity, and fixes how the refund of returned units is calculated.

Numbering. The three Phase 1 return stories are rewritten and keep their IDs — US-044 (request a return), US-051 (review a return) and US-075 (receive returned goods) — so the references in other stories stay valid. The new stories take the next free project IDs, US-158 to US-160 (the last ID in use is US-157, in the multi-country stories v0.2). The IDs aren't consecutive because they belong to the project-wide numbering.

Template. Every story follows the project's 8-section template: User Story, Description, Preconditions, Main Flow, UI Components, Post Conditions, Acceptance Criteria, Alternative Scenarios. BR-xx refers to the business rules in section 3 and D-xx to the decisions in section 2. [Proposed] marks a value the client still has to confirm. Arabic labels are the copy used in the Figma designs.

Out of scope. Exchanges (a return is always refunded, never swapped for another item), cancelling part of an order before it ships (cancellation stays whole-order, US-043), store credit or a wallet, return waybills booked through a carrier API, and staff creating a return for a customer who calls or messages Rafal. Appendix D lists them as open items.

Entering the stories in ClickUp

- Summary: the story ID and title, e.g. "[US-044] Request a return for all or part of an order". The rewritten stories replace the text of the existing Phase 1 tasks; the new stories are new tasks.

- Description: sections 1 to 8 of the story, in order.

- Epic: each story stays in its Phase 1 epic — EPIC-02 Customer Account (US-044, US-158), EPIC-04 Admin Panel (US-051, US-159), EPIC-05 Warehouse Panel (US-075), EPIC-06 Integrations Layer (US-160). Priority: as shown in the story header.

- Tags: phase-1, returns, plus web / mobile / admin / warehouse / backend as listed under Platforms.

- Rules (BR-xx) and decisions (D-xx) stay in this document; link it from each story so developers and QA can open it.

## 2. Decisions This Version Is Built On

Decided by the Product Owner on 30 November 2026.

| ID | Decision | Affects |
| --- | --- | --- |
| D-01 | Partial returns are part of Phase 1. They extend the Phase 1 returns; the loyalty, affiliate and credit-note effects apply once those Phase 2 features are live. | All stories |
| D-02 | Order fees — shipping and gift wrapping — are refunded only when the whole order comes back and every returned unit was Rafal's fault (damaged, not as described or an engraving error, as confirmed by staff). The cash-on-delivery fee is never refunded. | BR-10, US-159, US-160 |
| D-03 | An order can have several returns over time, but only one open at a time. Once a return is closed, a new one can cover the remaining units while the return window is open. | BR-04, US-044, US-158 |
| D-04 | Staff review each returned item: they approve all, part or none of the requested quantity of each line, with a reason for what they reject. | BR-07, US-051 |

## 3. Business Rules

### 3.1 Settings and example values

Values used in the rules, the worked example and the acceptance criteria. Values marked [Proposed] are held as store settings so they can change without development.

| Setting | Value in this document | Where it is set |
| --- | --- | --- |
| Return window | 7 days after the delivery date: requests until 23:59 (Asia/Riyadh) on the 7th day after delivery | Existing store setting (Phase 1 US-044) |
| Review time shown to the customer | 2 business days [Proposed] | Store setting |
| Approved return not received | Cancelled automatically 14 days after approval [Proposed] | Store setting (BR-14) |
| Photos per returned line | Up to 4; JPG, PNG or HEIC; up to 5 MB each | Existing (Phase 1 US-044) |
| Rafal-fault reasons | المنتج تالف أو معيب / المنتج مختلف عن الوصف / خطأ في النقش | Fixed list (BR-05) |
| Other reasons | لم يعد مطلوباً / سبب آخر | Fixed list (BR-05) |
| Refund method | Online payment: the original method. Cash on delivery: bank transfer to the customer's IBAN | BR-11 |
| Order fees in the examples | Shipping 25.00 SAR; gift wrapping 15.00 SAR; cash-on-delivery fee 10.00 SAR | Existing settings (US-059, US-063) |

### 3.2 Business rules

| ID | Rule | Definition |
| --- | --- | --- |
| BR-01 | What can be returned | A customer can return all or part of a delivered order: any product line, and any number of its units from 1 to the line's returnable quantity. Returning the whole order is the same request with every unit selected ("‎تحديد كل المنتجات‎"). A return is always refunded; there are no exchanges. |
| BR-02 | Returnable quantity | For each line: returnable quantity = delivered units − units in the open return − units approved, received or refunded in earlier returns. Units rejected at review, or in a cancelled return, become returnable again while the window is open. Units received and excluded at refund (BR-08) don't. A line with a returnable quantity of 0 is shown but can't be selected. |
| BR-03 | Return window | A return can be submitted until 23:59 (Asia/Riyadh) on the 7th day after the date the order became Delivered (store setting). The window limits submission only: a return submitted in time is reviewed, received and refunded even after the window ends. |
| BR-04 | One open return at a time (D-03) | A return is open from submission until it is Refunded, Rejected or Cancelled. While a return is open, the customer can't start another one on the same order. After it closes, a new return can cover the remaining returnable units if the window is still open. There is no other limit on the number of returns per order. |
| BR-05 | Reasons and photos | The customer gives one reason per line. Rafal-fault reasons: "‎المنتج تالف أو معيب‎", "‎المنتج مختلف عن الوصف‎", "‎خطأ في النقش‎". Other reasons: "‎لم يعد مطلوباً‎" and "‎سبب آخر‎" (with a note). A Rafal-fault reason needs at least one photo, up to 4 per line. |
| BR-06 | Engraved items [Proposed] | Units with engraving or other personalisation can be returned only for a Rafal-fault reason. Such a line offers only those three reasons and shows "‎المنتجات المنقوشة تُسترجع فقط في حال وجود عيب أو خطأ في النقش‎". This is the proposal in Phase 1 US-044 AS-01; the Returns & Refunds page (US-096) must say the same. |
| BR-07 | Item-by-item review (D-04) | Staff with returns.manage decide each line: approved units from 0 to the requested units, with a reason for any rejected part, which the customer sees. For each approved line, staff confirm whether the fault is Rafal's ("‎الخطأ من رافال‎"), prefilled from the customer's reason. Result: every requested unit approved → Approved; some → Partially approved; none → Rejected, and the return closes. |
| BR-08 | Receipt and refundable units | The warehouse records, for each approved line, the units received, split into "‎صالح لإعادة البيع‎", "‎تالف‎" and "‎غير مطابق‎" (not the item sold, or not in the condition the customer described). Units not received aren't refunded. At refund, staff with orders.refund can exclude received units with a reason (for example, used or damaged by the customer); "‎غير مطابق‎" units are excluded by default. Refundable units = received units − excluded units. |
| BR-09 | Refund for returned units | Every order line stores its paid amount L at placement: (unit price + engraving fee per unit) × quantity − the share of the order discount (coupon or affiliate code) allocated to the line (US-160). The refund for k of the line's n units = L × k ÷ n, rounded half up to the halala. When a return covers the line's last unrefunded units, its refund = L − the amount already refunded on that line, so the refunds of a line always add up to L exactly. Amounts include VAT at the rate stored on the order. |
| BR-10 | Order fees (D-02) | Shipping and gift wrapping are refunded only with the return that makes every unit of the order refunded, and only if every refunded unit of the order was confirmed as Rafal's fault (BR-07). The cash-on-delivery fee is never refunded. Return shipping isn't charged in Rafal: for Rafal-fault lines, Rafal arranges the collection at its own cost; for other reasons, the customer sends the items at their own cost, as the return instructions explain. |
| BR-11 | Refund method | Online payments (mada, Visa / Mastercard, Apple Pay) are refunded to the original method through the gateway, one partial refund per return (US-079). Cash-on-delivery orders are refunded by bank transfer to the IBAN the customer enters in the return request; staff make the transfer outside Rafal and record its reference. Refunds are always in the order's currency. Phase 2: the part paid with loyalty points comes back as points (loyalty BR-09). |
| BR-12 | Refund timing and cap | A refund is issued only after the return is received (US-075), by a user with orders.refund, once per return. The total refunded on an order can never exceed the amount paid for it. |
| BR-13 | Return and order statuses | Each return has its own status (section 3.3). Returns no longer change the order's status: the order stays Delivered while returns run, becomes Completed when the window has ended and no return is open, and becomes Refunded when every unit has been refunded (Appendix C). The order shows a return label: "‎إرجاع قيد المعالجة‎" while a return is open; otherwise "‎مرتجع بالكامل‎" when every unit is refunded, or "‎مرتجع جزئياً‎" when some are. |
| BR-14 | Cancelling a return | The customer can cancel a return while it is "‎بانتظار المراجعة‎". Rafal cancels an approved return automatically when its receipt hasn't been confirmed within 14 days of approval [Proposed], and tells the customer. Either way, the units become returnable again while the window is open. |
| BR-15 | Loyalty and affiliate (Phase 2) | Each refund triggers the loyalty adjustment (loyalty BR-09: the points portion comes back as points, and earned points are recalculated on what was kept) and the affiliate commission recalculation (affiliate BR-09). Points and commission of an order stay pending while any of its returns is open (loyalty BR-06, affiliate BR-08). |
| BR-16 | Odoo | Each confirmed receipt creates one Odoo return for the received sellable and damaged units: sellable to stock, damaged to the damaged-returns location (US-136, OD-13). "‎غير مطابق‎" units aren't sent to Odoo. From Phase 2, each refund creates one credit note for the refunded lines, amounts and any refunded fees (US-084). |
| BR-17 | Notifications | The customer gets SMS, push and email at each return step: submitted, approved, partially approved, rejected, received, refunded and cancelled. The order manager is notified of new returns and of returns ready for refund; the warehouse sees approved returns in "‎المرتجعات المتوقعة‎". |

### 3.3 Return statuses

A return moves through these statuses. The order keeps its own status (BR-13).

| Status | Customer label | Admin label | Meaning and next status |
| --- | --- | --- | --- |
| Requested | بانتظار المراجعة | جديد | Sent by the customer. Next: Approved, Partially approved, Rejected or Cancelled (by the customer). |
| Approved | تمت الموافقة | مقبول | Every requested unit approved; waiting for the items. Next: Received or Cancelled (BR-14). |
| Partially approved | تمت الموافقة جزئياً | مقبول جزئياً | Some units approved, the rest rejected with a reason. Next: Received or Cancelled (BR-14). |
| Rejected | مرفوض | مرفوض | Closed: no unit approved, or every received unit excluded at refund. |
| Received | تم استلام المنتجات | جاهز للاسترداد | The warehouse confirmed receipt. Next: Refunded. A gateway failure adds the flag "‎فشل الاسترداد‎". |
| Refunded | تم الاسترداد | تم الاسترداد | Closed: refund issued for the refundable units. |
| Cancelled | ملغي | ملغي | Closed by the customer before review, or automatically after 14 days without receipt. |

### 3.4 Worked example

Order RF-10517, paid by mada and delivered on 1 Dec 2026, with the coupon RAFAL10 (10% off products). The same numbers are used in the acceptance criteria.

| Order line | Units | SAR |
| --- | --- | --- |
| Product X — ‎أساور رجالي جلد‎, 90.00 each | 5 | 450.00 |
| Product Y — ‎سلسلة فضة بالاسم‎, 130.00 + engraving 20.00 each | 2 | 300.00 |
| Coupon RAFAL10 — 10%: −45.00 on X, −30.00 on Y |  | −75.00 |
| Shipping |  | 25.00 |
| Total paid (VAT included 91.30) |  | 700.00 |

- Paid line amounts (BR-09): X: L = 450.00 − 45.00 = 405.00 (81.00 a unit). Y: L = 300.00 − 30.00 = 270.00 (135.00 a unit).

- Return R1 — 2 units of X, "‎لم يعد مطلوباً‎": approved and received in sellable condition. Refund = 405.00 × 2 ÷ 5 = 162.00 SAR (VAT 21.13) to the mada card. Shipping isn't refunded (BR-10). R1 closes as Refunded; the order shows "‎مرتجع جزئياً‎".

- Return R2 — opened after R1 closed, inside the window: 3 units of X ("‎لم يعد مطلوباً‎") and 2 units of Y ("‎خطأ في النقش‎"). Staff approve the 3 units of X and 1 unit of Y, and reject the other unit of Y with "‎الصور لا توضح العيب‎": R2 is Partially approved. The warehouse receives 3 units of X (sellable) and 1 unit of Y (damaged). Refund: X covers its last units, so 405.00 − 162.00 = 243.00; Y = 270.00 × 1 ÷ 2 = 135.00; total 378.00 SAR (VAT 49.30).

- After R2: 540.00 SAR refunded of 700.00; one unit of Y kept; the order shows "‎مرتجع جزئياً‎". If the customer returned that unit later, inside the window, for an engraving error, its refund would be 270.00 − 135.00 = 135.00 and the order would become Refunded ("‎مرتجع بالكامل‎"). The 25.00 SAR shipping would still not be refunded, because the R1 units weren't Rafal's fault (BR-10).

## 4. Story Index

| ID | Story | Platforms | Status | Priority |
| --- | --- | --- | --- | --- |
| US-044 | Request a return for all or part of an order | Storefront web and mobile apps; backend | Rewritten | Must |
| US-158 | Follow my returns and cancel an open one | Storefront web and mobile apps | New | Must |
| US-051 | Review a return item by item | Admin panel (web — no Figma design yet) | Rewritten | Must |
| US-075 | Receive returned goods by product and quantity | Warehouse panel (web — no Figma design yet) | Rewritten | Must |
| US-159 | Issue the refund for a received return | Admin panel (web — no Figma design yet); backend | New | Must |
| US-160 | Work out the refund for returned units | Backend | New | Must |

Customer stories: US-044 and US-158. Staff stories: US-051, US-075 and US-159. Refund calculation: US-160. Suggested build order: US-160, US-044, US-051, US-075, US-159, US-158.

## 5. Customer Stories — Storefront (Web and Apps)

Customers request a return for any part of a delivered order, follow each return and cancel it while it is still waiting for review.

### US-044 — Request a return for all or part of an order

| Feature | F2.4F Order Tracking — returns |
| --- | --- |
| Status | Rewrites the Phase 1 story |
| Priority | Must |
| Platforms | Storefront web and mobile apps; backend |
| Source | Rewrites Phase 1 US-044 (RAF-538 decision; Order Lifecycle v0.5; design gap review B2); decisions D-01 and D-03 |

#### 1. User Story

As a customer, I want to return a whole delivered order, a whole product line or only some units of a product, so that I get a refund for exactly what I send back.

#### 2. Description

Applies BR-01 to BR-06, BR-09 to BR-11 and BR-17. On a delivered order inside the return window, "‎طلب إرجاع‎" opens a three-step request: choose products and quantities, give a reason for each product, then review the estimated refund and send. Each line shows how many units can still be returned (BR-02), so a customer who returned 2 of 5 units earlier sees 3.

The estimate comes from the refund calculation (US-160) and is shown as an estimate: the final amount depends on the review and on what the warehouse receives. Staff review the request (US-051); the refund is issued only after the items are received (US-075, US-159).

#### 3. Preconditions

- The order is Delivered and the return window is open (BR-03).

- No other return of the order is open (BR-04).

- At least one line has a returnable quantity above 0 (BR-02).

- The customer is signed in and owns the order, or opened it through guest order lookup (US-022). For a gift order, the buyer requests the return.

#### 4. Main Flow

- On order details, the customer taps "‎طلب إرجاع‎". The page shows "‎يمكنك طلب الإرجاع حتى {التاريخ}‎".

- Step 1 "‎اختر المنتجات‎": each line shows the image, name, variant, engraving text, "‎الكمية المستلمة: {العدد}‎" and "‎متاح للإرجاع: {العدد}‎". The customer ticks lines and sets the quantity with the stepper; a ticked line starts at its full returnable quantity. "‎تحديد كل المنتجات‎" ticks every returnable line at its full returnable quantity.

- The customer taps "‎متابعة‎".

- Step 2 "‎سبب الإرجاع‎": for each selected line, the customer picks a reason; engraved lines offer only the Rafal-fault reasons (BR-06). For a Rafal-fault reason, the customer adds at least one photo. Notes are optional, except for "‎سبب آخر‎".

- The customer taps "‎متابعة‎".

- Step 3 "‎مراجعة الطلب‎": the system shows the selected units, the estimated refund per line and in total (US-160), the fees note, and the refund method: the original card or wallet or, for cash on delivery, the IBAN and account-holder fields.

- The customer taps "‎إرسال طلب الإرجاع‎". The system checks the window and the returnable quantities again, creates the return with the status Requested and a reference made of the order number, "R" and a sequence (e.g. RF-10517-R1), and stores the reason, photos and notes of each line.

- The system shows "‎تم إرسال طلب الإرجاع‎" with the reference and "‎سنراجع طلبك خلال يومي عمل‎", notifies the customer by SMS, push and email, and notifies the order manager (US-051).

#### 5. UI Components

Step 1 — choose products

| # | Name | Type | Constraints | Validations |
| --- | --- | --- | --- | --- |
| 1 | تحديد كل المنتجات | checkbox | Ticks every returnable line at its full returnable quantity | N/A |
| 2 | Line checkbox | checkbox | Disabled with "‎تم إرجاع كل الكمية‎" when the returnable quantity is 0 | At least one line — "‎يرجى اختيار منتج واحد على الأقل‎" |
| 3 | الكمية المستلمة: {العدد} / متاح للإرجاع: {العدد} | label | Delivered units and returnable units (BR-02) | N/A |
| 4 | Quantity | stepper | From 1 to the returnable quantity; starts at the returnable quantity | N/A |
| 5 | {المبلغ} ر.س للقطعة | label | Paid amount per unit (US-160) | N/A |
| 6 | متابعة | button | Disabled until a line is selected | N/A |

Step 2 — reasons

| # | Name | Type | Constraints | Validations |
| --- | --- | --- | --- | --- |
| 1 | سبب الإرجاع | dropdown per line | ‎المنتج تالف أو معيب / المنتج مختلف عن الوصف / خطأ في النقش / لم يعد مطلوباً / سبب آخر‎; engraved lines: the first three only | Required — "‎يرجى اختيار سبب الإرجاع‎" |
| 2 | المنتجات المنقوشة تُسترجع فقط في حال وجود عيب أو خطأ في النقش | info label | Engraved lines only | N/A |
| 3 | الصور | file upload | Up to 4; JPG, PNG or HEIC; up to 5 MB each | Required for Rafal-fault reasons — "‎يرجى إرفاق صورة واحدة على الأقل‎"; too large — "‎حجم الصورة أكبر من ٥ ميجابايت‎" |
| 4 | ملاحظات | textarea | Up to 500 characters | Required for "‎سبب آخر‎" — "‎يرجى توضيح سبب الإرجاع‎" |

Step 3 — review and send

| # | Name | Type | Constraints | Validations |
| --- | --- | --- | --- | --- |
| 1 | Returned items | list | Product, units, reason and estimated amount per line | N/A |
| 2 | المبلغ المتوقع استرداده | label | Sum of the lines (US-160); fees only when BR-10 applies | N/A |
| 3 | رسوم الشحن لا تُسترد إلا عند إرجاع الطلب كاملاً بسبب خطأ من رافال | info label | Shown when the order has shipping or gift wrapping | N/A |
| 4 | طريقة الاسترداد | label | e.g. "‎بطاقة مدى •••• ٤٣٢١‎"; for cash on delivery "‎تحويل بنكي‎" | N/A |
| 5 | رقم الآيبان | text input | Cash on delivery only; country prefix and checksum (SA + 22 digits for Saudi Arabia); masked after sending | Required — "‎يرجى إدخال رقم الآيبان‎"; invalid — "‎رقم الآيبان غير صحيح‎" |
| 6 | اسم صاحب الحساب | text input | Cash on delivery only; up to 70 characters | Required — "‎يرجى إدخال اسم صاحب الحساب‎" |
| 7 | إرسال طلب الإرجاع | button | N/A | N/A |

#### 6. Post Conditions

- A return exists with the status Requested, its lines (requested units, reason, photos, notes) and, for cash on delivery, the IBAN stored encrypted.

- The order shows "‎إرجاع قيد المعالجة‎"; its points and commission stay pending (BR-15).

- The customer and the order manager are notified.

#### 7. Acceptance Criteria

- AC-01: Given the worked-example order delivered on 1 Dec 2026, when the customer opens it on 8 Dec 2026 at 23:00, then "‎طلب إرجاع‎" is shown; on 9 Dec 2026 it is hidden and "‎انتهت مدة الإرجاع لهذا الطلب‎" is shown.

- AC-02: Given no earlier return, when the customer selects product X and sets the quantity to 2, then step 3 shows an estimated refund of 162.00 SAR.

- AC-03: Given R1 refunded 2 units of X, when the customer starts a new return, then X shows "‎متاح للإرجاع: ٣‎" and the stepper stops at 3.

- AC-04: Given the customer taps "‎تحديد كل المنتجات‎", when step 1 updates, then every line with a returnable quantity is selected at its full returnable quantity.

- AC-05: Given an engraved line, when its reason list opens, then only the three Rafal-fault reasons are offered.

- AC-06: Given the reason "‎خطأ في النقش‎" and no photo, when the customer taps "‎متابعة‎", then the step is blocked with "‎يرجى إرفاق صورة واحدة على الأقل‎".

- AC-07: Given a return of the order is open, when order details open, then "‎طلب إرجاع‎" isn't shown and no new return can be started.

- AC-08: Given a cash-on-delivery order, when the customer enters an IBAN with a wrong checksum, then sending is blocked with "‎رقم الآيبان غير صحيح‎".

- AC-09: Given a valid request, when it is sent, then the return gets the reference RF-10517-R1 and the status Requested, and the order shows "‎إرجاع قيد المعالجة‎".

#### 8. Alternative Scenarios

- AS-01 – Window ends while the customer is filling the request: On sending: "‎انتهت مدة الإرجاع لهذا الطلب‎"; nothing is created.

- AS-02 – Returnable quantity changed meanwhile (e.g. on another device): On sending, the system checks again and asks the customer to adjust: "‎تغيّرت الكميات المتاحة للإرجاع، يرجى المراجعة‎".

- AS-03 – Photo upload fails: The photo shows "‎فشل الرفع‎" with a retry; required photos must upload before sending.

- AS-04 – Every unit already returned: "‎طلب إرجاع‎" is hidden; the order shows "‎مرتجع بالكامل‎".

### US-158 — Follow my returns and cancel an open one

| Feature | F2.4F Order Tracking — returns |
| --- | --- |
| Status | New story |
| Priority | Must |
| Platforms | Storefront web and mobile apps |
| Source | New; replaces the order-level return labels of US-032 (Order Lifecycle v0.5); decision D-03 |

#### 1. User Story

As a customer, I want to see each return of my order with what was approved, received and refunded, so that I know where my money is and what I can still return.

#### 2. Description

Applies BR-04, BR-13, BR-14 and BR-17. Order details get a "‎المرتجعات‎" section with one card per return, newest first. Each card shows its reference, date and status, the units requested and approved for each product, any rejection reason, the return instructions while the items are expected, and the refund amount and method once refunded.

The order's product list shows the returned units of each line ("‎تم إرجاع ٢ من ٥‎"), and the orders list and the order header show the order's return label (BR-13). While a return is "‎بانتظار المراجعة‎", the customer can cancel it.

#### 3. Preconditions

- The order has at least one return.

- The customer is signed in and owns the order, or opened it through guest order lookup (US-022).

#### 4. Main Flow

- The customer opens "‎طلباتي‎"; an order with returns shows its return label next to the order status.

- The customer opens the order; the header shows the order status and the return label.

- The "‎المرتجعات‎" section lists each return: reference, date, status label (section 3.3) and a step tracker: ‎تم الإرسال ← المراجعة ← استلام المنتجات ← الاسترداد‎.

- Each card lists its products with "‎مطلوب: {العدد}‎" and, after review, "‎مقبول: {العدد}‎" and "‎مرفوض: {العدد}‎" with the reason.

- After approval, the card shows the return instructions; after the refund, "‎تم استرداد {المبلغ} ر.س إلى {طريقة الدفع}‎" and the refund date.

- If the return is "‎بانتظار المراجعة‎", the customer can tap "‎إلغاء طلب الإرجاع‎" and confirm; the return becomes Cancelled.

- When no return is open, the window is open and units are still returnable, the section shows "‎طلب إرجاع منتجات أخرى‎", which opens US-044.

#### 5. UI Components

Orders list and order header

| # | Name | Type | Constraints | Validations |
| --- | --- | --- | --- | --- |
| 1 | إرجاع قيد المعالجة / مرتجع جزئياً / مرتجع بالكامل | badge | Order return label (BR-13); none when the order has no return | N/A |

Order details — products and returns

| # | Name | Type | Constraints | Validations |
| --- | --- | --- | --- | --- |
| 1 | تم إرجاع {العدد} من {العدد} | label per line | Refunded units of the line | N/A |
| 2 | Return card | card | Reference, date, status label, step tracker; newest first | N/A |
| 3 | مطلوب / مقبول / مرفوض | labels per product | Requested, approved and rejected units; the rejection reason below | N/A |
| 4 | تعليمات الإرجاع | text | Shown while Approved or Partially approved | N/A |
| 5 | تم استرداد {المبلغ} ر.س إلى {طريقة الدفع} | label | Shown when Refunded; for cash on delivery "‎إلى حسابك البنكي •••• {آخر ٤ أرقام}‎" | N/A |
| 6 | إلغاء طلب الإرجاع | button + dialog | Requested only; dialog "‎هل تريد إلغاء طلب الإرجاع؟‎" with "‎نعم، إلغاء‎" and "‎تراجع‎" | N/A |
| 7 | طلب إرجاع منتجات أخرى | button | No open return, window open, returnable units left | N/A |

#### 6. Post Conditions

- No data changes, except a cancellation: the return is Cancelled, its units become returnable again, the order label is updated and the order manager is notified.

#### 7. Acceptance Criteria

- AC-01: Given R1 was refunded 162.00 SAR, when the customer opens the order, then the order shows "‎مرتجع جزئياً‎", product X shows "‎تم إرجاع ٢ من ٥‎" and the R1 card shows "‎تم استرداد ١٦٢٫٠٠ ر.س إلى بطاقة مدى •••• ٤٣٢١‎".

- AC-02: Given R2 was partially approved, when the customer opens it, then product Y shows "‎مطلوب: ٢ — مقبول: ١ — مرفوض: ١‎" with the rejection reason, and the card shows "‎تمت الموافقة جزئياً‎" and the return instructions.

- AC-03: Given a return "‎بانتظار المراجعة‎", when the customer cancels it, then it shows "‎ملغي‎", its units become returnable again and "‎طلب إرجاع منتجات أخرى‎" appears while the window is open.

- AC-04: Given an approved return, when the customer opens it, then "‎إلغاء طلب الإرجاع‎" isn't shown.

- AC-05: Given every unit of the order was refunded, when the orders list loads, then the order shows "‎مرتجع بالكامل‎".

- AC-06: Given a return changes status, when the change is saved, then the customer gets SMS, push and email, and the push opens the order details on that return card.

#### 8. Alternative Scenarios

- AS-01 – Staff reviewed the return while the customer was cancelling: The cancellation is refused: "‎تمت مراجعة طلب الإرجاع ولا يمكن إلغاؤه‎".

- AS-02 – Refund failed at the gateway (US-159): The card keeps "‎تم استلام المنتجات‎" and shows "‎جارٍ معالجة الاسترداد‎"; the failure isn't shown to the customer.

- AS-03 – Guest order: The same section shows on the guest order lookup page (US-022).

## 6. Staff Stories — Admin and Warehouse Panels

Staff review each returned item, the warehouse records what came back, and a user with the refund permission refunds what was received.

### US-051 — Review a return item by item

| Feature | F4.3F Order Management — returns |
| --- | --- |
| Status | Rewrites the Phase 1 story |
| Priority | Must |
| Platforms | Admin panel (web — no Figma design yet) |
| Source | Rewrites Phase 1 US-051 (RAF-546 decision; Order Lifecycle v0.5); decision D-04. The refund part moves to US-159. |

#### 1. User Story

As a staff member with returns.manage, I want to approve or reject each returned product and quantity, so that customers are refunded only for what qualifies and know why the rest was refused.

#### 2. Description

Applies BR-05 to BR-07, BR-10 and BR-17. Return requests (US-044) arrive in "‎طلبات الإرجاع‎", oldest first. For each line the user sets the approved units (0 to the requested units), gives a reason for any rejected part, and confirms whether the fault is Rafal's, which decides who pays for the collection and whether order fees can be refunded (BR-10). The estimated refund updates as the user decides.

One decision closes the review: Approved, Partially approved or Rejected. Approved units appear to the warehouse as an expected return (US-075).

#### 3. Preconditions

- The user has returns.manage.

- The return is Requested.

#### 4. Main Flow

- The user opens "‎طلبات الإرجاع‎": reference, order number, customer, units, estimated amount, status and waiting time; filters by status, date and warehouse.

- The user opens a return: order summary, earlier returns of the order and, for each line, the product, engraving text, purchased and requested units, reason, photos and notes.

- For each line the user sets "‎الكمية المقبولة‎"; when it is below the requested units, the user picks or writes a rejection reason. "‎الخطأ من رافال‎" is prefilled from the customer's reason and can be changed.

- When any unit is approved, the user completes the return instructions, prefilled with the collection template (Rafal's fault) or the send-by-customer template.

- The user taps "‎حفظ القرار‎"; a dialog summarises "‎الموافقة على {العدد} قطعة ورفض {العدد} قطعة‎" and the estimated refund.

- On confirm, the system sets the return to Approved, Partially approved or Rejected, writes the history and the audit log, notifies the customer (BR-17) and, when units are approved, adds the expected return to the order's warehouse (US-075).

#### 5. UI Components

Returns list

| # | Name | Type | Constraints | Validations |
| --- | --- | --- | --- | --- |
| 1 | Return row | table row | Reference, order, customer, units, estimated amount, status, waiting time; oldest first | N/A |
| 2 | Filters | dropdowns + date range | Status, date, warehouse | N/A |

Return review

| # | Name | Type | Constraints | Validations |
| --- | --- | --- | --- | --- |
| 1 | Photos | gallery | Click to enlarge | N/A |
| 2 | الكمية المقبولة | stepper per line | From 0 to the requested units; starts at the requested units | N/A |
| 3 | سبب الرفض | dropdown + text | Shown when approved < requested: "‎الصور لا توضح العيب‎" / "‎المنتج المنقوش يُسترجع فقط عند وجود عيب‎" / "‎سبب آخر‎"; up to 250 characters; sent to the customer | Required — "‎يرجى إدخال سبب الرفض‎" |
| 4 | الخطأ من رافال | checkbox per line | Prefilled: ticked for Rafal-fault reasons | N/A |
| 5 | تعليمات الإرجاع | textarea | Up to 500 characters; template by fault; sent to the customer | Required when any unit is approved — "‎يرجى إدخال تعليمات الإرجاع‎" |
| 6 | المبلغ المتوقع استرداده | label | Recalculated from the approved units (US-160) | N/A |
| 7 | حفظ القرار | button + confirm dialog | N/A | N/A |

#### 6. Post Conditions

- The return is Approved, Partially approved or Rejected; each line stores its approved units, rejection reason and fault.

- History and audit log written; the customer is notified; the expected return is created for approved units.

#### 7. Acceptance Criteria

- AC-01: Given R2 requests 3 units of X and 2 of Y, when the user approves 3 X and 1 Y and rejects 1 Y with "‎الصور لا توضح العيب‎", then R2 becomes Partially approved and the customer sees the reason against Y.

- AC-02: Given the user sets every line to 0, when saved, then the return becomes Rejected and closes, and its units are returnable again while the window is open.

- AC-03: Given a line with fewer approved than requested units, when saved without a rejection reason, then saving is blocked with "‎يرجى إدخال سبب الرفض‎".

- AC-04: Given approved units, when saved without return instructions, then saving is blocked with "‎يرجى إدخال تعليمات الإرجاع‎".

- AC-05: Given the reason "‎لم يعد مطلوباً‎", when the review opens, then "‎الخطأ من رافال‎" isn't ticked and the instructions use the send-by-customer template.

- AC-06: Given the user approves 1 of the 2 units of Y, when the estimate updates, then it shows 135.00 SAR for Y.

- AC-07: Given the customer cancelled the return while it was open in the panel, when the user saves, then saving is refused with "‎تم إلغاء طلب الإرجاع من العميل‎".

#### 8. Alternative Scenarios

- AS-01 – Two users review the same return: The second save is refused: "‎تمت مراجعة طلب الإرجاع من مستخدم آخر‎".

- AS-02 – The customer's reason doesn't match the photos (e.g. "‎لم يعد مطلوباً‎" with a visible defect): The user ticks "‎الخطأ من رافال‎"; the customer's reason stays on record.

### US-075 — Receive returned goods by product and quantity

| Feature | F5.2F Order Fulfilment — returns |
| --- | --- |
| Status | Rewrites the Phase 1 story |
| Priority | Must |
| Platforms | Warehouse panel (web — no Figma design yet) |
| Source | Rewrites Phase 1 US-075 (RAF-546; Order Lifecycle v0.5); US-136 |

#### 1. User Story

As warehouse staff with returns.receive, I want to record how many units of each product came back and in what condition, so that only what Rafal received is refunded and stock is corrected.

#### 2. Description

Applies BR-08 and BR-16. Approved and partially approved returns appear in "‎المرتجعات المتوقعة‎" for the order's warehouse. On arrival, staff count each line and split the units into "‎صالح لإعادة البيع‎", "‎تالف‎" and "‎غير مطابق‎", with photos for the last two.

Receipt is confirmed once per return: it moves the return to Received, sends the Odoo return (US-136) and tells the order manager the refund is ready (US-159).

#### 3. Preconditions

- The return is Approved or Partially approved and routed to the user's warehouse.

- The user has returns.receive.

#### 4. Main Flow

- The user opens "‎المرتجعات المتوقعة‎" and finds the return by return reference, order number or customer mobile number.

- For each line the panel shows the approved units; the user enters the units received in each condition.

- For "‎تالف‎" or "‎غير مطابق‎" units, the user adds photos and a note.

- The user taps "‎تأكيد الاستلام‎"; a dialog summarises the received and missing units.

- The system sets the return to Received, writes the history, sends the Odoo return for sellable and damaged units (US-136), and notifies the order manager ("‎مرتجع جاهز للاسترداد‎") and the customer ("‎تم استلام المنتجات‎").

#### 5. UI Components

Expected returns and receipt

| # | Name | Type | Constraints | Validations |
| --- | --- | --- | --- | --- |
| 1 | Expected return row | table row | Return reference, order, approved units, approval date, days waiting | N/A |
| 2 | صالح لإعادة البيع / تالف / غير مطابق | steppers per line | From 0 to the approved units; their sum can't exceed the approved units | Over the limit — "‎الكمية المستلمة أكبر من الكمية المقبولة‎" |
| 3 | لم يُستلم | label per line | Approved units − received units | N/A |
| 4 | صور وملاحظات | file upload + textarea | Up to 4 photos; up to 500 characters | Required for "‎تالف‎" and "‎غير مطابق‎" — "‎يرجى إرفاق صورة للمنتج‎" |
| 5 | تأكيد الاستلام | button + dialog | Disabled until at least one unit is entered | N/A |

#### 6. Post Conditions

- The return is Received; each line stores its units by condition.

- The Odoo return is created for sellable and damaged units; the order manager and the customer are notified.

#### 7. Acceptance Criteria

- AC-01: Given R2 approved 3 units of X and 1 of Y, when the user records 3 X sellable and 1 Y damaged and confirms, then R2 becomes Received and the order manager sees it as ready for refund.

- AC-02: Given 3 approved units of X, when only 2 arrive and the user confirms, then the line shows "‎لم يُستلم: ١‎" and only 2 units can be refunded (US-159).

- AC-03: Given a unit marked "‎تالف‎", when confirmed, then it isn't added to sellable stock and goes to the damaged-returns location in Odoo (US-136).

- AC-04: Given a unit marked "‎غير مطابق‎", when confirmed, then it isn't sent to Odoo and is excluded from the refund by default (BR-08).

- AC-05: Given 3 approved units, when the user enters 2 sellable and 2 damaged, then confirming is blocked with "‎الكمية المستلمة أكبر من الكمية المقبولة‎".

#### 8. Alternative Scenarios

- AS-01 – The customer sends units that weren't approved: They are recorded in the note and handed to the order manager; they aren't refunded in this return.

- AS-02 – The parcel arrives after the return was cancelled automatically (BR-14): The return can't be received; the user records the parcel in the order notes and the order manager decides with the customer.

### US-159 — Issue the refund for a received return

| Feature | F4.3F Order Management — refunds |
| --- | --- |
| Status | New story |
| Priority | Must |
| Platforms | Admin panel (web — no Figma design yet); backend |
| Source | New; the refund part of Phase 1 US-051; US-079 (partial refunds); decision D-02 |

#### 1. User Story

As a staff member with orders.refund, I want to refund exactly the units received in a return, so that the customer gets the right amount back to the right place and Rafal never refunds more than it was paid.

#### 2. Description

Applies BR-08 to BR-13, BR-15 and BR-16. A Received return shows a refund breakdown from the calculation in US-160: each line with its received units, any units the user excludes, and the amount; the order fees when BR-10 allows them; the total; and the refund method. The user confirms, and the system refunds online payments through the gateway or, for cash on delivery, records the bank transfer the user made.

The refund closes the return as Refunded and updates the order: its return label and status (BR-13), the loyalty points and affiliate commission (Phase 2, BR-15) and the Odoo credit note (Phase 2, BR-16).

#### 3. Preconditions

- The return is Received.

- The user has orders.refund.

#### 4. Main Flow

- The user opens a return marked "‎جاهز للاسترداد‎" from the returns list.

- The panel shows the breakdown per line: received units by condition, "‎مستبعد من الاسترداد‎" (0 by default; "‎غير مطابق‎" units excluded by default), refundable units and amount.

- To exclude units, the user sets the number and picks a reason: "‎المنتج مستخدم‎" / "‎المنتج تالف بسبب العميل‎" / "‎المنتج غير مطابق‎" / "‎سبب آخر‎".

- The panel shows the fees line when BR-10 applies, the total and the refund method: the original card or wallet, or the customer's IBAN (masked) and account holder. Phase 2: the split between points and the payment method (loyalty BR-09).

- The user taps "‎إصدار الاسترداد‎" and confirms the amount.

- Online payment: the system sends a partial refund of the total to the gateway (US-079) and records the result. Cash on delivery: the user enters the bank transfer reference and date, and the system records them.

- The system sets the return to Refunded, updates the order status and label (BR-13), posts the loyalty and affiliate adjustments and the Odoo credit note (Phase 2), writes the history and the audit log, and notifies the customer with the amount and the method.

#### 5. UI Components

Refund breakdown

| # | Name | Type | Constraints | Validations |
| --- | --- | --- | --- | --- |
| 1 | Line row | table row | Product, units received by condition, excluded units, refundable units, amount | N/A |
| 2 | مستبعد من الاسترداد | stepper + reason dropdown | From 0 to the received units | Reason required above 0 — "‎يرجى اختيار سبب الاستبعاد‎" |
| 3 | رسوم الشحن والتغليف | label | Shown only when BR-10 applies | N/A |
| 4 | إجمالي الاسترداد | label | Lines + fees; never above the amount paid minus earlier refunds (BR-12) | N/A |
| 5 | طريقة الاسترداد | label | Original method, or IBAN (masked) and account holder | N/A |
| 6 | مرجع التحويل / تاريخ التحويل | text input + date | Cash on delivery only | Required — "‎يرجى إدخال مرجع التحويل‎" |
| 7 | إصدار الاسترداد | button + confirm dialog | Enabled only for Received returns and users with orders.refund | N/A |
| 8 | فشل الاسترداد + إعادة المحاولة | banner + button | After a gateway failure | N/A |

#### 6. Post Conditions

- The return is Refunded with its refunded units, amounts, VAT and method; the order status and label are updated.

- The gateway refund or the bank transfer is recorded. Phase 2: loyalty, affiliate and Odoo credit note posted.

#### 7. Acceptance Criteria

- AC-01: Given R1 received 2 units of X in sellable condition, when the refund is issued, then the gateway refunds exactly 162.00 SAR to the mada card and R1 becomes Refunded.

- AC-02: Given R2 received 3 units of X and 1 of Y, when the refund is issued, then the total is 378.00 SAR (243.00 for X, 135.00 for Y) and no shipping is included.

- AC-03: Given an order of one necklace at 150.00 SAR with 25.00 SAR shipping, returned in full as "‎المنتج تالف أو معيب‎" and confirmed as Rafal's fault, when refunded, then the refund is 175.00 SAR.

- AC-04: Given a cash-on-delivery order with a 10.00 SAR cash-on-delivery fee returned in full for Rafal's fault, when refunded, then the cash-on-delivery fee isn't included.

- AC-05: Given 1 unit excluded with "‎المنتج مستخدم‎", when the refund is issued, then that unit isn't refunded and the customer sees the reason.

- AC-06: Given a gateway failure, when the refund is sent, then the return stays Received with "‎فشل الاسترداد‎" and "‎إعادة المحاولة‎", and the order manager is alerted.

- AC-07: Given earlier refunds plus this one would exceed the amount paid, when the user confirms, then the refund is blocked and the order manager is alerted.

- AC-08: Phase 2: Given the loyalty worked-example order (500.00 SAR, 50.00 SAR paid with points), when Product B (100.00 SAR) is refunded, then 90.00 SAR goes to the card and 200 points come back (loyalty BR-09).

- AC-09: Phase 2: Given the affiliate worked-example order, when Product B is refunded before approval, then the pending commission becomes 31.30 SAR (affiliate BR-09).

#### 8. Alternative Scenarios

- AS-01 – User without the refund permission: Sees the breakdown, but "‎إصدار الاسترداد‎" is disabled with "‎لا تملك صلاحية إصدار الاسترداد‎".

- AS-02 – Every received unit excluded: The total is 0.00; the user closes the return with "‎إغلاق دون استرداد‎", it becomes Rejected, and the customer sees the exclusion reasons.

## 7. System Story — Refund Calculation

One calculation serves the customer's estimate, the staff review and the final refund.

### US-160 — Work out the refund for returned units

| Feature | F4.3F Order Management — refunds; F6.2F Payment Gateway |
| --- | --- |
| Status | New story |
| Priority | Must |
| Platforms | Backend |
| Source | New; BR-09 to BR-12; loyalty BR-09; affiliate BR-09 |

#### 1. User Story

As the Rafal finance team, we want one calculation for the refund of any returned units, so that the customer's estimate, the staff review and the final refund show the same amount, and the refunds of an order add up exactly to what was paid.

#### 2. Description

Applies BR-09 to BR-12. At order placement, the backend stores each line's paid amount L: the line price including engraving fees, minus the line's share of the order discount (coupon or affiliate code). Percentage discounts are worked out per line. A fixed-amount coupon is split across its eligible lines in proportion to their price, rounded to the halala, with any rounding difference on the line with the highest price (the first such line when two are equal). Points are a tender, not a discount, so they're never allocated to lines.

The same calculation is called by the return request (estimate), the review (estimate on approved units) and the refund (final, on refundable units). It returns the amount and VAT per line, the order fees when BR-10 allows them, the total, the cap check (BR-12) and, from Phase 2, the split between points and the payment method.

#### 3. Preconditions

- The order's lines store L, the quantity, the VAT rate and the currency (set at placement; orders placed before this change are backfilled, see AS-01).

#### 4. Main Flow

- The caller sends the units of each return line (requested, approved or refundable).

- For k units of a line with n units: if k plus the units already refunded on the line equals n, amount = L − the amount already refunded on the line; otherwise amount = L × k ÷ n, rounded half up to the halala.

- VAT in each amount = amount × rate ÷ (1 + rate), rounded half up, at the rate stored on the order.

- Fees: if, after this return, every unit of the order would be refunded and every refunded unit is confirmed as Rafal's fault, the backend adds shipping and gift wrapping. The cash-on-delivery fee is never added.

- Cap: the total must not exceed the amount paid minus the refunds already made on the order.

- Phase 2: the backend splits the total by the order's tender ratio (loyalty BR-09).

- The backend returns the result; only the refund (US-159) stores it on the return.

#### 5. UI Components

No screen of its own: the result is shown in US-044 (estimate), US-051 (estimate on approved units) and US-159 (final refund).

#### 6. Post Conditions

- Refunds are stored per line and per return; the refunds of a line never add up to more than L.

#### 7. Acceptance Criteria

- AC-01: Given line X with L = 405.00 SAR and 5 units, when 2 units are quoted, then the amount is 162.00 SAR, with 21.13 SAR VAT.

- AC-02: Given 2 units of X already refunded, when the other 3 are quoted, then the amount is 243.00 SAR.

- AC-03: Given a line of 3 units with L = 100.00 SAR, when 1 unit is quoted, then the amount is 33.33 SAR; when the other 2 are refunded later, then 66.67 SAR.

- AC-04: Given a 10.00 SAR fixed coupon on three eligible lines priced 100.00 SAR each, when the order is placed, then the lines store discounts of 3.34, 3.33 and 3.33 SAR, the extra halala on the first line.

- AC-05: Given every unit of the order is in returns confirmed as Rafal's fault, when the last return is quoted, then shipping and gift wrapping are added and the cash-on-delivery fee isn't.

- AC-06: Given the worked example, when the last unit of Y is quoted after R1 and R2, then the amount is 135.00 SAR and no fees are added, because the R1 units weren't Rafal's fault.

- AC-07: Given a UAE order (multi-country, Phase 2), when quoted, then amounts are in AED and VAT is at 5%.

#### 8. Alternative Scenarios

- AS-01 – Order placed before this change, without stored line amounts: Backfilled once: L = line price − its share of the order discount, using the same allocation rule; orders whose discount can't be split exactly are flagged for finance [Proposed].

- AS-02 – Quote asked for more units than are returnable: Refused with the error "‎الكمية أكبر من المتاح للإرجاع‎".

## Appendix A — Impact on Other Stories

Small additions to existing stories, not rewrites. Add them as acceptance criteria to those stories, or link this document from them.

| Story | Change for partial returns |
| --- | --- |
| US-032 View my orders and order details | Status labels 6 and 7 (ReturnRequested to Refunded) move to the return cards (US-158); the order shows its return label (BR-13); "‎طلب إرجاع‎" follows BR-03 and BR-04. |
| US-043 / US-050 Cancel an order | No change: cancellation stays whole-order and before shipping. |
| US-045 Delete my account | The "open return" blocker covers every open return of the customer's orders. |
| US-049 Admin order details | Adds a returns section: each return with its status, units and refund. |
| US-060 Notification templates | New templates: return submitted, approved, partially approved, rejected, received, refunded and cancelled (BR-17). |
| US-079 Online payments, refunds and voids | Several partial refunds per payment, one per return; the existing AC-03 (120 SAR partial refund) still applies. |
| US-096 Returns & Refunds page | Must state: returns of part of an order, the 7-day window, engraved items only for Rafal-fault reasons, fees refunded only when the whole order comes back for Rafal's fault, and cash-on-delivery refunds by bank transfer. |
| US-100 / loyalty LOY-03 and LOY-04 (Phase 2) | Points stay pending while any return of the order is open; each refund runs LOY-04 (BR-15). |
| Affiliate AFF-05 and AFF-06 (Phase 2) | The commission is recalculated at each refund (affiliate BR-09). |
| US-084 Invoices, payments and credit notes (Phase 2) | One credit note per refund, for the refunded lines, amounts and fees. |
| US-136 Send returns to Odoo | One Odoo return per confirmed receipt; "‎غير مطابق‎" units aren't sent. |
| US-140 Apply order changes made in Odoo (Phase 2) | Refund requests for reduced quantities use the US-160 calculation. |
| Order Lifecycle state diagram v0.5 | Return states move to the return; see Appendix C. |
| ERD v0.5 | See Appendix B. |

## Appendix B — Data Changes

Changes to the ERD v0.5 data model.

| Entity | Change |
| --- | --- |
| ORDER_ITEM | Add paid_amount (L), discount_allocated and qty_refunded. |
| RETURN_REQUEST | Add reference (e.g. RF-10517-R1), status (section 3.3), instructions, approved_at, received_at, refunded_at, cancel_reason, refund_total, refund_vat, refund_method, iban (encrypted), account_holder, transfer_reference and transfer_date. The request-level reason moves to the lines. |
| RETURN_ITEM (new) | return_id, order_item_id, qty_requested, reason, notes, photos, qty_approved, rejection_reason, rafal_fault, qty_sellable, qty_damaged, qty_not_matching, qty_excluded, exclusion_reason, refund_amount and refund_vat. |
| RETURN_STATUS_HISTORY (new) | return_id, from, to, actor and time — the same pattern as ORDER_STATUS_HISTORY. |
| ORDER | Status values ReturnRequested, ReturnApproved, ReturnRejected and Returned are removed; the return label (BR-13) is derived from the order's returns. |

## Appendix C — Order Lifecycle Change

Changes to the Order Lifecycle state diagram v0.5 after Delivered. The other states and transitions don't change.

| From | To | When |
| --- | --- | --- |
| Delivered | Completed | The return window has ended and no return is open; for cash on delivery, the cash is collected (as in v0.5). |
| Delivered | Refunded | Every unit of the order has been refunded. |
| Delivered | ReturnRequested → ReturnApproved / ReturnRejected → Returned → Refunded | Removed at order level: these steps are now the statuses of each return (section 3.3). |

## Appendix D — Assumptions and Open Items

Assumptions to confirm — the stories are written on these; a different answer changes the rules named.

| # | Assumption | Confirm with |
| --- | --- | --- |
| A1 | Engraved and personalised units are returnable only for Rafal-fault reasons (BR-06), as proposed in Phase 1 US-044 AS-01. | Rafal management |
| A2 | The 7-day window counts from the date the order became Delivered and limits submission only (BR-03). | Rafal management / legal |
| A3 | Approved returns not received within 14 days are cancelled automatically (BR-14). | Product Owner |
| A4 | Cash-on-delivery refunds go by bank transfer to the customer's IBAN; there is no store credit or wallet (BR-11). | Rafal finance |
| A5 | For Rafal-fault returns, staff book the collection with the carrier outside Rafal; for other reasons, the customer sends the items at their own cost (BR-10). | Rafal operations |
| A6 | The IBAN is stored encrypted, shown masked and deleted 90 days after the refund is recorded [Proposed]. | Rafal finance / data protection (PDPL) |
| A7 | Orders placed before this change get their line paid amounts backfilled (US-160 AS-01). | Tech lead |

Open items — not in these stories; each needs a decision before it is added to scope.

| # | Open item | Decided by |
| --- | --- | --- |
| O1 | Staff creating a return for a customer who calls or messages Rafal. | Rafal operations |
| O2 | Exchanges (swap for another size or product). | Rafal management |
| O3 | Cancelling part of an order before it ships. | Rafal management |
| O4 | Return collections and waybills booked through the carrier or Odoo (Phase 2, US-139). | Phase 2 |
