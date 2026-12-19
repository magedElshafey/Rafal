import type { CheckoutPaymentMethod } from "@/features/checkout/types/checkout.types";

const order = ["card", "apple_pay", "apple", "tabby", "tamara"];

export function selectEnabledPaymentLogos(methods: readonly CheckoutPaymentMethod[]) {
  return methods.filter((method) =>
    order.includes(method.code) &&
    (method.bnpl === undefined || method.bnpl?.available === true),
  ).sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));
}
