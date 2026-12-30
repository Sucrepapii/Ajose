"use client";

import { useState } from "react";
import { MessageCircle, Download, Link2, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Archetype, GameMode } from "@/data/ajoGameCards";
import { trackEvent } from "@/components/Analytics";

export type ShareCardSize = "story" | "feed";

interface ShareCardProps {
  archetype: Archetype;
  mode: GameMode;
  score: number;
  monthReached: number;
  trust: number;
  survived: boolean;
  lastCharacter: string | null;
  referralCode?: string | null;
  preservedRef?: string | null;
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

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(" ");
  let line = "";
  let y = startY;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = word;
      y += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y);
  return y;
}

export async function renderShareCardBlob(
  props: {
    archetype: Archetype;
    mode: GameMode;
    score: number;
    monthReached: number;
    trust: number;
    survived: boolean;
  },
  size: ShareCardSize
): Promise<Blob | null> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 1080;
  const height = size === "story" ? 1920 : 1080;
  const isStory = size === "story";

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Resolve loaded serif font family name for canvas
  const computedSerif =
    getComputedStyle(document.documentElement)
      .getPropertyValue("--font-instrument-serif")
      .trim() || '"Instrument Serif", Georgia, serif';
  const serifFamily = computedSerif.includes("Georgia")
    ? computedSerif
    : `${computedSerif}, Georgia, serif`;

  // Deep Forest background
  ctx.fillStyle = "#0B3022";
  ctx.fillRect(0, 0, width, height);

  // Faint diagonal gold band
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.34);
  const bandGrad = ctx.createLinearGradient(-900, 0, 900, 0);
  bandGrad.addColorStop(0, "rgba(212, 168, 67, 0.0)");
  bandGrad.addColorStop(0.5, "rgba(212, 168, 67, 0.09)");
  bandGrad.addColorStop(1, "rgba(212, 168, 67, 0.0)");
  ctx.fillStyle = bandGrad;
  ctx.fillRect(-1100, -180, 2200, 360);
  ctx.restore();

  // Subtle paper grain dots
  ctx.fillStyle = "rgba(243, 238, 227, 0.025)";
  for (let i = 0; i < (isStory ? 900 : 520); i++) {
    const gx = (i * 197) % width;
    const gy = (i * 353) % height;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Outer gold hairline frame
  ctx.strokeStyle = "rgba(212, 168, 67, 0.35)";
  ctx.lineWidth = 3;
  roundRect(ctx, 44, 44, width - 88, height - 88, 44);
  ctx.stroke();

  // Top label
  ctx.textAlign = "center";
  ctx.fillStyle = "#D4A843";
  ctx.font = "600 22px monospace";
  ctx.fillText(
    "NO WAHALA: RUN THE CIRCLE",
    width / 2,
    isStory ? 180 : 122
  );
  ctx.fillStyle = "rgba(243, 238, 227, 0.65)";
  ctx.font = "500 20px monospace";
  ctx.fillText(
    props.mode === "auto" ? "ÀJỌṢẸ AUTO MODE" : "OLD-SCHOOL WHATSAPP AJO",
    width / 2,
    isStory ? 222 : 158
  );

  // Cream rounded ticket panel
  const cardX = 88;
  const cardW = width - 176;
  const cardY = isStory ? 330 : 210;
  const cardH = isStory ? 1050 : 610;

  ctx.fillStyle = "#F3EEE3";
  roundRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fill();

  // Gold inner border inside cream ticket
  ctx.strokeStyle = "rgba(212, 168, 67, 0.55)";
  ctx.lineWidth = 3;
  roundRect(ctx, cardX + 22, cardY + 22, cardW - 44, cardH - 44, 34);
  ctx.stroke();

  // Status badge
  const statusText = props.survived
    ? "SURVIVED 12 MONTHS"
    : `ENDED AT MONTH ${props.monthReached}`;
  ctx.fillStyle = "#0B3022";
  const badgeW = 360;
  const badgeH = 52;
  const badgeY = cardY + (isStory ? 108 : 58);
  roundRect(ctx, width / 2 - badgeW / 2, badgeY, badgeW, badgeH, 26);
  ctx.fill();
  ctx.fillStyle = "#D4A843";
  ctx.font = "700 20px monospace";
  ctx.fillText(statusText, width / 2, badgeY + 34);

  // Archetype Title (Large Serif)
  ctx.fillStyle = "#0B3022";
  ctx.font = `${isStory ? 96 : 74}px ${serifFamily}`;
  const titleEndY = wrapText(
    ctx,
    props.archetype.title,
    width / 2,
    cardY + (isStory ? 295 : 206),
    cardW - 120,
    isStory ? 102 : 78
  );

  // Tagline
  ctx.fillStyle = "rgba(11, 48, 34, 0.72)";
  ctx.font = `${isStory ? 34 : 26}px sans-serif`;
  wrapText(
    ctx,
    props.archetype.tagline,
    width / 2,
    titleEndY + (isStory ? 74 : 52),
    cardW - 150,
    isStory ? 46 : 36
  );

  // Dotted ticket divider
  const divY = cardY + (isStory ? 660 : 395);
  ctx.strokeStyle = "rgba(11, 48, 34, 0.16)";
  ctx.setLineDash([10, 10]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cardX + 56, divY);
  ctx.lineTo(cardX + cardW - 56, divY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Three stat chips (Month reached, Trust, Score)
  const chipStats = [
    { label: "MONTH", value: `${props.monthReached}/12` },
    { label: "TRUST", value: `${props.trust}/100` },
    { label: "SCORE", value: props.score.toLocaleString("en-NG") },
  ];
  const chipGap = 24;
  const chipW = (cardW - 112 - chipGap * 2) / 3;
  const chipH = isStory ? 185 : 138;
  const chipY = divY + (isStory ? 96 : 42);

  chipStats.forEach((stat, idx) => {
    const cx = cardX + 56 + idx * (chipW + chipGap);
    ctx.fillStyle = "#E8E1CF";
    roundRect(ctx, cx, chipY, chipW, chipH, 26);
    ctx.fill();
    ctx.strokeStyle = "rgba(11, 48, 34, 0.08)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "rgba(11, 48, 34, 0.58)";
    ctx.font = `700 ${isStory ? 20 : 17}px monospace`;
    ctx.fillText(stat.label, cx + chipW / 2, chipY + (isStory ? 58 : 44));

    ctx.fillStyle = "#0B3022";
    ctx.font = `700 ${isStory ? 48 : 38}px sans-serif`;
    ctx.fillText(stat.value, cx + chipW / 2, chipY + (isStory ? 124 : 98));
  });

  // Footer: existing brand pot logo + wordmark + slogan + URL
  const footerY = isStory ? 1560 : 900;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("logo load failed"));
      img.src = "/ajose-brand-pot.png";
    });
    const potSize = isStory ? 96 : 64;
    ctx.drawImage(img, width / 2 - potSize / 2, footerY - (isStory ? 110 : 54), potSize, potSize);
  } catch {
    // Graceful text-only fallback
  }

  ctx.fillStyle = "#F3EEE3";
  ctx.font = `${isStory ? 56 : 42}px ${serifFamily}`;
  ctx.fillText("Àjọṣe", width / 2, footerY + (isStory ? 48 : 46));

  ctx.fillStyle = "#D4A843";
  ctx.font = `italic ${isStory ? 36 : 26}px ${serifFamily}`;
  ctx.fillText("Turn by turn, no wahala.", width / 2, footerY + (isStory ? 108 : 84));

  ctx.fillStyle = "rgba(243, 238, 227, 0.72)";
  ctx.font = `600 ${isStory ? 26 : 21}px monospace`;
  ctx.fillText("ajose.ng/play", width / 2, footerY + (isStory ? 168 : 122));

  ctx.textAlign = "left";

  return await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((blob) => resolve(blob), "image/png")
  );
}

