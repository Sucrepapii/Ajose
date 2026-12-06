"use client";

import QRCode from "qrcode";
import type { AjoseWrappedData } from "@/utils/wrappedEngine";

export type ShareCardFormat = "story" | "square";

function formatNaira(n: number): string {
  return `₦${Math.round(n || 0).toLocaleString("en-NG")}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Generates a crisp 1080x1920 (WhatsApp/IG Story) or 1080x1080 (Square) PNG Blob
 * entirely on the client (zero server cost, works on mobile web & Capacitor).
 */
export async function renderWrappedPosterBlob(
  data: AjoseWrappedData,
  options: { format: ShareCardFormat; hideAmounts: boolean }
): Promise<Blob> {
  const isStory = options.format === "story";
  const W = 1080;
  const H = isStory ? 1920 : 1080;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  // 1. Deep Forest background with subtle emerald + gold radial aura
  ctx.fillStyle = "#08241A";
  ctx.fillRect(0, 0, W, H);

  const emeraldGlow = ctx.createRadialGradient(W * 0.5, H * 0.34, 60, W * 0.5, H * 0.34, W * 0.75);
  emeraldGlow.addColorStop(0, "rgba(22, 92, 64, 0.72)");
  emeraldGlow.addColorStop(0.55, "rgba(11, 48, 34, 0.85)");
  emeraldGlow.addColorStop(1, "rgba(7, 29, 21, 1)");
  ctx.fillStyle = emeraldGlow;
  ctx.fillRect(0, 0, W, H);

  const goldAura = ctx.createRadialGradient(W * 0.5, H * 0.16, 10, W * 0.5, H * 0.16, 420);
  goldAura.addColorStop(0, "rgba(212, 168, 67, 0.22)");
  goldAura.addColorStop(1, "rgba(212, 168, 67, 0)");
  ctx.fillStyle = goldAura;
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle Ankara-inspired corner geometric lines
  ctx.strokeStyle = "rgba(212, 168, 67, 0.14)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const offset = i * 28;
    // Top-left diagonal accent
    ctx.beginPath();
    ctx.moveTo(42 + offset, 42);
    ctx.lineTo(42, 42 + offset);
    ctx.stroke();
    // Bottom-right diagonal accent
    ctx.beginPath();
    ctx.moveTo(W - 42 - offset, H - 42);
    ctx.lineTo(W - 42, H - 42 - offset);
    ctx.stroke();
  }

  // Outer luxury gold double frame
  const pad = isStory ? 54 : 40;
  drawRoundedRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 36);
  ctx.strokeStyle = "rgba(212, 168, 67, 0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();

  drawRoundedRect(ctx, pad + 14, pad + 14, W - (pad + 14) * 2, H - (pad + 14) * 2, 26);
  ctx.strokeStyle = "rgba(212, 168, 67, 0.18)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 3. Load brand pot emblem & QR code in parallel
  const referralUrl = `https://ajose.ng/signup?ref=${encodeURIComponent(data.member.referralCode)}`;
  const [logoImg, qrDataUrl] = await Promise.all([
    loadImage("/ajose-brand-pot.png"),
    QRCode.toDataURL(referralUrl, {
      margin: 1,
      width: 220,
      color: { dark: "#0B3022", light: "#FAF7F0" },
    }).catch(() => null),
  ]);
  const qrImg = qrDataUrl ? await loadImage(qrDataUrl) : null;

  // 4. Header: Brand Logo + Àjọṣe + "{YEAR} WRAPPED" gold pill
  const headerY = isStory ? 148 : 108;
  const contentX = pad + 56;
  const contentW = W - contentX * 2;

  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(contentX + 44, headerY + 20, 44, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, contentX, headerY - 24, 88, 88);
    ctx.restore();
  }

  ctx.fillStyle = "#FAF7F0";
  ctx.font = "bold 62px Georgia, 'Times New Roman', serif";
  ctx.textBaseline = "middle";
  ctx.fillText("Àjọṣe", contentX + (logoImg ? 108 : 0), headerY + 22);

  // Gold edition pill on right
  const pillW = 290;
  const pillH = 56;
  const pillX = contentX + contentW - pillW;
  const pillY = headerY - 6;
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
  pillGrad.addColorStop(0, "#E7C46B");
  pillGrad.addColorStop(1, "#C4922B");
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 28);
  ctx.fillStyle = pillGrad;
  ctx.fill();

  ctx.fillStyle = "#0B3022";
  ctx.font = "800 24px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(`${data.year} WRAPPED`, pillX + pillW / 2, pillY + pillH / 2 + 1);
  ctx.textAlign = "left";

  // 5. Member Identity & Persona Pill Bar
  const idBarY = isStory ? 286 : 206;
  const idBarH = isStory ? 114 : 86;
  drawRoundedRect(ctx, contentX, idBarY, contentW, idBarH, 26);
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fill();
  ctx.strokeStyle = "rgba(212, 168, 67, 0.32)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#FAF7F0";
  ctx.font = isStory
    ? "700 40px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    : "700 32px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(data.member.alias, contentX + 34, idBarY + idBarH / 2 + 2);

  // Persona pill inside member bar
  const personaText = data.persona.title;
  ctx.font = isStory
    ? "800 23px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    : "800 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const measuredPersona = ctx.measureText(personaText).width;
  const pPillW = Math.min(contentW * 0.52, Math.max(250, measuredPersona + 56));
  const pPillH = isStory ? 60 : 48;
  const pPillX = contentX + contentW - pPillW - 24;
  const pPillY = idBarY + (idBarH - pPillH) / 2;

  const pGrad = ctx.createLinearGradient(pPillX, pPillY, pPillX + pPillW, pPillY);
  pGrad.addColorStop(0, "#E7C46B");
  pGrad.addColorStop(1, "#C4922B");
  drawRoundedRect(ctx, pPillX, pPillY, pPillW, pPillH, pPillH / 2);
  ctx.fillStyle = pGrad;
  ctx.fill();

  ctx.fillStyle = "#0B3022";
  ctx.textAlign = "center";
  ctx.fillText(personaText, pPillX + pPillW / 2, pPillY + pPillH / 2 + 1);
  ctx.textAlign = "left";

  // 6. 2x2 Frosted Emerald KPI Stat Cards
  const gridY = isStory ? 462 : 326;
  const gap = isStory ? 30 : 22;
  const tileW = (contentW - gap) / 2;
  const tileH = isStory ? 286 : 186;

  const tiles = [
    {
      label: options.hideAmounts ? "SAVER RANKING" : "TOTAL STACKED",
      value: options.hideAmounts
        ? `Top ${data.savings.percentileTopPct}%`
        : formatNaira(data.savings.totalSaved),
      sub: `${data.savings.contributionCount} settled sweeps`,
    },
    {
      label: options.hideAmounts ? "PAYOUT MILESTONE" : "BIGGEST PAYOUT",
      value: options.hideAmounts
        ? `${data.payouts.payoutCount} ${data.payouts.payoutCount === 1 ? "Pot" : "Pots"}`
        : data.payouts.biggestPayoutAmount > 0
        ? formatNaira(data.payouts.biggestPayoutAmount)
        : "On Deck",
      sub: data.payouts.biggestPayoutCircle
        ? data.payouts.biggestPayoutCircle.slice(0, 26)
        : "Zero stories",
    },
    {
      label: "ON-TIME SWEEPS",
      value: `${data.discipline.onTimeRate}%`,
      sub:
        data.discipline.longestStreak > 0
          ? `${data.discipline.longestStreak}-turn clean streak`
          : `Trust ${data.member.creditScore}/100`,
    },
    {
      label: "CIRCLES & TRIBE",
      value: `${data.tribe.circlesCount} ${data.tribe.circlesCount === 1 ? "Circle" : "Circles"}`,
      sub:
        data.tribe.coSaversCount > 0
          ? `${data.tribe.coSaversCount} co-savers pooled`
          : data.member.trustTier,
    },
  ];

  tiles.forEach((tile, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = contentX + col * (tileW + gap);
    const ty = gridY + row * (tileH + gap);

    drawRoundedRect(ctx, tx, ty, tileW, tileH, 28);
    const tileGrad = ctx.createLinearGradient(tx, ty, tx, ty + tileH);
    tileGrad.addColorStop(0, "rgba(255, 255, 255, 0.08)");
    tileGrad.addColorStop(1, "rgba(11, 48, 34, 0.55)");
    ctx.fillStyle = tileGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(212, 168, 67, 0.42)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#D4A843";
    ctx.font = isStory
      ? "700 22px ui-monospace, SFMono-Regular, Menlo, monospace"
      : "700 18px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(tile.label, tx + tileW / 2, ty + (isStory ? 74 : 48));

    ctx.fillStyle = "#FFFFFF";
    const valLen = tile.value.length;
    const valSize = isStory
      ? valLen > 10
        ? 48
        : 58
      : valLen > 10
      ? 36
      : 44;
    ctx.font = `800 ${valSize}px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
    ctx.fillText(tile.value, tx + tileW / 2, ty + tileH / 2 + (isStory ? 10 : 6));

    ctx.fillStyle = "rgba(250, 247, 240, 0.65)";
    ctx.font = isStory
      ? "500 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
      : "500 18px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(tile.sub, tx + tileW / 2, ty + tileH - (isStory ? 44 : 28));
    ctx.textAlign = "left";
  });

  // 7. Persona Bio Quote (Story gets extra breathing room)
  if (isStory) {
    const bioY = gridY + tileH * 2 + gap + 120;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(250, 247, 240, 0.84)";
    ctx.font = "500 32px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(`"${data.persona.tagline}"`, W / 2, bioY, contentW - 40);
    ctx.textAlign = "left";
  }

  // 8. Signature Motto ("Turn by turn, no wahala.")
  const mottoY = isStory ? H - 365 : H - 235;
  ctx.textAlign = "center";
  ctx.fillStyle = "#FAF7F0";
  ctx.font = isStory
    ? "italic 600 58px Georgia, 'Times New Roman', serif"
    : "italic 600 42px Georgia, 'Times New Roman', serif";
  ctx.fillText("Turn by turn, no wahala.", W / 2, mottoY);
  ctx.textAlign = "left";

  // Gold horizontal divider
  const divY = isStory ? H - 285 : H - 182;
  ctx.strokeStyle = "rgba(212, 168, 67, 0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentX, divY);
  ctx.lineTo(contentX + contentW, divY);
  ctx.stroke();

  // 9. Referral Footer + Crisp QR Code
  const footerY = isStory ? H - 180 : H - 118;
  ctx.fillStyle = "#FAF7F0";
  ctx.font = isStory
    ? "700 34px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    : "700 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText("ajose.ng • Join my circle", contentX, footerY - 12);

  ctx.fillStyle = "#D4A843";
  ctx.font = isStory
    ? "700 24px ui-monospace, SFMono-Regular, Menlo, monospace"
    : "700 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(`REF CODE: ${data.member.referralCode}`, contentX, footerY + 32);

  if (qrImg) {
    const qrSize = isStory ? 146 : 96;
    const qrX = contentX + contentW - qrSize;
    const qrY = divY + (isStory ? 28 : 16);
    drawRoundedRect(ctx, qrX - 8, qrY - 8, qrSize + 16, qrSize + 16, 16);
    ctx.fillStyle = "#FAF7F0";
    ctx.fill();
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error("Failed to export PNG image"));
      else resolve(blob);
    }, "image/png");
  });
}
