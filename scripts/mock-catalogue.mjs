// Prices and eligibility are fixture projections, with stable shared IDs.
const catalogue = [
  { id: 101, slug: "silver-name-necklace", ar: "سلسلة فضة بالاسم", en: "Silver name necklace", image: "name-necklace.png",
    SA: { price: "161.00", fee: "20.00" }, AE: { price: "157.50", fee: "25.00" } },
  { id: 102, slug: "saudi-edition", ar: "قلادة الإصدار السعودي", en: "Saudi edition necklace", image: "heart-necklace.png",
    SA: { price: "110.00" } },
  { id: 103, slug: "missing-uae-price", ar: "سوار فضي", en: "Silver bracelet", image: "name-necklace.png",
    SA: { price: "90.00" }, AE: {} },
  { id: 104, slug: "unsupported-uae-rule", ar: "قلادة كلاسيكية", en: "Classic necklace", image: "heart-necklace.png",
    SA: { price: "125.00" }, AE: { price: "130.00", unsupported: true } },
  { id: 105, slug: "heart-necklace", ar: "قلادة قلب فضية", en: "Silver heart necklace", image: "heart-necklace.png",
    SA: { price: "140.00" }, AE: { price: "150.00", sale: "120.00" } },
  { id: 106, slug: "dubai-edition", ar: "سلسلة إصدار دبي", image: "name-necklace.png",
    newArrival: true, AE: { price: "125.00", cities: [101] } },
];
const expiry = "2035-01-01T00:00:00Z";
// Process-local development state, shared by dashboard writes and shopper reads.
const eligibility = new Map();
const sales = new Map();
const enabled = (row, code) => {
  const value = eligibility.get(row.id);
  return value ? value.mode === "all" || value.country_codes.includes(code) : !!row[code];
};
const variants = (row) => (row.SA?.fee || row.AE?.fee ? [0, 1] : [0]);
const saleFor = (row, code, variantId) => {
  const value = sales.get(`${row.id}:${code}:${variantId}`) ?? sales.get(`${row.id}:${code}:all`);
  if (value) return value.sale_expires_at && Date.parse(value.sale_expires_at) <= Date.now()
    ? { sale_price: null, sale_expires_at: null } : value;
  return { sale_price: row[code]?.sale ?? null, sale_expires_at: row[code]?.sale ? expiry : null };
};

