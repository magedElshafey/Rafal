import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { PartialReturnPage } from "@/features/order-returns/components/partial-return-page";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ orderNumber: string; returnId: string }> }) { const { orderNumber, returnId } = await params; return <Container className="py-8"><PartialReturnPage order={orderNumber} returnId={Number(returnId)} guest /></Container>; }
