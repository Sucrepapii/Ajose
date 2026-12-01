-- =============================================================================
-- Àjọṣe Migration: Mandatory Public Alias Enforcement & In-App Circle Chat
-- Date: 2026-12-02
-- Safe to run multiple times (idempotent)
-- =============================================================================

-- 1. Add alias governance columns to public.users
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS alias_normalized TEXT,
  ADD COLUMN IF NOT EXISTS alias_set_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS alias_auto_generated BOOLEAN NOT NULL DEFAULT false;

-- Unique case-insensitive index on alias_normalized (ignoring NULL/empty)
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_alias_normalized_unique
  ON public.users (alias_normalized)
  WHERE alias_normalized IS NOT NULL AND alias_normalized <> '';

-- Backfill existing users:
-- If a user already has a custom nickname that does NOT match their first_name or last_name,
-- normalize it safely (resolving duplicates with short UUID suffix).
-- Otherwise, assign a temporary neutral alias (Saver_XXXX) and leave alias_set_at = NULL
-- so they are prompted once to pick their preferred public @alias.
DO $$
DECLARE
  rec RECORD;
  candidate TEXT;
  clean_nick TEXT;
  first_l TEXT;
  last_l TEXT;
BEGIN
  FOR rec IN
    SELECT id, first_name, last_name, nickname
    FROM public.users
    WHERE alias_normalized IS NULL OR alias_normalized = ''
  LOOP
    first_l := lower(trim(coalesce(rec.first_name, '')));
    last_l := lower(trim(coalesce(rec.last_name, '')));
    clean_nick := regexp_replace(trim(coalesce(rec.nickname, '')), '[^a-zA-Z0-9_]', '', 'g');

    IF length(clean_nick) >= 3
       AND length(clean_nick) <= 20
       AND (first_l = '' OR length(first_l) < 3 OR position(first_l in lower(clean_nick)) = 0)
       AND (last_l = '' OR length(last_l) < 3 OR position(last_l in lower(clean_nick)) = 0)
    THEN
      candidate := clean_nick;
      -- Ensure uniqueness if collision exists
      IF EXISTS (
        SELECT 1 FROM public.users
        WHERE alias_normalized = lower(candidate) AND id <> rec.id
      ) THEN
        candidate := left(candidate, 15) || '_' || left(replace(rec.id::text, '-', ''), 4);
      END IF;

      UPDATE public.users
      SET nickname = candidate,
          alias_normalized = lower(candidate),
          alias_auto_generated = false
      WHERE id = rec.id;
    ELSE
      candidate := 'Saver_' || upper(left(replace(rec.id::text, '-', ''), 6));
      UPDATE public.users
      SET nickname = candidate,
          alias_normalized = lower(candidate),
          alias_auto_generated = true,
          alias_set_at = NULL
      WHERE id = rec.id;
    END IF;
  END LOOP;
END $$;


-- 2. In-App Circle Chat Tables (Circle Group Chat Only — No 1-on-1 DMs)

CREATE TABLE IF NOT EXISTS public.group_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  sender_alias TEXT NOT NULL,
  sender_role TEXT NOT NULL DEFAULT 'member' CHECK (sender_role IN ('member', 'admin', 'system')),
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'announcement', 'system')),
  body TEXT NOT NULL CHECK (char_length(trim(body)) > 0 AND char_length(body) <= 1000),
  reply_to_id UUID REFERENCES public.group_messages(id) ON DELETE SET NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_group_messages_group_created
  ON public.group_messages (group_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_group_messages_pinned
  ON public.group_messages (group_id)
  WHERE is_pinned = true AND deleted_at IS NULL;

-- Per-user read cursor per circle for unread badges
CREATE TABLE IF NOT EXISTS public.group_message_reads (
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_message_reads_user
  ON public.group_message_reads (user_id, group_id);

-- Abuse / doxxing moderation reports (reviewed by Àjọṣe Super Admins)
CREATE TABLE IF NOT EXISTS public.group_message_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.group_messages(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) > 0 AND char_length(reason) <= 500),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (message_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_group_message_reports_status
  ON public.group_message_reports (status, created_at DESC);


-- 3. Row-Level Security (RLS) for Chat Tables

ALTER TABLE public.group_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_message_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_message_reports ENABLE ROW LEVEL SECURITY;

-- group_messages: ONLY active circle members or the circle admin can read messages (and receive Realtime updates)
DROP POLICY IF EXISTS "Circle members can read group messages" ON public.group_messages;
CREATE POLICY "Circle members can read group messages"
  ON public.group_messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.group_id = group_messages.group_id
        AND m.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_messages.group_id
        AND g.admin_id = auth.uid()
    )
  );

-- Direct client INSERT/UPDATE/DELETE on group_messages are intentionally blocked
-- so all writes pass through validated Next.js API routes (alias check, rate limiting, mentions).

-- group_message_reads: Users can read/write only their own read cursors
DROP POLICY IF EXISTS "Users can read own chat read cursors" ON public.group_message_reads;
CREATE POLICY "Users can read own chat read cursors"
  ON public.group_message_reads
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can upsert own chat read cursors" ON public.group_message_reads;
CREATE POLICY "Users can upsert own chat read cursors"
  ON public.group_message_reads
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own chat read cursors" ON public.group_message_reads;
CREATE POLICY "Users can update own chat read cursors"
  ON public.group_message_reads
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id);

-- group_message_reports: Users can read only their own submitted reports
DROP POLICY IF EXISTS "Users can read own message reports" ON public.group_message_reports;
CREATE POLICY "Users can read own message reports"
  ON public.group_message_reports
  FOR SELECT
  TO authenticated
  USING (auth.uid() = reporter_id);


-- 4. Enable Supabase Realtime Publication on group_messages
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'group_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.group_messages;
  END IF;
END $$;
