import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { PartialReturnPage } from "@/features/order-returns/components/partial-return-page";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ orderNumber: string }> }) { const { orderNumber } = await params; return <Container className="py-8"><PartialReturnPage order={orderNumber} guest /></Container>; }
