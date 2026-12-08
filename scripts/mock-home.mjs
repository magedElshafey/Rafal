// Synthetic visual coverage only. Uses existing assets and Home response fields.
export function mockHomeContent(country, language, catalogue) {
  const localized = (ar, en) => language === "ar" ? ar : en;
  const banner = (id, position, asset, english = false) => ({ id, position,
    title: `${country.name[language]} — ${localized("مجموعة الهدايا التجريبية", "Demo gift collection")}`,
    image_url: asset, image_url_en: english ? "/images/editorial-placeholder.svg" : null,
    sort_order: id, link_url: null, category_id: 1, category_slug: "jewelry" });
  return {
    banners: [
      banner(1, "hero", "/images/hero-01.png"), // Arabic-only suppression fixture.
      banner(2, "hero", country.code === "SA" ? "/images/hero-02.png" : "/images/hero-03.png", true),
      banner(3, "men", "/images/home/mens-banner.png", true),
      banner(4, "gifts", "/images/home/gifts-banner.png", true),
      ...(country.code === "SA" ? [banner(5, "loyalty", "/images/home/loyalty-banner.png")] : []),
    ],
    categories: catalogue.categories,
    new_arrivals: catalogue.products,
    featured: catalogue.products.slice(0, 3),
    best_sellers: catalogue.products.slice(0, 2),
    on_discount: catalogue.products.filter((row) => row.variants.some((variant) => variant.discounted_price_incl_vat !== null)),
    personalizable: catalogue.products.filter((row) => row.is_personalizable),
    why_rafal: [
      { key: "personal", title: { ar: "هدية تحمل اسمك", en: "A gift with your name" }, subtitle: { ar: "تشكيلة تجريبية من الهدايا القابلة للتخصيص.", en: "Explore our demo collection of personalized gifts." } },
      { key: "country", title: country.name, subtitle: { ar: "اكتشف المنتجات المتاحة في مدينتك.", en: "Discover the assortment available in your city." } },
      { key: "details", title: { ar: "اهتمام بالتفاصيل", en: "Thoughtful details" }, subtitle: { ar: "صور ومحتوى توضيحي للعرض المحلي فقط.", en: "Illustrative content for local development only." } },
    ].map((row) => ({ ...row, icon_url: null })),
    testimonials: [1, 2, 3].map((id) => ({ id,
      name: localized(`عميل تجريبي ${id}`, `Demo customer ${id}`), title: country.name[language],
      comment: localized("تقييم اصطناعي لعرض تصميم آراء العملاء فقط.", "Synthetic review for previewing the customer testimonial layout."),
      rating: id === 3 ? 4 : 5, avatar_url: null, created_at: "2026-01-01T00:00:00Z" })),
  };
}

export function mockEmptySaudiCart(city) {
  return { ...(city && { city: { id: city.id, name: city.name } }), items_count: 0, lines_count: 0, items: [],
    totals: { lines: [], items_count: 0, lines_count: 0, subtotal: "0.00", product_discount_total: "0.00",
      personalization_total: "0.00", coupon_discount: "0.00", gift_wrap_fee: "0.00", shipping_fee: null,
      free_shipping: { enabled: true, threshold: "200.00", qualifies: false, remaining: "200.00" },
      total: "0.00", vat: { rate: "15", included_amount: "0.00" }, currency: "SAR" },
    coupon: null, gift: { is_gift: false, is_anonymous: false, gift_message: null, gift_wrap: false, recipient: null } };
}
