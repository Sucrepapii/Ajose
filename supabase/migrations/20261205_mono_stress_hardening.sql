-- =============================================================================
-- Àjọṣe Migration: Mono & Auto-Sweep Stress Hardening (Idempotent)
-- Date: 2026-12-05
-- Guarantees database-level double-debit & double-payout immunity across
-- concurrent Vercel serverless invocations and Mono webhook bursts.
-- =============================================================================

-- 1. Optional gateway reference column on transactions for O(1) webhook matching
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS reference TEXT;

CREATE INDEX IF NOT EXISTS idx_transactions_reference
  ON public.transactions (reference)
  WHERE reference IS NOT NULL;

-- 2. Partial unique index preventing duplicate active/completed contributions
--    for the same (membership_id, cycle_turn). Failed rows remain retryable.
CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_active_contribution_per_turn
  ON public.transactions (membership_id, cycle_turn)
  WHERE type = 'contribution'
    AND status IN ('pending', 'pending_confirmation', 'successful', 'completed');

-- 3. Partial unique index preventing duplicate active/completed payouts
--    for the same (membership_id, cycle_turn).
CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_active_payout_per_turn
  ON public.transactions (membership_id, cycle_turn)
  WHERE type = 'payout'
    AND status IN ('pending', 'successful', 'completed');
