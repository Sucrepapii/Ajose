import { createAdminClient } from "@/utils/supabase/admin";
import type { AdminSession } from "@/utils/adminAuth";

export interface AdminAuditEntryInput {
  session: AdminSession;
  action: string;
  targetType: "user" | "group" | "transaction" | "sweep" | "moderation" | "system";
  targetId?: string | null;
  targetLabel?: string | null;
  reason?: string | null;
  metadata?: Record<string, any>;
}

/**
 * Writes an immutable audit trail entry to `public.admin_audit_logs`.
 * Gracefully no-ops if the migration has not been applied yet so ops actions never break.
 */
export async function logAdminAction(input: AdminAuditEntryInput): Promise<void> {
  try {
    const supabase = createAdminClient();
    const { error } = await supabase.from("admin_audit_logs").insert({
      actor_user_id: input.session.user?.id || null,
      actor_email: input.session.user?.email || "unknown@ajose.ng",
      actor_role: input.session.role || (input.session.isSuperAdmin ? "Super Admin" : "Staff"),
      action: input.action,
      target_type: input.targetType,
      target_id: input.targetId || null,
      target_label: input.targetLabel || null,
      reason: input.reason || null,
      metadata: input.metadata || {},
    });

    if (error) {
      const msg = (error.message || "").toLowerCase();
      const isMissingTable =
        error.code === "42P01" ||
        error.code === "PGRST205" ||
        error.code === "PGRST204" ||
        msg.includes("does not exist") ||
        msg.includes("schema cache") ||
        msg.includes("could not find the table");

      if (!isMissingTable) {
        console.warn("[AdminAudit] Insert warning:", error.message);
      }
    }
  } catch (err) {
    console.warn("[AdminAudit] Skipping audit write:", err);
  }
}
