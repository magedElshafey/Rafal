import type { Metadata } from "next";
import { PartialReturnPage } from "@/features/order-returns/components/partial-return-page";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ orderNumber: string; returnId: string }> }) { const { orderNumber, returnId } = await params; return <PartialReturnPage order={orderNumber} returnId={Number(returnId)} />; }
