import "server-only";
import type { Locale } from "next-intl";
import { RecommendationRow } from "@/features/products/components/recommendations/recommendation-row";
import { getRelatedProducts } from "@/features/products/server/related-products-boundary";

export async function ProductRecommendationsSection({ slug, productId, locale, cityId, accountId, title, kind }: {
  slug: string;
  productId: string;
  locale: Locale;
  cityId?: number;
  accountId: string | null;
  title: string;
  kind?: "related" | "complementary";
}) {
  try {
    const products = await getRelatedProducts(slug, locale, cityId, undefined, kind);
    // Exclude the current product before applying the row limit.
    return await RecommendationRow({
      products: products.filter((product) => product.id !== productId),
      locale, accountId, title,
    });
  } catch {
    // Optional discovery UI fails locally; the data boundary still throws.
    return null;
  }
}
