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
const category = (language) => ({
  id: 1, slug: "jewelry", name: language === "ar" ? "المجوهرات" : "Jewelry",
  description: null, image_url: "/images/categories/womens-jewelry.png", sort_order: 0, children: [],
});

function project(row, countries, country, language, cityId) {
  const projection = row[country.code];
  if (!projection?.price || projection.unsupported ||
    (projection.cities && !projection.cities.includes(cityId))) return null;
  const personalized = !!projection.fee;
  return {
    id: row.id, sku: `RAF-${row.id}`, slug: row.slug,
    name: (language === "en" && row.en) || row.ar, description: (language === "en" && row.en) || row.ar,
    category: category(language), base_price: projection.price,
    country_code: country.code, currency: country.currency, vat_rate: country.vat_rate,
    available_countries: countries.filter(({ code, status }) => status === "live" && row[code]?.price && !row[code].unsupported).map(({ code }) => code),
    discount_percentage: projection.sale ? 20 : null, discount_end_at: projection.sale ? expiry : null,
    badges: projection.sale ? ["خصم"] : row.newArrival ? ["جديد"] : personalized ? ["بالاسم"] : [],
    is_personalizable: personalized, is_wishlist: false, personalization_fee: projection.fee ?? null,
    personalization_max_length: personalized ? 15 : null, personalization_languages: personalized ? ["ar", "en"] : null,
    viewers_now: 0, times_ordered: 0, rating_average: 0, reviews_count: 0,
    max_cart_item_quantity: 5, images: [`/images/home/${row.image}`],
    variants: (personalized ? ["Silver", "Gold"] : ["Silver"]).map((color, index) => ({
      id: row.id * 10 + index, sku: `RAF-${row.id}-${index + 1}`, attributes: { color }, is_sellable: true,
      effective_price: projection.price, effective_price_incl_vat: projection.price,
      discounted_price: projection.sale ?? null, discounted_price_incl_vat: projection.sale ?? null,
      images: [], warehouse_stocks: [],
    })),
  };
}

export function createMockCatalogue(countries, country, language, cityId) {
  const rows = catalogue.map((row) => project(row, countries, country, language, cityId)).filter(Boolean);
  return {
    categories: [category(language)],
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
