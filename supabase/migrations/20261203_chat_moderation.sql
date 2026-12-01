-- =============================================================================
-- Àjọṣe Migration: Circle Chat Moderation, Blocked Words & Member Muting
-- Date: 2026-12-03
-- Safe to run multiple times (idempotent)
-- =============================================================================

-- 1. Dynamic Blocked Words & Phrases List (editable live in /admin/moderation)
CREATE TABLE IF NOT EXISTS public.chat_blocked_words (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phrase TEXT NOT NULL CHECK (char_length(trim(phrase)) >= 2 AND char_length(phrase) <= 100),
  phrase_normalized TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'profanity'
    CHECK (category IN ('profanity', 'scam', 'harassment', 'pii', 'custom')),
  action TEXT NOT NULL DEFAULT 'block'
    CHECK (action IN ('block', 'mask', 'flag')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_blocked_words_active
  ON public.chat_blocked_words (is_active, category);

-- 2. Global Automated Safety Rule Toggles (single-row config)
CREATE TABLE IF NOT EXISTS public.chat_moderation_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  block_phone_numbers BOOLEAN NOT NULL DEFAULT true,
  block_external_links BOOLEAN NOT NULL DEFAULT true,
  block_bank_or_bvn_numbers BOOLEAN NOT NULL DEFAULT true,
  auto_mute_after_violations INTEGER NOT NULL DEFAULT 5, -- 0 = disabled
  auto_mute_hours INTEGER NOT NULL DEFAULT 24,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure default singleton settings row exists
INSERT INTO public.chat_moderation_settings (
  id,
  block_phone_numbers,
  block_external_links,
  block_bank_or_bvn_numbers,
  auto_mute_after_violations,
  auto_mute_hours
)
VALUES (1, true, true, true, 5, 24)
ON CONFLICT (id) DO NOTHING;

-- 3. Immutable Moderation Audit Trail
CREATE TABLE IF NOT EXISTS public.chat_moderation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
  message_id UUID REFERENCES public.group_messages(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  target_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL, -- 'auto_blocked' | 'auto_masked' | 'auto_flagged' | 'admin_deleted' | 'muted' | 'unmuted' | 'circle_muted' | 'circle_unmuted' | 'report_dismissed'
  matched_rule TEXT,
  sample_text TEXT,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_moderation_logs_created
  ON public.chat_moderation_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_moderation_logs_target
  ON public.chat_moderation_logs (target_user_id, action, created_at DESC);

-- 4. Platform-Wide & Per-Circle Chat Mute Columns
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS chat_muted_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS chat_mute_reason TEXT;

ALTER TABLE public.memberships
  ADD COLUMN IF NOT EXISTS chat_muted_until TIMESTAMPTZ;

-- 5. Strict Row-Level Security (Service-Role Only for Moderation Config & Logs)
ALTER TABLE public.chat_blocked_words ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_moderation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_moderation_logs ENABLE ROW LEVEL SECURITY;

-- No client-side SELECT/INSERT/UPDATE/DELETE policies are added on these tables:
-- Regular authenticated users cannot scrape the blocked-word list or read audit logs.
-- All Admin portal operations run through server-side Next.js API routes verified via getSuperAdminSession().

-- 6. Starter Blocked Words & Fintech Anti-Scam Rules (Admin can edit/toggle/delete anytime)
INSERT INTO public.chat_blocked_words (phrase, phrase_normalized, category, action, is_active)
VALUES
  ('double your money', 'double your money', 'scam', 'block', true),
  ('pay outside ajose', 'pay outside ajose', 'scam', 'block', true),
  ('send to my opay', 'send to my opay', 'scam', 'block', true),
  ('send to my palmpay', 'send to my palmpay', 'scam', 'block', true),
  ('whatsapp me', 'whatsapp me', 'scam', 'block', true),
  ('dm me on whatsapp', 'dm me on whatsapp', 'scam', 'block', true),
  ('crypto investment', 'crypto investment', 'scam', 'block', true),
  ('ponzi', 'ponzi', 'scam', 'flag', true),
  ('airdrop', 'airdrop', 'scam', 'block', true),
  ('guaranteed returns', 'guaranteed returns', 'scam', 'block', true),
  ('send your bvn', 'send your bvn', 'pii', 'block', true),
  ('send your otp', 'send your otp', 'pii', 'block', true),
  ('send your pin', 'send your pin', 'pii', 'block', true),
  ('fuck', 'fuck', 'profanity', 'mask', true),
  ('shit', 'shit', 'profanity', 'mask', true),
  ('bitch', 'bitch', 'profanity', 'mask', true),
  ('bastard', 'bastard', 'profanity', 'mask', true),
  ('idiot', 'idiot', 'harassment', 'mask', true),
  ('stupid', 'stupid', 'harassment', 'mask', true),
  ('olodo', 'olodo', 'harassment', 'mask', true),
  ('mugu', 'mugu', 'harassment', 'mask', true),
  ('thief', 'thief', 'harassment', 'flag', true),
  ('scammer', 'scammer', 'harassment', 'flag', true)
ON CONFLICT (phrase_normalized) DO NOTHING;
