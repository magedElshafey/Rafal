# Authoritative refund calculation

Normative references: [RC.2 §8](../api-contract.md#8-authoritative-financial-calculation-us-160),
US-160 in [requirements](../requirements.md). Production P-16/P-17 approval is open.

Persist historical unit price, engraving per unit, purchased/delivered quantities,
allocated discount, paid line amount, tax fraction, currency, fee amounts/rates and
original tender. `L = (unit_price + engraving_unit_amount) × n − allocated_discount`.
Validate that identity; never add engraving again to an already inclusive L.
Financially unavailable/null facts suppress quoting rather than becoming zero.

Use integer minor units with exact decimal parsing and sufficiently wide arithmetic.
The simulator uses BigInt. A Laravel implementation may use integer/rational or
existing approved decimal facilities; binary floating-point is not the authority.
For nonnegative A and positive B, half-up(A/B) = floor((2A+B)/(2B)). Serialize money
as nonnegative strings with exactly two decimals, not JSON numbers.

Fixed discount: proportional historical gross shares, round each half-up, apply
the residual to the highest-priced line (first immutable line on ties). Preserve
the exact discount total and nonnegative paid lines; impossible residuals fail
closed. Percentage discounts use each historical gross line and historical rate.
Store the allocation once; no current coupon re-evaluation. Loyalty is a tender,
not a discount, and remains outside this phase's execution.

For k refundable units on a line with n purchased units and historical paid L:

```text
if successfully_refunded_quantity + k == n:
    amount = L - sum(successful prior line amounts)
else:
    amount = half_up(L * k / n)
VAT = half_up(amount * historical_fraction / (1 + historical_fraction))
```

Missing, review-rejected and excluded units are not k. Prior failed/unknown attempts
are not successful refunded amounts. Local validated low-value protection may bound
a nonfinal line's rounded amount by its remaining line amount where earlier
half-up rounding explains exhaustion; it never clamps the **order-level** proposal.
For L=0.02/n=4, two single-unit settlements consume 0.01 each; later nonexcluded
zero-value units remain Received with `ZERO_VALUE_SETTLEMENT_REQUIRES_REVIEW`.
S8 is permitted only when all physically received units have explicit exclusions.

VAT totals sum rounded line/fee components. Final-unit money reconciliation does
not authorize a new cumulative VAT residual policy. RC.2 rates are fractional
strings (`"0.15"`); existing legacy order responses use percentage units (`"15"`).
Frontend O1 presentation distinguishes those contracts. Historical VAT **amounts**
remain authoritative and must not be recomputed to make the UI display agree.

## Verified examples

| Scenario | Historical/selection facts | Amount / local VAT | Expected effect |
| --- | --- | --- | --- |
| RF-10517 R1 | X: (90 × 5) − 45 = 405; return X2, not Rafal fault | 162.00 / 21.13 | One successful settlement |
| R2 | X3 = 243; Y1 = ((130+20)×2−30)/2 = 135; Y2 requested, Y1 approved | 378.00 / **49.31** | 31.70 + 17.61 VAT; one success |
| R3 | Remaining Y1 | 135.00 / 17.61 | Final product units settled; no fees because R1 was non-fault |
| Cumulative | Original paid 700 = product paid 675 + shipping 25 | **675.00**; paid stays **700.00** | Full-unit-refund label does not require refunding ineligible shipping |
| Full-fault necklace | One 150 line + 25 shipping | **175.00 / 22.83** | Shipping eligible only at all-unit fault-confirmed final settlement |
| Full-fault COD fees | 150 necklace + 25 shipping + 15 gift + 10 COD; paid 200 | **190.00 / 24.79** | COD fee 10 excluded; no bank transfer is dispatched by S6 |
| Cap | Calculated proposal 150, remaining historical collected balance 100 | **Reject full 150**, `422 FINANCIAL_CAP_EXCEEDED` | No attempt/payment/settlement/state change; one deduped safe alert |
| Remainder | L=100/n=3; first unit, then remaining two | 33.33 then 66.67 | Exact line-money reconciliation |
| Fixed coupon | 10 across three equal 100 gross lines | 3.34 / 3.33 / 3.33 discount | First immutable line receives residual |

**P-16:** source R2 VAT is **49.30** (aggregate rounding), accepted local per-line
result is **49.31**. Neither this document nor Phase 08 supplies Finance approval.
Do not adjust a component or rewrite the canonical example to conceal the difference.

## Fees, caps and quotes

Shipping and gift wrapping can be refunded once, only on the final settlement
making every order unit refunded, with every successfully refunded unit across
all returns confirmed Rafal fault. A prior non-fault unit blocks this forever for
that order. A shortage or excluded unit prevents all-unit completion. Never include
COD fee. Validate prior fee settlements so replay or a later request cannot add
fees twice. Remaining paid = original paid − successful prior refunds, including
fees. Compare the full proposed total under the execution lock.

Customer/review estimates are not entitlements. Uncertain fees are excluded from
the numeric estimate and marked conditional. Final S3 may return the full amount
with `cap_passed=false`; C4/review cap failures reject. S6 rechecks and rejects
under lock, without creating an attempt. S8 requires a bound zero final quote and
all units excluded; no provider, credit-note or settlement effect.

Quote tokens bind actor/session/country, order/return/stage, versions/policy,
normalized selection, currency/components/VAT/cap/time and tender identity or COD
destination revision. Use server-only signing material; no raw banking, evidence
IDs or private notes in token payloads. Exclusion reason text is MAC-bound without
being exposed in the token. RC.2 does not specify a numeric quote TTL: agree the
production time/expiry policy; do not invent one from the five-minute bank reveal.
Command keys and quote tokens have different jobs. Recalculate at command time.

## Executable evidence

Storefront source: `scripts/partial-returns/calculator.mjs`, `domain.mjs`,
`qa-fixtures.mjs`; tests `tests/partial-returns-calculator.test.mjs` and
`tests/partial-returns-http.test.mjs` (cap denial, deduped alert, no attempt).
Phase 08's [QA matrix](../phase-08-qa.md) identifies the browser versus HTTP layers.
The portable export includes the dependency-free calculator test and its three
source modules under `evidence/storefront/`; from that directory run
`node --test tests/partial-returns-calculator.test.mjs`. This is a local executable
reference, not Laravel or gateway acceptance.
