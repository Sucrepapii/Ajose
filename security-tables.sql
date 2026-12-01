-- Ajose Intrusion Monitor — Run once in Supabase SQL Editor (project 167)
-- Creates two tables: security_events (audit log) and ip_blocklist (active response)

-- ─── security_events ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS security_events (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  event_type  text        NOT NULL,
  severity    text        NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  client_ip   text        NOT NULL,
  user_id     uuid,                        -- nullable; no FK so deletions don't cascade
  path        text,
  details     jsonb,
  created_at  timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sec_events_type_ip
  ON security_events (event_type, client_ip, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sec_events_created
  ON security_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sec_events_severity
  ON security_events (severity, created_at DESC);

-- Enable RLS; service role bypasses it, so no user-facing policies are needed.
ALTER TABLE security_events ENABLE ROW LEVEL SECURITY;


-- ─── ip_blocklist ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ip_blocklist (
  id            uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  ip            text        UNIQUE NOT NULL,
  reason        text        NOT NULL,
  blocked_until timestamptz,              -- null = permanent block
  blocked_by    text        DEFAULT 'system',
  created_at    timestamptz DEFAULT now()
);

-- Enable RLS; service role bypasses it.
ALTER TABLE ip_blocklist ENABLE ROW LEVEL SECURITY;
