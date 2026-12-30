import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "No Wahala: Run the Circle | Àjọṣe Game",
  description:
    "Can you survive 12 months of Nigerian Ajo without WhatsApp drama? Play free in your browser, beat the weekly leaderboard, and share your score card.",
  alternates: {
    canonical: "/play",
  },
  openGraph: {
    title: "No Wahala: Run the Circle | Àjọṣe",
    description:
      "Survive 12 months running a ₦1,000,000 Ajo circle. Fake alerts, Turn #1 drama, Detty December. Free to play!",
    url: "https://ajose.ng/play",
    images: [{ url: "/og-image.png", width: 1200, height: 630 }],
  },
};

export default function PlayLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
