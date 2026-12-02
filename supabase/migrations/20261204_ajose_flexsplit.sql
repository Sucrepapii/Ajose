-- =============================================================================
-- Àjọṣe Migration: Àjọṣe FlexSplit (Multi-Vendor Installments & Group Split-Pay)
-- Date: 2026-12-04
-- Safe to run multiple times (idempotent)
-- =============================================================================

-- 1. Registered & Partner Vendors (Gadgets, Household, Groceries/Ebeano, Events, Services)
CREATE TABLE IF NOT EXISTS public.flexsplit_vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  business_name TEXT NOT NULL CHECK (char_length(trim(business_name)) >= 2),
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('gadgets', 'household', 'groceries', 'events', 'services')),
  tier TEXT NOT NULL DEFAULT 'independent' CHECK (tier IN ('independent', 'enterprise')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'suspended')),
  tagline TEXT,
  description TEXT,
  logo_url TEXT,
  address TEXT,
  branches JSONB NOT NULL DEFAULT '[]'::jsonb,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  cac_number TEXT,
  bank_name TEXT,
  account_number TEXT,
  account_name TEXT,
  fee_pct NUMERIC(4,2) NOT NULL DEFAULT 1.50 CHECK (fee_pct >= 0.50 AND fee_pct <= 2.00),
  fee_payer TEXT NOT NULL DEFAULT 'customer' CHECK (fee_payer IN ('customer', 'vendor', 'split')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_flexsplit_vendors_status_cat
  ON public.flexsplit_vendors (status, category);

-- 2. Vendor Catalog Products, Shopping Vouchers, Events & Services
CREATE TABLE IF NOT EXISTS public.flexsplit_catalog_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.flexsplit_vendors(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  category TEXT NOT NULL CHECK (category IN ('gadgets', 'household', 'groceries', 'events', 'services')),
  item_type TEXT NOT NULL DEFAULT 'product' CHECK (item_type IN ('product', 'voucher', 'event', 'service')),
  image_url TEXT,
  price_naira NUMERIC(14,2) NOT NULL CHECK (price_naira >= 1000),
  min_deposit_pct NUMERIC(5,2) NOT NULL DEFAULT 10.00 CHECK (min_deposit_pct >= 5 AND min_deposit_pct <= 100),
  max_installments INTEGER NOT NULL DEFAULT 12 CHECK (max_installments >= 1 AND max_installments <= 52),
  price_lock_days INTEGER NOT NULL DEFAULT 60 CHECK (price_lock_days >= 1 AND price_lock_days <= 365),
  hard_deadline_at TIMESTAMPTZ,
  allow_solo BOOLEAN NOT NULL DEFAULT true,
  allow_group_split BOOLEAN NOT NULL DEFAULT true,
  max_group_size INTEGER NOT NULL DEFAULT 10 CHECK (max_group_size >= 2 AND max_group_size <= 100),
  stock_quantity INTEGER,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_flexsplit_catalog_active_cat
  ON public.flexsplit_catalog_items (is_active, category, is_featured DESC);

-- 3. FlexSplit Installment & Group Split-Pay Plans
CREATE TABLE IF NOT EXISTS public.flexsplit_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_code TEXT NOT NULL UNIQUE,
  vendor_id UUID REFERENCES public.flexsplit_vendors(id) ON DELETE SET NULL,
  catalog_item_id UUID REFERENCES public.flexsplit_catalog_items(id) ON DELETE SET NULL,
  initiated_by TEXT NOT NULL DEFAULT 'customer' CHECK (initiated_by IN ('customer', 'vendor')),
  payout_destination TEXT NOT NULL DEFAULT 'user_account' CHECK (payout_destination IN ('vendor', 'user_account')),
  creator_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  buyer_name TEXT NOT NULL,
  buyer_email TEXT NOT NULL,
  buyer_phone TEXT,
  mode TEXT NOT NULL CHECK (mode IN ('solo', 'group_split')),
  title TEXT NOT NULL,
  product_url TEXT,
  category TEXT NOT NULL CHECK (category IN ('gadgets', 'household', 'groceries', 'events', 'services', 'custom')),
  item_type TEXT NOT NULL DEFAULT 'product' CHECK (item_type IN ('product', 'voucher', 'event', 'service', 'custom')),
  target_amount_naira NUMERIC(14,2) NOT NULL CHECK (target_amount_naira >= 1000),
  fee_pct NUMERIC(4,2) NOT NULL DEFAULT 1.00 CHECK (fee_pct >= 0.50 AND fee_pct <= 2.00),
  fee_amount_naira NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_payable_naira NUMERIC(14,2) NOT NULL CHECK (total_payable_naira >= target_amount_naira),
  amount_paid_naira NUMERIC(14,2) NOT NULL DEFAULT 0,
  installment_count INTEGER NOT NULL DEFAULT 4 CHECK (installment_count >= 1 AND installment_count <= 100),
  frequency TEXT NOT NULL DEFAULT 'weekly' CHECK (frequency IN ('daily', 'weekly', 'biweekly', 'monthly', 'flexible')),
  group_slots INTEGER NOT NULL DEFAULT 1 CHECK (group_slots >= 1 AND group_slots <= 100),
  auto_debit_enabled BOOLEAN NOT NULL DEFAULT false,
  is_hard_deadline BOOLEAN NOT NULL DEFAULT false,
  deadline_at TIMESTAMPTZ NOT NULL,
  grace_deadline_at TIMESTAMPTZ,
  grace_used BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('pending_consent', 'active', 'grace_period', 'fully_funded', 'redeemed', 'settled', 'refunded', 'cancelled')),
  voucher_code TEXT UNIQUE,
  voucher_pin_hash TEXT,
  redeemed_at TIMESTAMPTZ,
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_flexsplit_plans_creator
  ON public.flexsplit_plans (creator_user_id, created_at DESC);

ALTER TABLE public.flexsplit_plans
  ADD COLUMN IF NOT EXISTS product_url TEXT;

CREATE INDEX IF NOT EXISTS idx_flexsplit_plans_vendor
  ON public.flexsplit_plans (vendor_id, status, created_at DESC);

-- 4. Scheduled Installments (Solo) or Squad Member Slots (Group Split-Pay)
CREATE TABLE IF NOT EXISTS public.flexsplit_installments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.flexsplit_plans(id) ON DELETE CASCADE,
  slot_number INTEGER NOT NULL CHECK (slot_number >= 1),
  label TEXT NOT NULL,
  participant_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  participant_name TEXT,
  participant_alias TEXT,
  participant_email TEXT,
  participant_phone TEXT,
  amount_due_naira NUMERIC(14,2) NOT NULL CHECK (amount_due_naira > 0),
  amount_paid_naira NUMERIC(14,2) NOT NULL DEFAULT 0,
  due_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'overdue')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (plan_id, slot_number)
);

