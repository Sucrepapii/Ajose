import type { Metadata } from "next";
import { FlexSplitMarketplaceClient } from "@/components/FlexSplitMarketplaceClient";

export const metadata: Metadata = {
  title: "Àjọṣe FlexSplit — Pay Small-Small & Group Split-Pay",
  description:
    "Lock prices on gadgets, household appliances, supermarket grocery vouchers (like Ebeano), events, or create custom savings goals solo or with friends.",
};

export default function FlexSplitMarketplacePage() {
  return <FlexSplitMarketplaceClient />;
}
