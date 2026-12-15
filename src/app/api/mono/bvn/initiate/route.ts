import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getClientIp } from "@/utils/rateLimit";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { fetchMonoLookup, getMonoLookupCandidateKeys } from "@/utils/mono";
import { enforceMonoGuard } from "@/utils/monoGuard";
import {
  bindBvnSession,
  checkBvnAttemptGuards,
  checkBvnHashUniqueness,
  hashBvn,
  recordDistinctBvnProbe,
} from "@/utils/bvnSecurity";

export const dynamic = "force-dynamic";

// Cost Control: 8-minute per-user+BVN session cache (aligned with Mono's 10-min TTL)
interface BvnSessionCache {
  sessionId: string;
  methods: any[];
  message: string;
  timestamp: number;
}
const bvnLookupCache = new Map<string, BvnSessionCache>();

if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of bvnLookupCache.entries()) {
      if (now - record.timestamp > 480_000) {
        bvnLookupCache.delete(key);
      }
    }
  }, 120_000).unref?.();
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const body = await req.json().catch(() => ({}));
    const rawBvn = String(body.bvn || "").replace(/\D/g, "");

    // 1. STRICT AUTH: Never allow anonymous / unauthenticated BVN lookups
    const supabaseUser = await createClient();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in to your Àjọṣe account before verifying your BVN." },
        { status: 401 }
      );
    }

    if (!/^\d{11}$/.test(rawBvn)) {
      return NextResponse.json({ error: "BVN must be exactly 11 digits." }, { status: 400 });
    }

    // 2. Early exit if this account is already BVN-verified (₦0 Mono cost)
    const adminClient = createAdminClient();
    const { data: existingProfile } = await adminClient
      .from("users")
      .select("id, bvn_verified")
      .eq("id", user.id)
      .maybeSingle();

    if (existingProfile?.bvn_verified || user.user_metadata?.bvn_verified === true) {
      return NextResponse.json({
        success: true,
        alreadyVerified: true,
        message: "BVN is already verified for your account.",
      });
    }

    // 3. Anti-Snooping Guards: 2-strike lockout + max 2 distinct BVNs per user & IP per day
    const bvnHash = hashBvn(rawBvn);
    const attemptGuard = checkBvnAttemptGuards({ user, bvnHash, ip: clientIp });
    if (!attemptGuard.allowed) {
      return attemptGuard.errorResponse!;
    }

    // 4. Salted BVN Hash Uniqueness Check BEFORE hitting Mono (₦0 cost)
    const uniqueCheck = await checkBvnHashUniqueness(bvnHash, user.id);
    if (!uniqueCheck.available) {
      return uniqueCheck.errorResponse!;
    }

    // 5. Per-user daily quota check
    const quotaResult = consumeQuota("BVN_LOOKUP", `user:${user.id}`);
    if (!quotaResult.allowed) {
      return createQuotaExceededResponse(quotaResult);
    }

    // 6. Per-user 8-minute session cache (prevents re-billing on retries)
    const cacheKey = `${user.id}:${bvnHash}`;
    const cached = bvnLookupCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 480_000) {
      await bindBvnSession({ sessionId: cached.sessionId, user, bvnHash });
      return NextResponse.json({
        success: true,
        sessionId: cached.sessionId,
        methods: cached.methods,
        message: cached.message,
        cached: true,
      });
    }

    if (getMonoLookupCandidateKeys().length === 0) {
      return NextResponse.json({ error: "Mono configuration error." }, { status: 500 });
    }

    // 7. Global Kill Switch, Verified-Email Anti-Bot Gate & DB-Backed Daily Circuit Breaker
    const guard = await enforceMonoGuard({
      endpoint: "bvn_initiate",
      estimatedCostNgn: 53.75,
      ip: clientIp,
      user,
      billable: true,
    });
    if (!guard.allowed) {
      return guard.errorResponse!;
    }

    // Track distinct BVN hash probe for this user & IP
    await recordDistinctBvnProbe({ user, bvnHash, ip: clientIp });

    // 8. Call Live Mono v2 Identity Lookup API (OTP Proof-of-Possession)
    const { response, data } = await fetchMonoLookup(
      "https://api.withmono.com/v2/lookup/bvn/initiate",
      {
        method: "POST",
        body: JSON.stringify({ bvn: rawBvn, scope: "identity" }),
      }
    );

    if (response.ok && data.status === "successful") {
      const sessionId = data.data.session_id;
      const methods = data.data.methods || [];
      const message = data.message || "Session initiated successfully.";

      bvnLookupCache.set(cacheKey, {
        sessionId,
        methods,
        message,
        timestamp: Date.now(),
      });

      await bindBvnSession({ sessionId, user, bvnHash });

      return NextResponse.json({
        success: true,
        sessionId,
        methods,
        message,
      });
    }

    return NextResponse.json(
      { error: "Unable to initiate BVN verification. Please double-check your 11-digit BVN and try again." },
      { status: response.status === 200 ? 400 : response.status }
    );
  } catch (err: any) {
    console.error("BVN Initiate Error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