export function mockMarketProduct(id) { return catalogue.find((row) => row.id === id); }
export function mockProductAvailability(row) {
  return eligibility.get(row.id) ?? { mode: "specific", country_codes: ["SA", "AE"].filter((code) => !!row[code]) };
}
export function setMockProductAvailability(row, value) { eligibility.set(row.id, value); }
export function mockCountryPrices(row, countries) {
  return countries.flatMap((country) => variants(row).map((index) => {
    const projection = row[country.code];
    const variantId = row.id * 10 + index;
    return { country, variant_id: variantId, variant_sku: `RAF-${row.id}-${index + 1}`,
      state: !enabled(row, country.code) ? "disabled" : projection?.unsupported ? "unsupported_rule" : !projection?.price ? "missing_price" : "available",
      odoo_net_price: null, regular_price: projection?.price ?? null,
      ...saleFor(row, country.code, variantId), synced_at: "2026-01-01T00:00:00Z", warning: null };
  }));
}
export function setMockSale(row, code, variantId, value) {
  sales.set(`${row.id}:${code}:${variantId ?? "all"}`, value);
  if (variantId === null) for (const index of variants(row)) sales.delete(`${row.id}:${code}:${row.id * 10 + index}`);
}
export function mockDashboardProducts(country) {
  return catalogue.map((row) => {
    const offer = mockCountryPrices(row, [country])[0];
    return { id: row.id, category_id: 1, sku: `RAF-${row.id}`, name: { ar: row.ar, en: row.en ?? null },
      slug: row.slug, country_offer: { country_code: country.code, state: offer.state, regular_price: offer.regular_price, sale_price: offer.sale_price },
      is_personalizable: !!(row.SA?.fee || row.AE?.fee), is_new_arrival: !!row.newArrival, is_active: true,
      earns_loyalty_points: false, sort_order: 0, simulated_viewers_count: 0, simulated_orders_count: 0,
      variants: variants(row).map((index) => ({ id: row.id * 10 + index })),
      images: [`/images/home/${row.image}`], created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" };
  });
}

export function mockDashboardProductDetail(row, country) {
  const summary = mockDashboardProducts(country).find(({ id }) => id === row.id);
  return { ...summary, description: { ar: row.ar, en: row.en ?? null },
    category: { id: 1, name: { ar: "المجوهرات", en: "Jewelry" }, slug: "jewelry" },
    personalization_max_length: summary.is_personalizable ? 15 : null,
    personalization_fee: row[country.code]?.fee ?? null,
    personalization_languages: summary.is_personalizable ? ["ar", "en"] : [], max_cart_item_quantity: 5,
    images: summary.images.map((url, index) => ({ id: row.id * 10 + index, url, sort_order: index })),
    variants: variants(row).map((index) => ({ id: row.id * 10 + index, sku: `RAF-${row.id}-${index + 1}`,
      attributes: { color: index ? "Gold" : "Silver" }, is_active: true, is_default: index === 0, images: [], warehouse_stocks: [] })) };
}
const category = (language) => ({
  id: 1, slug: "jewelry", name: language === "ar" ? "المجوهرات" : "Jewelry",
  description: null, image_url: "/images/categories/womens-jewelry.png", sort_order: 0, children: [],
});
export function mockCategories(language) {
  return [category(language), ...[
    [2, "mens-gifts", "هدايا رجالية", "Gifts for him", "mens-gifts.png"],
    [3, "perfumes", "عطور", "Perfumes", "perfumes.png"],
    [4, "personalized", "هدايا بالاسم", "Personalized gifts", "personalized.png"],
  ].map(([id, slug, ar, en, image]) => ({ id, slug, name: language === "ar" ? ar : en,
    description: null, image_url: `/images/categories/${image}`, sort_order: id, children: [] }))];
}

function project(row, countries, country, language, cityId) {
  const projection = row[country.code];
  if (!enabled(row, country.code) || !projection?.price || projection.unsupported ||
    (projection.cities && !projection.cities.includes(cityId))) return null;
  const personalized = !!projection.fee;
  const sale = saleFor(row, country.code, row.id * 10);
  return {
    id: row.id, sku: `RAF-${row.id}`, slug: row.slug,
    name: (language === "en" && row.en) || row.ar, description: (language === "en" && row.en) || row.ar,
    category: category(language), base_price: projection.price,
    country_code: country.code, currency: country.currency, vat_rate: country.vat_rate,
    available_countries: countries.filter(({ code, status }) => status === "live" && enabled(row, code) && row[code]?.price && !row[code].unsupported).map(({ code }) => code),
    discount_percentage: sale.sale_price === null ? null : Math.round((1 - Number(sale.sale_price) / Number(projection.price)) * 100),
    discount_end_at: sale.sale_expires_at,
    badges: sale.sale_price !== null ? ["خصم"] : row.newArrival ? ["جديد"] : personalized ? ["بالاسم"] : [],
    is_personalizable: personalized, is_wishlist: false, personalization_fee: projection.fee ?? null,
    personalization_max_length: personalized ? 15 : null, personalization_languages: personalized ? ["ar", "en"] : null,
    viewers_now: 0, times_ordered: 0, rating_average: 0, reviews_count: 0,
    max_cart_item_quantity: 5, images: [`/images/home/${row.image}`],
    variants: (personalized ? ["Silver", "Gold"] : ["Silver"]).map((color, index) => ({
      id: row.id * 10 + index, sku: `RAF-${row.id}-${index + 1}`, attributes: { color }, is_sellable: true,
      effective_price: projection.price, effective_price_incl_vat: projection.price,
      discounted_price: saleFor(row, country.code, row.id * 10 + index).sale_price,
      discounted_price_incl_vat: saleFor(row, country.code, row.id * 10 + index).sale_price,
      images: [], warehouse_stocks: [],
    })),
  };
}

export function createMockCatalogue(countries, country, language, cityId) {
  const rows = catalogue.map((row) => project(row, countries, country, language, cityId)).filter(Boolean);
  return {
    categories: mockCategories(language),
    products: rows,
    find: (slug) => rows.find((row) => row.slug === slug),
    exists: (slug) => catalogue.some((row) => row.slug === slug),
  };
}

export function listMockProducts(products, params) {
  const query = params.get("search")?.trim().toLowerCase();
  const price = (row) => Number(row.variants[0].discounted_price_incl_vat ?? row.variants[0].effective_price_incl_vat);
  const rows = products.filter((row) =>
    (!params.has("category_id") || params.get("category_id") === String(row.category.id)) &&
    (!query || `${row.name} ${row.slug}`.toLowerCase().includes(query)) &&
    (!params.has("min_price") || price(row) >= Number(params.get("min_price"))) &&
    (!params.has("max_price") || price(row) <= Number(params.get("max_price"))) &&
    (!params.has("on_discount") || row.discount_percentage !== null) &&
    (!params.has("new_arrival") || row.badges.includes("جديد")) &&
    (!params.has("personalizable") || row.is_personalizable));
  const sort = params.get("sort");
  if (sort === "price_asc") rows.sort((a, b) => price(a) - price(b));
  if (sort === "price_desc") rows.sort((a, b) => price(b) - price(a));
  if (sort === "newest") rows.reverse();
  const count = Number(params.get("per_page"));
  const pageSize = Number.isSafeInteger(count) && count > 0 ? Math.min(count, 50) : 15;
  const requested = Number(params.get("page"));
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  return { rows: rows.slice((page - 1) * pageSize, page * pageSize),
    meta: { current_page: page, last_page: Math.max(1, Math.ceil(rows.length / pageSize)), per_page: pageSize, total: rows.length } };
}
