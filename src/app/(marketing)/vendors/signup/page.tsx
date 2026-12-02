import type { Metadata } from "next";
import { VendorSignupClient } from "@/components/VendorSignupClient";

export const metadata: Metadata = {
  title: "Become a Vendor — Àjọṣe FlexSplit",
  description:
    "Register your gadget store, household appliance showroom, supermarket (e.g. Ebeano), or service business on Àjọṣe FlexSplit.",
};

export default function VendorSignupPage() {
  return <VendorSignupClient />;
}
