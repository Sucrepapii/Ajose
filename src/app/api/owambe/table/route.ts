import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { STANDARD_DEMO_TABLES, TableFundRecord } from "@/utils/owambeConfig";
import { getSuperAdminSession } from "@/utils/adminAuth";

export const dynamic = "force-dynamic";

/**
 * Strips private PII (emails & phone numbers) from public single-table responses.
 * Full PII is returned ONLY to authenticated Admin/Event Partner staff.
 */
function sanitizePublicTable(table: TableFundRecord): TableFundRecord {
  return {
    ...table,
    leaderEmail: undefined,
    leaderPhone: "",
    contributions: (table.contributions || []).map((c) => ({
      ...c,
      email: undefined,
      phone: undefined,
    })),
  };
}

/**
 * API to Fetch, Create, and Update Owambe Squad Table Funds.
 * Security hardening:
 * - GET ?all=true: Admin/Event Partner session REQUIRED (blocks public PII dump)
 * - GET ?id= / ?q=: Returns PII-sanitized public view unless caller is authenticated staff
 * - POST: Creates new squad tables only (never overwrites existing tables!)
 * - PUT: Admin/Staff can manage freely; non-admin updates cannot forge paid=true without server verification
 * - DELETE: Admin/Staff session REQUIRED
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id")?.trim();
    const query = searchParams.get("q")?.trim();
    const all = searchParams.get("all");

    const adminSession = await getSuperAdminSession();
    const isStaff = adminSession.isAuthenticated;

    // Fetch all tables for admin desk — STRICTLY requires authenticated staff session
    if (all === "true" || (!id && !query)) {
      if (!isStaff) {
        return NextResponse.json({ error: "Unauthorized. Admin session required." }, { status: 401 });
      }

      const supabase = createAdminClient();
      const { data: records, error } = await supabase
        .from("feedback")
        .select("*")
        .eq("category", "owambe_table")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("[Owambe Table GET All Error]:", error);
      }

      const tables: TableFundRecord[] = [];
      if (records) {
        for (const row of records) {
          try {
            const parsed = JSON.parse(row.message);
            tables.push(parsed);
          } catch (_) {}
        }
      }

      return NextResponse.json({ success: true, tables });
    }

    const lookupTarget = id || query;
    if (!lookupTarget) {
      return NextResponse.json({ error: "Missing id or query parameter." }, { status: 400 });
    }
    const cleanTarget = lookupTarget.toLowerCase();

    const supabase = createAdminClient();
    const cleanDigits = lookupTarget.replace(/\D/g, "");
    const normalizedPhone = cleanDigits.startsWith("234")
      ? "0" + cleanDigits.slice(3)
      : cleanDigits;

    let queryBuilder = supabase
      .from("feedback")
      .select("*")
      .eq("category", "owambe_table")
      .order("created_at", { ascending: false });

    if (id) {
      queryBuilder = queryBuilder.eq("location", id);
    }

    const { data: records, error } = await queryBuilder.limit(20);
    if (error) {
      console.error("[Owambe Table GET DB Error]:", error);
    }

    if (records && records.length > 0) {
      for (const row of records) {
        try {
          const parsed: TableFundRecord = JSON.parse(row.message);
          if (id && parsed.id.toLowerCase() === id.toLowerCase()) {
            return NextResponse.json({
              success: true,
              table: isStaff ? parsed : sanitizePublicTable(parsed),
            });
          }
          if (query) {
            const tablePhoneDigits = (parsed.leaderPhone || "").replace(/\D/g, "");
            const tableNormPhone = tablePhoneDigits.startsWith("234")
              ? "0" + tablePhoneDigits.slice(3)
              : tablePhoneDigits;

            if (
              parsed.id.toLowerCase() === cleanTarget ||
              parsed.squadName.toLowerCase().includes(cleanTarget) ||
              (normalizedPhone.length >= 7 && tableNormPhone.includes(normalizedPhone))
            ) {
              return NextResponse.json({
                success: true,
                table: isStaff ? parsed : sanitizePublicTable(parsed),
              });
            }
          }
        } catch (_) {}
      }
    }

    const demoFound = STANDARD_DEMO_TABLES.find(
      (t) => t.id.toLowerCase() === cleanTarget
    );
    if (demoFound) {
      return NextResponse.json({
        success: true,
        table: isStaff ? demoFound : sanitizePublicTable(demoFound),
      });
    }

    return NextResponse.json({ success: false, error: "Squad table not found." }, { status: 404 });
  } catch (err: any) {
    console.error("[Owambe Table GET Exception]:", err);
    return NextResponse.json({ error: err.message || "Failed to load table." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const fundData = await req.json();

    if (!fundData || !fundData.id || !fundData.squadName || !fundData.leaderEmail) {
      return NextResponse.json({ error: "Invalid squad table data." }, { status: 400 });
    }

    const supabase = createAdminClient();

    // Prevent overwriting an existing table via unauthenticated POST
    const { data: existing } = await supabase
      .from("feedback")
      .select("id")
      .eq("category", "owambe_table")
      .eq("location", fundData.id)
      .limit(1);

    if (existing && existing.length > 0) {
      return NextResponse.json(
        { error: "A table with this ID already exists." },
        { status: 409 }
      );
    }

    // Force all newly created seats to paid: false server-side (zero self-crediting!)
    const sanitizedNewTable: TableFundRecord = {
      ...fundData,
      contributions: Array.isArray(fundData.contributions)
        ? fundData.contributions.map((c: any) => ({ ...c, paid: false, paidAt: undefined }))
        : [],
    };

    const { error } = await supabase.from("feedback").insert({
      category: "owambe_table",
      name: sanitizedNewTable.squadName,
      email: sanitizedNewTable.leaderEmail,
      location: sanitizedNewTable.id,
      country_code: sanitizedNewTable.leaderPhone || "",
      source_url: sanitizedNewTable.id,
      message: JSON.stringify(sanitizedNewTable),
    });

    if (error) {
      console.error("[Owambe Table POST Error]:", error);
      return NextResponse.json({ error: "Failed to persist table." }, { status: 500 });
    }

    return NextResponse.json({ success: true, id: sanitizedNewTable.id });
  } catch (err: any) {
    console.error("[Owambe Table POST Exception]:", err);
    return NextResponse.json({ error: err.message || "Server error creating table." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const adminSession = await getSuperAdminSession();
    const isStaff = adminSession.isAuthenticated;

    const updatedFund = await req.json();
    if (!updatedFund || !updatedFund.id) {
      return NextResponse.json({ error: "Missing table id." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data: existing } = await supabase
      .from("feedback")
      .select("id, message")
      .eq("category", "owambe_table")
      .eq("location", updatedFund.id)
      .limit(1);

    if (!isStaff) {
      if (!existing || existing.length === 0) {
        return NextResponse.json({ error: "Table not found." }, { status: 404 });
      }

      // Non-staff callers MUST prove a gateway-verified transaction before marking a single seat paid
      const verifyRef = typeof updatedFund._verifiedReference === "string" ? updatedFund._verifiedReference.trim() : "";
      const targetSlot = Number(updatedFund._verifiedSlot);
      if (!verifyRef || !Number.isInteger(targetSlot) || targetSlot < 1) {
        return NextResponse.json(
          { error: "Unauthorized. Payment status can only be updated by staff or verified gateway callbacks." },
          { status: 403 }
        );
      }

      let serverTable: TableFundRecord;
      try {
        serverTable = JSON.parse(existing[0].message);
      } catch {
        return NextResponse.json({ error: "Corrupted table record." }, { status: 500 });
      }

      const requiredAmount = Math.round(Number(serverTable.perMemberTotal || 0));

      // Block replaying a reference that was already used on another slot of this table
      const alreadyUsedOnOtherSlot = (serverTable.contributions || []).some(
        (c: any) => c.paymentReference === verifyRef && c.slot !== targetSlot
      );
      if (alreadyUsedOnOtherSlot) {
        return NextResponse.json(
          { error: "Payment reference has already been claimed on another seat." },
          { status: 409 }
        );
      }

      // Verify reference AND paid amount directly with Paylode or Flutterwave
      let verified = false;
      if (verifyRef.startsWith("pld_") && process.env.PAYLODE_SECRET_KEY) {
        const res = await fetch(
          `https://api.paylodeservices.com/api/v1/transactions/status/${encodeURIComponent(verifyRef)}`,
          {
            headers: { Authorization: `Bearer ${process.env.PAYLODE_SECRET_KEY}` },
            signal: AbortSignal.timeout(12000),
          }
        ).catch(() => null);
        const d = await res?.json().catch(() => null);
        const st = String(d?.data?.status || "").toUpperCase();
        const paidNaira = Number(d?.data?.amount || 0) / 100;
        verified = Boolean(
          res?.ok &&
            (st === "SUCCESS" || st === "SUCCESSFUL") &&
            (requiredAmount <= 0 || paidNaira >= requiredAmount)
        );
      } else if (process.env.FLW_SECRET_KEY) {
        const res = await fetch(
          `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(verifyRef)}`,
          {
            headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` },
            signal: AbortSignal.timeout(12000),
          }
        ).catch(() => null);
        const d = await res?.json().catch(() => null);
        const paidNaira = Number(d?.data?.amount || 0);
        verified = Boolean(
          res?.ok &&
            d?.status === "success" &&
            d?.data?.status === "successful" &&
            (requiredAmount <= 0 || paidNaira >= requiredAmount)
        );
      }

      if (!verified) {
        return NextResponse.json(
          { error: "Gateway verification failed for payment reference." },
          { status: 403 }
        );
      }

      // Merge ONLY the verified target slot onto the authoritative server-side table (blocks full-table tampering)
      const clientSlot = Array.isArray(updatedFund.contributions)
        ? updatedFund.contributions.find((c: any) => Number(c.slot) === targetSlot)
        : null;

      const mergedContributions = (serverTable.contributions || []).map((c: any) => {
        if (Number(c.slot) !== targetSlot) return c;
        return {
          ...c,
          name: typeof clientSlot?.name === "string" && clientSlot.name.trim() ? clientSlot.name.trim().slice(0, 100) : c.name,
          email: typeof clientSlot?.email === "string" && clientSlot.email.trim() ? clientSlot.email.trim().slice(0, 150) : c.email,
          phone: typeof clientSlot?.phone === "string" ? clientSlot.phone.trim().slice(0, 30) : c.phone,
          paid: true,
          paidAt: new Date().toISOString().replace("T", " ").substring(0, 19),
          paymentReference: verifyRef,
        };
      });

      const mergedTable: TableFundRecord = {
        ...serverTable,
        contributions: mergedContributions,
      };

      const { error } = await supabase
        .from("feedback")
        .update({
          message: JSON.stringify(mergedTable),
        })
        .eq("id", existing[0].id);

      if (error) {
        console.error("[Owambe Table PUT Update Error]:", error);
        return NextResponse.json({ error: "Failed to update table." }, { status: 500 });
      }

      return NextResponse.json({ success: true });
    }

    if (existing && existing.length > 0) {
      const { error } = await supabase
        .from("feedback")
        .update({
          message: JSON.stringify(updatedFund),
          name: updatedFund.squadName,
          country_code: updatedFund.leaderPhone || "",
        })
        .eq("id", existing[0].id);

      if (error) {
        console.error("[Owambe Table PUT Update Error]:", error);
        return NextResponse.json({ error: "Failed to update table." }, { status: 500 });
      }
    } else if (isStaff) {
      await supabase.from("feedback").insert({
        category: "owambe_table",
        name: updatedFund.squadName,
        email: updatedFund.leaderEmail || "admin@ajose.ng",
        location: updatedFund.id,
        country_code: updatedFund.leaderPhone || "",
        source_url: updatedFund.id,
        message: JSON.stringify(updatedFund),
      });
    } else {
      return NextResponse.json({ error: "Table not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[Owambe Table PUT Exception]:", err);
    return NextResponse.json({ error: err.message || "Failed to update table." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const adminSession = await getSuperAdminSession();
    if (!adminSession.isAuthenticated) {
      return NextResponse.json({ error: "Unauthorized. Admin session required." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Missing table id." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { error } = await supabase
      .from("feedback")
      .delete()
      .eq("category", "owambe_table")
      .eq("location", id);

    if (error) {
      console.error("[Owambe Table DELETE Error]:", error);
      return NextResponse.json({ error: "Failed to delete table from database." }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to delete table.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
