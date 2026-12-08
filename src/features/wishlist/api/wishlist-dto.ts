import type { ProductListResponseDto } from "@/features/products/api/product-dto";

export type WishlistPageResponseDto = ProductListResponseDto & {
  unavailable?: readonly { id: number; slug: string; name: string; imageUrl: string | null }[];
};

export type WishlistMutationResponseDto = {
  success: boolean;
  message: string;
};

export type WishlistCountResponseDto = {
  success: boolean;
  message: string;
  data: {
    count: number;
  };
};
