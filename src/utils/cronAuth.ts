import { NextRequest } from "next/server";

/**
 * Shared Cron Authentication Validator
 *
 * Strictly enforces that incoming requests provide a valid CRON_SECRET
 * via Authorization: Bearer <secret> or x-cron-secret header.
 */
export function verifyCronAuth(req: NextRequest): boolean {
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  if (cronSecret.length < 16) {
    console.error("[Cron Auth]: CRON_SECRET is missing or shorter than 16 characters.");
    return false;
  }

  const authHeader = req.headers.get("authorization")?.trim();
  const xCronSecret = req.headers.get("x-cron-secret")?.trim();

  if (authHeader) {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (token === cronSecret) {
      return true;
    }
  }

  if (xCronSecret && xCronSecret === cronSecret) {
    return true;
  }

  return false;
}
