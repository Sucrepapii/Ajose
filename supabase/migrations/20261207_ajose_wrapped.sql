-- =============================================================================
-- Your Àjọṣe Wrapped — Annual Snapshot Cache & December 1st Launch Campaigns
-- Idempotent migration (safe to run multiple times in Supabase SQL Editor)
-- First live season: December 2027 (repeats automatically every December 2027+)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.wrapped_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year >= 2026 AND year <= 2100),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  share_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, year)
);

CREATE INDEX IF NOT EXISTS idx_wrapped_snapshots_year_user
  ON public.wrapped_snapshots (year, user_id);

CREATE INDEX IF NOT EXISTS idx_wrapped_snapshots_year_viewed
  ON public.wrapped_snapshots (year, viewed_at DESC);

ALTER TABLE public.wrapped_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own wrapped snapshots" ON public.wrapped_snapshots;
CREATE POLICY "Users can view own wrapped snapshots"
  ON public.wrapped_snapshots
  FOR SELECT
  USING (auth.uid() = user_id);

-- Yearly December 1st Launch Campaign Idempotency Table
CREATE TABLE IF NOT EXISTS public.wrapped_campaigns (
  year INTEGER PRIMARY KEY CHECK (year >= 2026 AND year <= 2100),
  dispatched_by TEXT NOT NULL,
  emails_sent INTEGER NOT NULL DEFAULT 0,
  notifications_sent INTEGER NOT NULL DEFAULT 0,
  dispatched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.wrapped_campaigns ENABLE ROW LEVEL SECURITY;
-- Service role only for wrapped_campaigns (no public RLS select/insert policies).
