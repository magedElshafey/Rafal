import type { Locale } from "next-intl";
import { localizeProductBadge } from "@/features/products/utils/localize-product-badge";

import { WishlistHeart } from "@/features/wishlist/components/wishlist-heart";
import { ProductCard } from "@/features/products/components/product-card/product-card";
import { ProductQuickAddControl } from "@/features/products/components/product-card/product-quick-add-control";
import type { HomeProduct } from "@/features/home/types/home-product.types";
import { catalogueMoneyFormatter } from "@/features/products/utils/catalogue-money";

type HomeProductCardLabels = {
  discount: string;
  new: string;
  personalization: string;
  rating: (value: string) => string;
  reviews: (count: number) => string;
};

type HomeProductCardProps = {
  accountId: string | null;
  labels: HomeProductCardLabels;
  locale: Locale;
  product: HomeProduct;
};

export function HomeProductCard({
  accountId,
  labels,
  locale,
  product,
}: HomeProductCardProps) {
  const currency = catalogueMoneyFormatter(locale, product.currency, product.currencyDetails);
  const commerce = true;
  const badge = product.badges?.[0]
    ? {
        variant: "primary" as const,
        label: localizeProductBadge(product.badges[0], labels),
      }
    : undefined;

  return (
    <ProductCard
      wishlistControl={commerce ?
        <WishlistHeart
          accountId={accountId}
          productId={product.id}
          isWishlisted={product.isWishlisted}
        />
        : undefined}
      badge={badge}
      badgeKeys={product.badgeKeys}
      badgeLabels={product.badges}
      href={`/products/${product.slug}`}
      image={product.imageUrl}
      secondaryImage={product.secondaryImageUrl}
      imageAlt={product.name}
      imageSizes="(max-width: 639px) 58vw, (max-width: 767px) 34vw, (max-width: 1023px) 25vw, 16vw"
      originalPrice={
        product.originalPrice
          ? currency.format(product.originalPriceText ?? product.originalPrice)
          : undefined
      }
      price={currency.format(product.priceText ?? product.price)}
      rating={{
        value: product.ratingAverage,
        label: labels.rating(product.ratingAverage.toFixed(1)),
        reviewsLabel: labels.reviews(product.reviewsCount),
      }}
      title={product.name}
      quickAddControl={commerce ?
        <ProductQuickAddControl
          disabled={!product.inStock}
          locale={locale}
          productId={product.id}
          productName={product.name}
          quickAdd={product.quickAdd}
          slug={product.slug}
        />
        : undefined}
    />
  );
}

export type { HomeProductCardLabels };
