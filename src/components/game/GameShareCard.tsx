"use client";

import { useState } from "react";
import { Download, MessageCircle, Link2, Check, Share2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { GameArchetype, GameMode } from "@/data/ajoGameCards";
import { trackEvent } from "@/components/Analytics";

interface GameShareCardProps {
  archetype: GameArchetype;
  mode: GameMode;
  score: number;
  monthReached: number;
  potBalance: number;
  peaceScore: number;
  trustScore: number;
  survived: boolean;
  referralCode?: string | null;
}

function formatNairaShort(amount: number): string {
  return `₦${Math.max(0, Math.round(amount)).toLocaleString("en-NG")}`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function GameShareCard({
  archetype,
  mode,
  score,
  monthReached,
  potBalance,
  peaceScore,
  trustScore,
  survived,
  referralCode,
}: GameShareCardProps) {
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://ajose.ng";
  const challengeUrl = referralCode
    ? `${origin}/play?ref=${encodeURIComponent(referralCode)}&utm_source=game_share`
    : `${origin}/play?utm_source=game_share`;

  const shareText = survived
    ? `I survived all 12 months running a ₦1M Ajo in ${
        mode === "manual" ? "Manual WhatsApp Mode" : "Àjọṣe Auto Mode"
      } and scored ${score.toLocaleString()} pts as "${archetype.title}"! Think you can beat me? ${challengeUrl}`
    : `My ₦1M Ajo crashed in Month ${monthReached} 😂 I scored ${score.toLocaleString()} pts as "${archetype.title}" (${
        mode === "manual" ? "Manual WhatsApp Mode" : "Àjọṣe Auto Mode"
      }). Can you survive all 12 months? ${challengeUrl}`;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const renderCardBlob = async (): Promise<Blob | null> => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Background gradient (Deep Forest)
    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, "#0B3022");
    grad.addColorStop(0.55, "#072117");
    grad.addColorStop(1, "#051911");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Subtle Gold ambient glow
    const glow = ctx.createRadialGradient(840, 260, 40, 840, 260, 420);
    glow.addColorStop(0, "rgba(212, 168, 67, 0.22)");
    glow.addColorStop(1, "rgba(212, 168, 67, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1080, 1350);

    // Outer Gold frame
    ctx.strokeStyle = "rgba(212, 168, 67, 0.35)";
    ctx.lineWidth = 3;
    roundRect(ctx, 48, 48, 984, 1254, 48);
    ctx.stroke();

    // Brand logo if loadable
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("logo load failed"));
        img.src = "/ajose-brand-pot.png";
      });
      ctx.drawImage(img, 96, 98, 72, 72);
      ctx.fillStyle = "#F3EEE3";
      ctx.font = "bold 46px Georgia, serif";
      ctx.fillText("Àjọṣe", 186, 150);
    } catch {
      ctx.fillStyle = "#F3EEE3";
      ctx.font = "bold 52px Georgia, serif";
      ctx.fillText("Àjọṣe", 96, 150);
    }

    // Pill tag
    ctx.fillStyle = "rgba(212, 168, 67, 0.16)";
    roundRect(ctx, 690, 106, 294, 54, 27);
    ctx.fill();
    ctx.strokeStyle = "rgba(212, 168, 67, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#D4A843";
    ctx.font = "bold 20px monospace";
    ctx.textAlign = "center";
    ctx.fillText("NO WAHALA GAME", 837, 141);
    ctx.textAlign = "left";

    // Mode line
    ctx.fillStyle = "rgba(243, 238, 227, 0.65)";
    ctx.font = "bold 24px monospace";
    ctx.fillText(
      mode === "manual" ? "MODE: OLD-SCHOOL WHATSAPP AJO" : "MODE: ÀJỌṢẸ AUTO MODE",
      96,
      258
    );

    // Status Headline
    ctx.fillStyle = "#D4A843";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText(
      survived ? "SURVIVED ALL 12 MONTHS" : `CRASHED AT MONTH ${monthReached} OF 12`,
      96,
      322
    );

    // Archetype Title
    ctx.fillStyle = "#F3EEE3";
    ctx.font = "bold 76px Georgia, serif";
    ctx.fillText(archetype.title, 96, 424);

    // Tagline wrapped cleanly
    ctx.fillStyle = "rgba(243, 238, 227, 0.78)";
    ctx.font = "30px sans-serif";
    const words = archetype.tagline.split(" ");
    let line = "";
    let y = 492;
    for (const word of words) {
      const testLine = line ? `${line} ${word}` : word;
      if (ctx.measureText(testLine).width > 880) {
        ctx.fillText(line, 96, y);
        line = word;
        y += 42;
      } else {
        line = testLine;
      }
    }
    if (line) ctx.fillText(line, 96, y);

    // Big Score Card
    ctx.fillStyle = "#F3EEE3";
    roundRect(ctx, 96, 610, 888, 230, 36);
    ctx.fill();
    ctx.fillStyle = "#0B3022";
    ctx.font = "bold 22px monospace";
    ctx.textAlign = "center";
    ctx.fillText("FINAL SCORE", 540, 668);
    ctx.font = "bold 116px sans-serif";
    ctx.fillText(score.toLocaleString("en-NG"), 540, 788);

    // 3 Stat Tiles
    const stats = [
      { label: "POT LEFT", value: formatNairaShort(potBalance) },
      { label: "GROUP PEACE", value: `${peaceScore}%` },
      { label: "TRUST SCORE", value: `${trustScore}/1000` },
    ];
    stats.forEach((stat, idx) => {
      const sx = 96 + idx * 304;
      ctx.fillStyle = "rgba(243, 238, 227, 0.08)";
      roundRect(ctx, sx, 886, 280, 148, 28);
      ctx.fill();
      ctx.strokeStyle = "rgba(212, 168, 67, 0.3)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#D4A843";
      ctx.font = "bold 20px monospace";
      ctx.fillText(stat.label, sx + 140, 938);
      ctx.fillStyle = "#F3EEE3";
      ctx.font = "bold 36px sans-serif";
      ctx.fillText(stat.value, sx + 140, 996);
    });

    // Bottom Challenge CTA
    ctx.fillStyle = "#D4A843";
    roundRect(ctx, 96, 1106, 888, 128, 32);
    ctx.fill();
    ctx.fillStyle = "#0B3022";
    ctx.font = "bold 34px sans-serif";
    ctx.fillText("Think you can run a ₦1M Ajo better?", 540, 1162);
    ctx.font = "bold 28px monospace";
    ctx.fillText("PLAY FREE AT AJOSE.NG/PLAY", 540, 1206);
    ctx.textAlign = "left";

    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), "image/png")
    );
  };

  const handleDownloadOrShare = async (preferShare: boolean) => {
    setGenerating(true);
    try {
      const blob = await renderCardBlob();
      if (!blob) {
        toast.error("Could not generate score card.");
        return;
      }

      const fileName = `ajose-no-wahala-${score}.png`;
      const file = new File([blob], fileName, { type: "image/png" });

      if (
        preferShare &&
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `Àjọṣe Game: ${archetype.title}`,
          text: shareText,
          files: [file],
        });
        trackEvent("game_shared_native", { mode, score, archetype: archetype.id });
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Score card downloaded! Drop it on WhatsApp Status or X.");
      trackEvent("game_card_downloaded", { mode, score, archetype: archetype.id });
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        toast.error("Could not share card right now.");
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      toast.success("Challenge message copied! Paste it in your WhatsApp group.");
      trackEvent("game_link_copied", { mode, score });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Could not copy challenge link.");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2.5">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackEvent("game_shared_whatsapp", {
              mode,
              score,
              archetype: archetype.id,
            })
          }
          className="flex-1 min-h-[48px] px-5 py-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>Challenge Squad on WhatsApp</span>
        </a>

        <button
          type="button"
          disabled={generating}
          onClick={() => handleDownloadOrShare(true)}
          className="flex-1 min-h-[48px] px-5 py-3 rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          {generating ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <Share2 className="w-4 h-4 shrink-0" />
          )}
          <span>Share Score Card</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          disabled={generating}
          onClick={() => handleDownloadOrShare(false)}
          className="flex-1 min-h-[44px] px-4 py-2.5 rounded-full bg-white border border-[#0B3022]/15 hover:border-[#D4A843] text-[#0B3022] font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Download PNG Card</span>
        </button>

        <button
          type="button"
          onClick={handleCopyLink}
          className="flex-1 min-h-[44px] px-4 py-2.5 rounded-full bg-white border border-[#0B3022]/15 hover:border-[#D4A843] text-[#0B3022] font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer"
        >
          {copied ? (
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <Link2 className="w-4 h-4 shrink-0" />
          )}
          <span>{copied ? "Copied!" : "Copy Challenge Text"}</span>
        </button>
      </div>
    </div>
  );
}
