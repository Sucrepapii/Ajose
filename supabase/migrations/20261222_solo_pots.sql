-- ============================================================================
-- Àjọṣe Solo Pots (Invite-Only Hard-Locked Savings Vaults)
-- Inflows: Dedicated Mono Payments App -> Moniepoint MFB NUBAN
--          + Flutterwave Subaccount (RS_...) -> Moniepoint MFB NUBAN
-- Payouts: Manual transfer from Moniepoint app + 2-Way Hold-to-Confirm
-- Fee:     Flat ₦200 per contribution (0% fee on maturity withdrawal)
-- Locks:   Strictly 3, 6, 9, or 12 months (Hard-Locked — no early break)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.solo_pots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'goal',
  target_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,

  -- Funding configuration
  funding_mode TEXT NOT NULL DEFAULT 'mono_auto' CHECK (funding_mode IN ('mono_auto', 'manual_only')),
  auto_debit_enabled BOOLEAN NOT NULL DEFAULT true,
  auto_debit_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  debit_day INTEGER NOT NULL DEFAULT 25 CHECK (debit_day >= 1 AND debit_day <= 28),
  next_debit_at TIMESTAMPTZ,

  -- Strict hard lock (3, 6, 9, or 12 months)
  lock_months INTEGER NOT NULL CHECK (lock_months IN (3, 6, 9, 12)),
  unlock_at TIMESTAMPTZ NOT NULL,
  lock_mode TEXT NOT NULL DEFAULT 'strict' CHECK (lock_mode = 'strict'),

  -- Lifecycle status
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'matured', 'payout_requested', 'payout_sent', 'withdrawn')
  ),

  -- Manual Moniepoint payout & 2-way handshake tracking
  payout_requested_at TIMESTAMPTZ,
  payout_reference TEXT,
  payout_sent_at TIMESTAMPTZ,
  payout_sent_by TEXT,
  payout_confirmed_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.solo_pot_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pot_id UUID NOT NULL REFERENCES public.solo_pots(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('auto_debit', 'manual_topup', 'maturity_payout')),
  rail TEXT NOT NULL CHECK (rail IN ('mono_solo', 'flutterwave', 'moniepoint_manual')),
  amount NUMERIC(14, 2) NOT NULL,
  fee_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  net_amount NUMERIC(14, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'successful', 'failed')),
  reference TEXT NOT NULL UNIQUE,
  provider_tx_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast member queries, cron sweeps, and admin reconciliation
CREATE INDEX IF NOT EXISTS idx_solo_pots_user_id ON public.solo_pots(user_id);
CREATE INDEX IF NOT EXISTS idx_solo_pots_status_unlock ON public.solo_pots(status, unlock_at);
CREATE INDEX IF NOT EXISTS idx_solo_pots_next_debit ON public.solo_pots(auto_debit_enabled, status, next_debit_at);
CREATE INDEX IF NOT EXISTS idx_solo_pot_tx_pot_id ON public.solo_pot_transactions(pot_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_solo_pot_tx_user_id ON public.solo_pot_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_solo_pot_tx_status ON public.solo_pot_transactions(status);

-- Strict Row-Level Security: members can ONLY read their own pots & ledger rows.
-- All inserts/updates happen strictly server-side via the service-role client.
ALTER TABLE public.solo_pots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.solo_pot_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "solo_pots_select_own" ON public.solo_pots;
CREATE POLICY "solo_pots_select_own"
  ON public.solo_pots
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "solo_pot_transactions_select_own" ON public.solo_pot_transactions;
CREATE POLICY "solo_pot_transactions_select_own"
  ON public.solo_pot_transactions
  FOR SELECT
  USING (auth.uid() = user_id);
