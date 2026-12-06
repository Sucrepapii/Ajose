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
 * Generates a luxury editorial 1080x1920 (WhatsApp/IG Story) or 1080x1080 (Square) PNG Blob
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

  // 1. Deep Obsidian-Forest Gradient + Dual Ambient Glows
  const baseGrad = ctx.createLinearGradient(0, 0, W, H);
  baseGrad.addColorStop(0, "#051912");
  baseGrad.addColorStop(0.5, "#0B3224");
  baseGrad.addColorStop(1, "#04140E");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  const emeraldGlow = ctx.createRadialGradient(W * 0.5, H * 0.36, 40, W * 0.5, H * 0.36, W * 0.78);
  emeraldGlow.addColorStop(0, "rgba(22, 114, 78, 0.52)");
  emeraldGlow.addColorStop(0.6, "rgba(11, 48, 34, 0.25)");
  emeraldGlow.addColorStop(1, "rgba(4, 20, 14, 0)");
  ctx.fillStyle = emeraldGlow;
  ctx.fillRect(0, 0, W, H);

  const goldAura = ctx.createRadialGradient(W * 0.5, H * 0.14, 15, W * 0.5, H * 0.14, 520);
  goldAura.addColorStop(0, "rgba(232, 197, 108, 0.28)");
  goldAura.addColorStop(1, "rgba(212, 168, 67, 0)");
  ctx.fillStyle = goldAura;
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle Woven Adire Diamond Lattice Pattern
  ctx.save();
  ctx.strokeStyle = "rgba(212, 168, 67, 0.055)";
  ctx.lineWidth = 1.5;
  const step = 96;
  for (let x = -step; x < W + step; x += step) {
    for (let y = -step; y < H + step; y += step) {
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y);
      ctx.lineTo(x + step, y + step / 2);
      ctx.lineTo(x + step / 2, y + step);
      ctx.lineTo(x, y + step / 2);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();

  // 3. Diagonal Foil Sheen Band Across Poster
  ctx.save();
  const sheenGrad = ctx.createLinearGradient(0, H * 0.15, W, H * 0.65);
  sheenGrad.addColorStop(0, "rgba(255, 240, 181, 0)");
  sheenGrad.addColorStop(0.5, "rgba(255, 240, 181, 0.055)");
  sheenGrad.addColorStop(1, "rgba(255, 240, 181, 0)");
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // 4. Outer Luxury Double Gold Frame + Corner Filigree
  const pad = isStory ? 52 : 38;
  const frameGrad = ctx.createLinearGradient(pad, pad, W - pad, H - pad);
  frameGrad.addColorStop(0, "#F3D785");
  frameGrad.addColorStop(0.5, "#C8962E");
  frameGrad.addColorStop(1, "#F3D785");

  drawRoundedRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 38);
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  drawRoundedRect(ctx, pad + 16, pad + 16, W - (pad + 16) * 2, H - (pad + 16) * 2, 26);
  ctx.strokeStyle = "rgba(212, 168, 67, 0.24)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Corner gold sparks
  const sparkPoints = [
    [pad + 44, pad + 44],
    [W - pad - 44, pad + 44],
    [pad + 44, H - pad - 44],
    [W - pad - 44, H - pad - 44],
  ];
  ctx.fillStyle = "rgba(243, 215, 133, 0.65)";
  for (const [sx, sy] of sparkPoints) {
    ctx.beginPath();
    ctx.arc(sx, sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Load Brand Logo & Referral QR
  const referralUrl = `https://ajose.ng/signup?ref=${encodeURIComponent(data.member.referralCode)}`;
  const [logoImg, qrDataUrl] = await Promise.all([
    loadImage("/ajose-brand-pot.png"),
    QRCode.toDataURL(referralUrl, {
      margin: 1,
      width: 240,
      color: { dark: "#0B3022", light: "#FAF7F0" },
    }).catch(() => null),
  ]);
  const qrImg = qrDataUrl ? await loadImage(qrDataUrl) : null;

  const contentX = pad + 58;
  const contentW = W - contentX * 2;
  const headerY = isStory ? 156 : 112;

  // Brand Emblem + Title
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(contentX + 46, headerY + 18, 46, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(212, 168, 67, 0.16)";
    ctx.fill();
    ctx.clip();
    ctx.drawImage(logoImg, contentX + 2, headerY - 26, 88, 88);
    ctx.restore();
  }

  ctx.fillStyle = "#FAF7F0";
  ctx.font = "bold 66px Georgia, 'Times New Roman', serif";
  ctx.textBaseline = "middle";
  ctx.fillText("Àjọṣe", contentX + (logoImg ? 114 : 0), headerY + 20);

  // Gold Edition Pill
  const pillW = 300;
  const pillH = 58;
  const pillX = contentX + contentW - pillW;
  const pillY = headerY - 8;
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
  pillGrad.addColorStop(0, "#FFF0B5");
  pillGrad.addColorStop(0.5, "#E2B954");
  pillGrad.addColorStop(1, "#C28F28");
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 29);
  ctx.fillStyle = pillGrad;
  ctx.fill();

  ctx.fillStyle = "#0B3022";
  ctx.font = "900 24px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(`${data.year} WRAPPED`, pillX + pillW / 2, pillY + pillH / 2 + 1);
  ctx.textAlign = "left";

  // 6. Member Identity & Persona Foil Strip
  const idBarY = isStory ? 290 : 206;
  const idBarH = isStory ? 116 : 86;
  drawRoundedRect(ctx, contentX, idBarY, contentW, idBarH, 28);
  ctx.fillStyle = "rgba(255, 255, 255, 0.075)";
  ctx.fill();
  ctx.strokeStyle = "rgba(232, 197, 108, 0.42)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = isStory
    ? "700 40px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    : "700 32px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(data.member.alias, contentX + 34, idBarY + idBarH / 2 + 2);

  const personaText = data.persona.title;
  ctx.font = isStory
    ? "800 23px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    : "800 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const pPillW = Math.min(contentW * 0.54, Math.max(260, ctx.measureText(personaText).width + 58));
  const pPillH = isStory ? 62 : 48;
  const pPillX = contentX + contentW - pPillW - 24;
  const pPillY = idBarY + (idBarH - pPillH) / 2;

  const pGrad = ctx.createLinearGradient(pPillX, pPillY, pPillX + pPillW, pPillY);
  pGrad.addColorStop(0, "#FFF0B5");
  pGrad.addColorStop(1, "#C8962E");
  drawRoundedRect(ctx, pPillX, pPillY, pPillW, pPillH, pPillH / 2);
  ctx.fillStyle = pGrad;
  ctx.fill();

  ctx.fillStyle = "#0B3022";
  ctx.textAlign = "center";
  ctx.fillText(personaText, pPillX + pPillW / 2, pPillY + pPillH / 2 + 1);
  ctx.textAlign = "left";

  // 7. 2x2 Frosted Emerald & Metallic Gold KPI Tiles
  const gridY = isStory ? 464 : 324;
  const gap = isStory ? 30 : 22;
  const tileW = (contentW - gap) / 2;
  const tileH = isStory ? 290 : 186;

  const tiles = [
    {
      label: options.hideAmounts ? "SAVER RANKING" : "TOTAL STACKED",
      value: options.hideAmounts
        ? `Top ${data.savings.percentileTopPct}%`
        : formatNaira(data.savings.totalSaved),
      sub: `${data.savings.contributionCount} automated sweeps`,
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

    drawRoundedRect(ctx, tx, ty, tileW, tileH, 30);
    const tileGrad = ctx.createLinearGradient(tx, ty, tx, ty + tileH);
    tileGrad.addColorStop(0, "rgba(255, 255, 255, 0.11)");
    tileGrad.addColorStop(1, "rgba(7, 32, 23, 0.72)");
    ctx.fillStyle = tileGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(232, 197, 108, 0.48)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#E8C56C";
    ctx.font = isStory
      ? "800 22px ui-monospace, SFMono-Regular, Menlo, monospace"
      : "800 18px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(tile.label, tx + tileW / 2, ty + (isStory ? 74 : 48));

    const valGrad = ctx.createLinearGradient(tx, ty + 90, tx, ty + tileH - 60);
    valGrad.addColorStop(0, "#FFFFFF");
    valGrad.addColorStop(1, "#FFF0B5");
    ctx.fillStyle = valGrad;
    const valLen = tile.value.length;
    const valSize = isStory ? (valLen > 10 ? 48 : 60) : valLen > 10 ? 36 : 46;
    ctx.font = `900 ${valSize}px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
    ctx.fillText(tile.value, tx + tileW / 2, ty + tileH / 2 + (isStory ? 10 : 6));

    ctx.fillStyle = "rgba(250, 247, 240, 0.72)";
    ctx.font = isStory
      ? "600 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
      : "600 18px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(tile.sub, tx + tileW / 2, ty + tileH - (isStory ? 44 : 28));
    ctx.textAlign = "left";
  });

  // 8. Persona Bio Banner (Story Format)
  if (isStory) {
    const bioY = gridY + tileH * 2 + gap + 122;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(250, 247, 240, 0.88)";
    ctx.font = "500 32px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(`"${data.persona.tagline}"`, W / 2, bioY, contentW - 36);
    ctx.textAlign = "left";
  }

  // 9. Signature Motto
  const mottoY = isStory ? H - 368 : H - 234;
  ctx.textAlign = "center";
  ctx.fillStyle = "#FFF6D1";
  ctx.font = isStory
    ? "italic 700 60px Georgia, 'Times New Roman', serif"
    : "italic 700 44px Georgia, 'Times New Roman', serif";
  ctx.fillText("Turn by turn, no wahala.", W / 2, mottoY);
  ctx.textAlign = "left";

  // Gold Gradient Divider
  const divY = isStory ? H - 286 : H - 180;
  const divGrad = ctx.createLinearGradient(contentX, divY, contentX + contentW, divY);
  divGrad.addColorStop(0, "rgba(212, 168, 67, 0.1)");
  divGrad.addColorStop(0.5, "rgba(243, 215, 133, 0.7)");
  divGrad.addColorStop(1, "rgba(212, 168, 67, 0.1)");
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(contentX, divY);
  ctx.lineTo(contentX + contentW, divY);
  ctx.stroke();

  // 10. Referral Footer + QR Code
  const footerY = isStory ? H - 178 : H - 116;
  ctx.fillStyle = "#FAF7F0";
  ctx.font = isStory
    ? "800 34px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    : "800 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText("ajose.ng • Join my circle", contentX, footerY - 12);

  ctx.fillStyle = "#E8C56C";
  ctx.font = isStory
    ? "800 24px ui-monospace, SFMono-Regular, Menlo, monospace"
    : "800 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(`REF CODE: ${data.member.referralCode}`, contentX, footerY + 34);

  if (qrImg) {
    const qrSize = isStory ? 148 : 96;
    const qrX = contentX + contentW - qrSize;
    const qrY = divY + (isStory ? 28 : 16);
    drawRoundedRect(ctx, qrX - 9, qrY - 9, qrSize + 18, qrSize + 18, 18);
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
