"use client";

import dynamic from "next/dynamic";

const AjoGame = dynamic(
  () => import("@/components/game/AjoGame").then((mod) => mod.AjoGame),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[calc(100vh-80px)] w-full bg-[#0B3022] flex items-center justify-center px-4">
        <div className="w-full max-w-[390px] h-[420px] rounded-[28px] bg-[#124A35]/70 border border-[#D4A843]/25 animate-pulse" />
      </div>
    ),
  }
);

interface AjoGameLoaderProps {
  defaultAlias?: string | null;
  referralCode?: string | null;
}

export function AjoGameLoader({ defaultAlias, referralCode }: AjoGameLoaderProps) {
  return <AjoGame defaultAlias={defaultAlias} referralCode={referralCode} />;
}