export function ShareCard({
  archetype,
  mode,
  score,
  monthReached,
  trust,
  survived,
  lastCharacter,
  referralCode,
  preservedRef,
}: ShareCardProps) {
  const [size, setSize] = useState<ShareCardSize>("story");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeRef = referralCode || preservedRef || null;
  const playLink = activeRef
    ? `https://ajose.ng/play?ref=${encodeURIComponent(activeRef)}`
    : "https://ajose.ng/play";

  const challengeText = survived
    ? `I ran a 12-month Ajo with zero wahala. ${archetype.title}. Your turn: ${playLink}`
    : `I lasted until Month ${monthReached} before ${
        lastCharacter || "the group chat"
      } ghosted my ₦1M Ajo 😂 Can you beat me? ${playLink}`;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(challengeText)}`;

  const handleShare = async (forceDownload: boolean) => {
    setBusy(true);
    try {
      const blob = await renderShareCardBlob(
        { archetype, mode, score, monthReached, trust, survived },
        size
      );
      if (!blob) {
        toast.error("Could not create the score card.");
        return;
      }

      const fileName = `ajose-no-wahala-${size}-${score}.png`;
      const file = new File([blob], fileName, { type: "image/png" });

      if (
        !forceDownload &&
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `No Wahala: ${archetype.title}`,
          text: challengeText,
          files: [file],
        });
        trackEvent("game_shared_whatsapp", {
          mode,
          archetype: archetype.id,
          size,
          method: "native_file",
        });
        return;
      }

      if (!forceDownload) {
        window.open(whatsappUrl, "_blank", "noopener,noreferrer");
        trackEvent("game_shared_whatsapp", {
          mode,
          archetype: archetype.id,
          size,
          method: "wa_link",
        });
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
      toast.success("Score card downloaded.");
      trackEvent("game_image_downloaded", { mode, archetype: archetype.id, size });
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        toast.error("Could not share the card right now.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(challengeText);
      setCopied(true);
      toast.success("Challenge link copied.");
      setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  return (
    <div className="space-y-3">
      {/* Card size toggle */}
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setSize("story")}
          className={`min-h-[36px] px-3.5 rounded-full text-[11px] font-mono font-bold transition cursor-pointer border ${
            size === "story"
              ? "bg-[#D4A843] text-[#07241A] border-[#D4A843]"
              : "bg-transparent text-[#F3EEE3]/70 border-[#F3EEE3]/20 hover:border-[#D4A843]/50"
          }`}
        >
          Status 1080×1920
        </button>
        <button
          type="button"
          onClick={() => setSize("feed")}
          className={`min-h-[36px] px-3.5 rounded-full text-[11px] font-mono font-bold transition cursor-pointer border ${
            size === "feed"
              ? "bg-[#D4A843] text-[#07241A] border-[#D4A843]"
              : "bg-transparent text-[#F3EEE3]/70 border-[#F3EEE3]/20 hover:border-[#D4A843]/50"
          }`}
        >
          Feed 1080×1080
        </button>
      </div>

      {/* Primary WhatsApp Share */}
      <button
        type="button"
        disabled={busy}
        onClick={() => handleShare(false)}
        className="w-full min-h-[54px] rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#07241A] font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          <MessageCircle className="w-4 h-4 shrink-0" />
        )}
        <span>Challenge a friend on WhatsApp</span>
      </button>

      {/* Secondary Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleShare(true)}
          className="min-h-[46px] rounded-full bg-[#124A35] hover:bg-[#185c42] border border-[#D4A843]/25 text-[#F3EEE3] font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Download image</span>
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="min-h-[46px] rounded-full bg-[#124A35] hover:bg-[#185c42] border border-[#D4A843]/25 text-[#F3EEE3] font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-[#D4A843] shrink-0" />
          ) : (
            <Link2 className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{copied ? "Copied" : "Copy link"}</span>
        </button>
      </div>
    </div>
  );
}