CREATE INDEX IF NOT EXISTS idx_flexsplit_installments_plan
  ON public.flexsplit_installments (plan_id, slot_number);

-- 5. Immutable Server-Verified Payment Ledger (Strict Anti-Replay via UNIQUE gateway_reference)
CREATE TABLE IF NOT EXISTS public.flexsplit_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.flexsplit_plans(id) ON DELETE CASCADE,
  installment_id UUID REFERENCES public.flexsplit_installments(id) ON DELETE SET NULL,
  payer_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  payer_name TEXT NOT NULL,
  payer_email TEXT NOT NULL,
  gateway TEXT NOT NULL CHECK (gateway IN ('paylode', 'flutterwave', 'mono')),
  gateway_reference TEXT NOT NULL UNIQUE,
  gateway_tx_id TEXT,
  expected_amount_naira NUMERIC(14,2) NOT NULL CHECK (expected_amount_naira > 0),
  verified_amount_naira NUMERIC(14,2),
  gateway_fee_naira NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'verified', 'failed', 'refunded')),
  raw_verification_meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_flexsplit_payments_plan
  ON public.flexsplit_payments (plan_id, status, created_at DESC);

-- 6. Immutable Legal Consent Proof (Neutral Channel & Buyer Due-Diligence Agreement)
CREATE TABLE IF NOT EXISTS public.flexsplit_legal_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.flexsplit_plans(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES public.flexsplit_vendors(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  payer_email TEXT NOT NULL,
  agreement_version TEXT NOT NULL,
  consent_text_sha256 TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_flexsplit_consents_plan_email
  ON public.flexsplit_legal_consents (plan_id, payer_email);

-- 7. Strict Row-Level Security (All writes & sensitive reads go through verified Next.js APIs)
ALTER TABLE public.flexsplit_vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flexsplit_catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flexsplit_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flexsplit_installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flexsplit_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flexsplit_legal_consents ENABLE ROW LEVEL SECURITY;

-- Public read access ONLY for approved vendors & active catalog items (zero bank/PII exposure handled by APIs)
DROP POLICY IF EXISTS "Anyone can view approved catalog items" ON public.flexsplit_catalog_items;
CREATE POLICY "Anyone can view approved catalog items"
  ON public.flexsplit_catalog_items
  FOR SELECT
  USING (is_active = true);

-- Creators can read their own plans directly if needed
DROP POLICY IF EXISTS "Creators can view own flexsplit plans" ON public.flexsplit_plans;
CREATE POLICY "Creators can view own flexsplit plans"
  ON public.flexsplit_plans
  FOR SELECT
  TO authenticated
  USING (auth.uid() = creator_user_id);

-- 8. Seed Starter Showcase Vendors & Catalog Items (Admin can edit, approve, or archive in /admin/flexsplit)
INSERT INTO public.flexsplit_vendors (
  business_name, slug, category, tier, status, tagline, description, address,
  contact_email, contact_phone, fee_pct, fee_payer
)
VALUES
  (
    'Lagos Tech Hub Gadgets',
    'lagos-tech-hub',
    'gadgets',
    'independent',
    'approved',
    'Authentic iPhones, MacBooks & Consoles — Pay Small-Small',
    'Computer Village & Victoria Island gadget partner supporting weekly & monthly FlexSplit installment plans with 60-day price lock.',
    '14 Otigba Street, Ikeja & Admiralty Way, Lekki',
    'sales@lagostechhub.example',
    '08000001001',
    1.50,
    'customer'
  ),
  (
    'Prince Ebeano Grocery Vouchers (Sample)',
    'ebeano-grocery-sample',
    'groceries',
    'enterprise',
    'approved',
    'Monthly Household Grocery Passes & Festive Food Hampers',
    'Save weekly toward your monthly supermarket shopping or festive family grocery hamper. Redeem in-store via QR Voucher at checkout.',
    'Lekki Phase 1, Chevron, Ikeja GRA & Victoria Island Branches',
    'partners@ajose.ng',
    '08000001002',
    0.75,
    'customer'
  ),
  (
    'HomePower Solar & Appliances',
    'homepower-solar',
    'household',
    'independent',
    'approved',
    'Inverters, Lithium Batteries, ACs & Smart TVs',
    'Upgrade your home power and appliances without draining your savings. Lock your price and spread payments over 4–12 installments.',
    'Plot 22 Allen Avenue, Ikeja, Lagos',
    'orders@homepowersolar.example',
    '08000001003',
    1.25,
    'customer'
  )
ON CONFLICT (slug) DO NOTHING;

-- Seed sample catalog items linked to the starter vendors
INSERT INTO public.flexsplit_catalog_items (
  vendor_id, slug, title, subtitle, description, category, item_type,
  price_naira, min_deposit_pct, max_installments, price_lock_days,
  allow_solo, allow_group_split, max_group_size, is_featured, is_active
)
SELECT
  v.id,
  item.slug,
  item.title,
  item.subtitle,
  item.description,
  item.category,
  item.item_type,
  item.price_naira,
  item.min_deposit_pct,
  item.max_installments,
  item.price_lock_days,
  item.allow_solo,
  item.allow_group_split,
  item.max_group_size,
  item.is_featured,
  true
FROM (
  VALUES
    (
      'lagos-tech-hub', 'iphone-16-pro-256gb',
      'iPhone 16 Pro (256GB — Factory Unlocked)',
      '60-Day Price Lock • 4 to 12 Flexible Installments',
      'Brand new sealed iPhone 16 Pro 256GB. Pay weekly or monthly solo, or let friends/family split as a birthday gift.',
      'gadgets', 'product', 1650000, 10, 12, 60, true, true, 10, true
    ),
    (
      'lagos-tech-hub', 'macbook-air-m3-16gb',
      'Apple MacBook Air M3 (13-inch, 16GB/512GB)',
      '60-Day Price Lock • Ideal for Founders & Creators',
      'Sealed MacBook Air M3 with official warranty. Contribute weekly or monthly until 100% funded, then redeem in-store.',
      'gadgets', 'product', 1850000, 10, 12, 60, true, true, 10, true
    ),
    (
      'lagos-tech-hub', 'samsung-galaxy-s25-ultra-256gb',
      'Samsung Galaxy S25 Ultra (256GB — Titanium)',
      '0% Interest • Spread Weekly or Monthly',
      'Brand new sealed Galaxy S25 Ultra with official warranty. Lock price today and pay small-small.',
      'gadgets', 'product', 1720000, 10, 12, 60, true, true, 10, true
    ),
    (
      'lagos-tech-hub', 'playstation-5-slim-1tb',
      'Sony PlayStation 5 Slim (1TB Disc Edition)',
      'Pay Small-Small Solo or Split with Friends',
      'Factory sealed PS5 Slim with DualSense controller. Redeem in-store or via Lagos delivery once funded.',
      'gadgets', 'product', 790000, 10, 12, 60, true, true, 8, false
    ),
    (
      'ebeano-grocery-sample', 'monthly-supermarket-voucher-200k',
      '₦200,000 Monthly Grocery Shopping Voucher',
      'Save ₦50k/week • Redeem at Checkout with QR Pass',
      'Build your monthly household grocery budget stress-free. Once 100% funded, unlock your tamper-proof QR shopping voucher.',
      'groceries', 'voucher', 200000, 10, 8, 45, true, true, 6, true
    ),
    (
      'ebeano-grocery-sample', 'festive-family-food-hamper-500k',
      'Mega Festive Family Bulk Grocery Bundle',
      'Solo or Split with Siblings • Rice, Oil, Provisions & Drinks',
      'Pool funds with siblings or contribute installmentally for your complete festive bulk household foodstuff haul.',
      'groceries', 'product', 500000, 10, 10, 60, true, true, 10, true
    ),
    (
      'homepower-solar', 'solar-inverter-35kva-lithium',
      '3.5kVA Hybrid Solar Inverter + Lithium Battery Bundle',
      '90-Day Price Lock • Includes Lagos Installation',
      '24/7 uninterrupted home & office power. Lock the bundle price today and pay small-small over up to 12 installments.',
      'household', 'product', 1450000, 10, 12, 90, true, true, 8, true
    ),
    (
      'homepower-solar', 'hisense-55-4k-smart-tv',
      'Hisense 55" 4K UHD Smart TV',
      '60-Day Price Lock • Weekly or Monthly Plan',
      'Upgrade your living room without breaking the bank. Solo installments or squad housewarming split.',
      'household', 'product', 560000, 10, 8, 60, true, true, 8, false
    ),
    (
      'homepower-solar', 'haier-thermocool-double-door-fridge',
      'Haier Thermocool Double-Door Refrigerator (280L)',
      '0% Interest • Home Delivery Included in Lagos',
      'Energy-saving frost-free family refrigerator. Spread payments weekly or monthly with zero interest.',
      'household', 'product', 495000, 10, 12, 60, true, true, 6, true
    ),
    (
      'homepower-solar', 'bruhm-15hp-inverter-split-ac',
      'Bruhm 1.5HP Low-Voltage Inverter Split AC',
      'Runs on Small Gen & Solar • 60-Day Price Lock',
      'Beat the heat without draining your account. Pay weekly or monthly solo or split with your flatmates.',
      'household', 'product', 440000, 10, 10, 60, true, true, 6, false
    )
) AS item(
  vendor_slug, slug, title, subtitle, description, category, item_type,
  price_naira, min_deposit_pct, max_installments, price_lock_days,
  allow_solo, allow_group_split, max_group_size, is_featured
)
JOIN public.flexsplit_vendors v ON v.slug = item.vendor_slug
ON CONFLICT (slug) DO NOTHING;
