-- ============================================================================
-- Àjọṣe Online Game: "No Wahala: Run the Circle" Weekly Leaderboard
-- Strictly free entertainment simulation (NO wagering, NO real-money prizes)
-- Only public @alias + game scores are returned via /api/game/leaderboard
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ajo_game_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alias TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('manual', 'auto')),
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 5000),
  month_reached INTEGER NOT NULL CHECK (month_reached >= 1 AND month_reached <= 12),
  trust_score INTEGER NOT NULL CHECK (trust_score >= 300 AND trust_score <= 1000),
  pot_balance BIGINT NOT NULL CHECK (pot_balance >= 0 AND pot_balance <= 2000000),
  peace_score INTEGER NOT NULL CHECK (peace_score >= 0 AND peace_score <= 100),
  archetype_id TEXT NOT NULL,
  archetype_title TEXT NOT NULL,
  survived BOOLEAN NOT NULL DEFAULT false,
  week_key TEXT NOT NULL,
  user_id UUID NULL,
  client_hash TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ajo_game_scores_week_mode_rank
  ON public.ajo_game_scores (week_key, mode, score DESC, trust_score DESC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_ajo_game_scores_client_rate
  ON public.ajo_game_scores (client_hash, created_at DESC);

ALTER TABLE public.ajo_game_scores ENABLE ROW LEVEL SECURITY;

-- All reads/writes go through /api/game/leaderboard (service role) so user_id
-- and client_hash are never exposed to anonymous clients.
DROP POLICY IF EXISTS "No direct anon access to ajo_game_scores" ON public.ajo_game_scores;
CREATE POLICY "No direct anon access to ajo_game_scores"
  ON public.ajo_game_scores
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);
