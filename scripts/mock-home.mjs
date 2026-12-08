// Synthetic visual coverage only. Uses existing assets and Home response fields.
const bannersByCountry = new Map();
export function mockBannerRecords(country) {
  if (!bannersByCountry.has(country.code)) {
    const positions = ['hero', 'hero', 'men', 'gifts', ...(country.code === 'SA' ? ['loyalty'] : [])];
    const images = ['/images/hero-01.png', country.code === 'SA' ? '/images/hero-02.png' : '/images/hero-03.png', '/images/home/mens-banner.png', '/images/home/gifts-banner.png', '/images/home/loyalty-banner.png'];
    bannersByCountry.set(country.code, positions.map((position, i) => ({
      id: i + 1, position, placement: 'home', platform: 'both', title: country.name,
      image_url: images[i], image_en_url: i ? '/images/editorial-placeholder.svg' : null,
      is_active: true, sort_order: i + 1, link_url: null, product_id: null, category_id: 1,
      starts_at: null, ends_at: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    })));
  }
  return bannersByCountry.get(country.code);
}
export function mockHomeContent(country, language, catalogue) {
  const localized = (ar, en) => language === "ar" ? ar : en;
  return {
    banners: mockBannerRecords(country).filter(row => row.is_active).map(row => ({
      id: row.id, position: row.position, title: row.title[language] || row.title.ar,
      image_url: row.image_url, image_url_en: row.image_en_url,
      sort_order: row.sort_order, link_url: row.link_url, category_id: row.category_id, category_slug: 'jewelry',
    })),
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
