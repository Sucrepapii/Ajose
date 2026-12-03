import { NextResponse } from "next/server";
import { sendEmail } from "@/utils/resend";
import { getContributionReceiptEmailTemplate } from "@/utils/emailTemplates";
import { requireUser } from "@/utils/authHelpers";

/**
 * POST /api/groups/contribution-receipt
 * Authenticated receipt dispatch — strictly sends ONLY to the logged-in user's own email
 * to prevent unauthenticated email relay / receipt phishing abuse.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const { userName, groupName, amount, reference, date } = await req.json().catch(() => ({}));

    const recipientEmail = (user.email || "").trim().toLowerCase();
    const numericAmount = Number(amount);

    if (!recipientEmail || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return NextResponse.json({ error: "Valid authenticated email and amount are required." }, { status: 400 });
    }

    const safeName = String(userName || user.user_metadata?.first_name || "Member").slice(0, 80);
    const safeGroup = String(groupName || "Àjọ Circle").slice(0, 100);
    const safeRef = String(reference || `REF-${Math.floor(100000 + Math.random() * 900000)}`).slice(0, 48);

    const emailResult = await sendEmail({
      to: recipientEmail,
      subject: `Contribution Payment Receipt - ₦${numericAmount.toLocaleString()}`,
      html: getContributionReceiptEmailTemplate({
        userName: safeName,
        groupName: safeGroup,
        amount: numericAmount,
        reference: safeRef,
        date: date ? String(date).slice(0, 64) : new Date().toLocaleString(),
      }),
    });

    return NextResponse.json({ success: true, emailResult });
  } catch (error: any) {
    console.error("Contribution receipt error:", error);
    const msg = error?.message || "Failed to send receipt";
    const status = msg.toLowerCase().includes("unauthorized") ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
