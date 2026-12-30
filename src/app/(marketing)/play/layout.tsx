import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "No Wahala: Run the Circle | Àjọṣe",
  description:
    "Can you survive 12 months of Nigerian Ajo without the group chat exploding? Free simulation. Not a real Ajo.",
  alternates: {
    canonical: "/play",
  },
  openGraph: {
    title: "No Wahala: Run the Circle | Àjọṣe",
    description:
      "10 people. ₦1,000,000 pot. Survive 12 months of WhatsApp Ajo drama, then replay in Àjọṣe Auto Mode.",
    url: "https://ajose.ng/play",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "No Wahala: Run the Circle | Àjọṣe",
    description:
      "10 people. ₦1,000,000 pot. Can you survive 12 months of Nigerian Ajo?",
  },
};

export default function PlayLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
