// Deterministic startup-only examples from US-159 AC-03/04 and US-160 AC-05.
// These replace only the synthetic RF-10517 fixture in an isolated QA process.
export function applyReturnQaFixture(order, name) {
  if (!name) return;
  if (!["necklace", "fees"].includes(name)) throw new Error("Unknown synthetic return QA fixture.");
  order.lines = [{ ...order.lines[0], name: "Synthetic necklace", purchased_quantity: 1,
    delivered_quantity: 1, unit_price: "150.00", engraving_unit_amount: "0.00",
    allocated_discount: "0.00", paid_line_amount: "150.00" }];
  order.fees.shipping.amount = "25.00";
  order.fees.gift_wrap.amount = name === "fees" ? "15.00" : "0.00";
  order.fees.cod_fee.amount = name === "fees" ? "10.00" : "0.00";
  order.paid_total = name === "fees" ? "200.00" : "175.00";
  order.paid_vat = name === "fees" ? "26.09" : "22.83";
}
