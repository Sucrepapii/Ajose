import type { Metadata } from "next";
import { FlexSplitMarketplaceClient } from "@/components/FlexSplitMarketplaceClient";

export const metadata: Metadata = {
  title: "Vendor Storefront — Àjọṣe FlexSplit",
  description:
    "Pay installmentally or split payments with friends at this Àjọṣe FlexSplit vendor storefront.",
};

export default async function VendorStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <FlexSplitMarketplaceClient vendorSlug={slug} />;
}
