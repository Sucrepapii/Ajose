"use client";

import { useEffect } from "react";
import { toast } from "sonner";

export const REFERRAL_STORAGE_KEY = "ajose_referral_ref";
export const REFERRAL_COOKIE_NAME = "ajose_ref";
export const OWAMBE_PROMO_EXPIRES_AT = "2027-06-20T23:59:59+01:00";

export function isOwambePromoActive(nowMs: number = Date.now()): boolean {
  const expiryMs = Date.parse(OWAMBE_PROMO_EXPIRES_AT);
  return !Number.isNaN(expiryMs) && nowMs <= expiryMs;
}

/**
 * Reads a persisted referral code from URL `?ref=`, localStorage, or cookie.
 */
export function getStoredReferralCode(): string | null {
  if (typeof window === "undefined") return null;

  try {
    const params = new URLSearchParams(window.location.search);
    const urlRef = params.get("ref");
    if (urlRef && urlRef.trim()) {
      return urlRef.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32) || null;
    }
  } catch {
    // Ignore
  }

  try {
    const lsRef = localStorage.getItem(REFERRAL_STORAGE_KEY);
    if (lsRef && lsRef.trim()) {
      return lsRef.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32) || null;
    }
  } catch {
    // Ignore
  }

  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${REFERRAL_COOKIE_NAME}=([^;]*)`));
    if (match && match[1]) {
      const decoded = decodeURIComponent(match[1]).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32);
      if (decoded) return decoded;
    }
  } catch {
    // Ignore
  }

  return null;
}

/**
 * Persists a referral code to both localStorage and a 30-day cookie so it survives
 * landing-page browsing, email signup, and Google/Apple OAuth redirects.
 */
export function persistReferralCode(rawCode: string): string | null {
  if (typeof window === "undefined") return null;
  const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32);
  if (!clean) return null;

  try {
    localStorage.setItem(REFERRAL_STORAGE_KEY, clean);
  } catch {
    // Ignore
  }

  try {
    document.cookie = `${REFERRAL_COOKIE_NAME}=${encodeURIComponent(clean)}; path=/; max-age=2592000; SameSite=Lax`;
  } catch {
    // Ignore
  }

  return clean;
}

export function clearStoredReferralCode() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore
  }
  try {
    document.cookie = `${REFERRAL_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // Ignore
  }
}

/**
 * Silent site-wide listener mounted in MarketingLayout.
 * Captures `?ref=OWAMBE` (from the printed 8x8ft & roll-up event banners) or any
 * member referral link the moment a visitor lands on ajose.ng, preserving it cleanly
 * until they complete signup (Email, Google, or Apple).
 */
export function ReferralCapture() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get("ref");
    if (!refParam || !refParam.trim()) return;

    const clean = persistReferralCode(refParam);
    if (!clean) return;

    if (clean === "OWAMBE" && isOwambePromoActive()) {
      try {
        const toastShownKey = "ajose_owambe_toast_shown";
        if (!sessionStorage.getItem(toastShownKey)) {
          sessionStorage.setItem(toastShownKey, "1");
          toast.success(
            "Owambe VIP Perk unlocked! Sign up to enjoy 1.5% platform fee for 6 months (until June 20, 2027).",
            { duration: 6000 }
          );
        }
      } catch {
        // Ignore sessionStorage errors
      }
    }
  }, []);

  return null;
}
