import type { Metadata } from "next";
import { Suspense } from "react";
import { FlexSplitTrackerClient } from "@/components/FlexSplitTrackerClient";

export const metadata: Metadata = {
  title: "FlexSplit Plan Tracker — Àjọṣe",
  description: "Track escrow installment progress, pay your squad seat, or redeem your 100% funded voucher.",
};

export default async function FlexSplitTrackerPage({
  params,
}: {
  params: Promise<{ planCode: string }>;
}) {
  const { planCode } = await params;
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto px-4 py-12">
          <div className="h-44 rounded-3xl bg-white/70 animate-pulse" />
        </div>
      }
    >
      <FlexSplitTrackerClient planCode={planCode} />
    </Suspense>
  );
}
