-- ============================================
-- Add Invoice and SII Support
-- ============================================
-- This script adds invoice tracking and SII integration
-- Non-destructive - only adds new columns and tables
-- ============================================

-- Step 1: Create income_entries table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.income_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL,
  gross_amount NUMERIC(12, 2),
  retention_amount NUMERIC(12, 2),
  retention_rate NUMERIC(5, 2) DEFAULT 14.5,
  description TEXT,
  entry_type TEXT CHECK (entry_type IN ('boleta', 'business_income')) DEFAULT 'boleta',
  status TEXT CHECK (status IN ('draft', 'issued')) DEFAULT 'draft',
  is_exported BOOLEAN DEFAULT false,
  issued_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS if not already enabled
ALTER TABLE public.income_entries ENABLE ROW LEVEL SECURITY;

-- Create basic RLS policies (safe to run multiple times)
DROP POLICY IF EXISTS "income_entries_select_own" ON public.income_entries;
CREATE POLICY "income_entries_select_own" ON public.income_entries FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "income_entries_insert_own" ON public.income_entries;
CREATE POLICY "income_entries_insert_own" ON public.income_entries FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "income_entries_update_own" ON public.income_entries;
CREATE POLICY "income_entries_update_own" ON public.income_entries FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "income_entries_delete_own" ON public.income_entries;
CREATE POLICY "income_entries_delete_own" ON public.income_entries FOR DELETE USING (auth.uid() = user_id);

-- Step 2: Add invoice and IVA fields to income_entries
ALTER TABLE public.income_entries 
ADD COLUMN IF NOT EXISTS invoice_number TEXT,
ADD COLUMN IF NOT EXISTS invoice_id UUID,
ADD COLUMN IF NOT EXISTS iva_amount NUMERIC(12, 2),
ADD COLUMN IF NOT EXISTS net_amount NUMERIC(12, 2), -- Net amount before IVA
ADD COLUMN IF NOT EXISTS document_type TEXT DEFAULT 'boleta',
ADD COLUMN IF NOT EXISTS sii_emitted BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS sii_emitted_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS sii_folio TEXT, -- SII folio number
ADD COLUMN IF NOT EXISTS client_rut TEXT, -- Client RUT for invoices
ADD COLUMN IF NOT EXISTS client_name TEXT;

-- Add constraint for document_type (safe to run multiple times)
ALTER TABLE public.income_entries 
DROP CONSTRAINT IF EXISTS income_entries_document_type_check;

ALTER TABLE public.income_entries 
ADD CONSTRAINT income_entries_document_type_check 
CHECK (document_type IN ('invoice', 'boleta', 'business_income'));

-- Step 3: Create invoices table (separate from income_entries for better tracking)
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invoice_number TEXT UNIQUE, -- User-generated invoice number
  net_amount NUMERIC(12, 2) NOT NULL, -- Amount before IVA
  iva_amount NUMERIC(12, 2) NOT NULL, -- IVA (19% of net)
  total_amount NUMERIC(12, 2) NOT NULL, -- Net + IVA
  description TEXT,
  client_rut TEXT,
  client_name TEXT,
  client_email TEXT,
  status TEXT CHECK (status IN ('draft', 'sent', 'paid', 'cancelled')) DEFAULT 'draft',
  sent_via TEXT, -- 'email', 'whatsapp', 'other'
  sent_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  -- Link to boleta if emitted to SII
  boleta_id UUID REFERENCES public.income_entries(id) ON DELETE SET NULL
);

-- Step 4: Create SII account settings table
CREATE TABLE IF NOT EXISTS public.sii_accounts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rut TEXT NOT NULL, -- Business RUT
  business_name TEXT,
  business_address TEXT,
  business_activity TEXT, -- Giro comercial
  sii_username TEXT, -- SII portal username (encrypted)
  sii_password_encrypted TEXT, -- Encrypted password (self-custodial)
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  -- One active SII account per user
  CONSTRAINT sii_accounts_one_active_per_user UNIQUE (user_id, is_active) DEFERRABLE INITIALLY DEFERRED
);

-- Step 5: Create indexes
CREATE INDEX IF NOT EXISTS idx_invoices_user_id ON public.invoices(user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON public.invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_boleta_id ON public.invoices(boleta_id);
CREATE INDEX IF NOT EXISTS idx_income_entries_invoice_id ON public.income_entries(invoice_id);
CREATE INDEX IF NOT EXISTS idx_income_entries_document_type ON public.income_entries(document_type);
CREATE INDEX IF NOT EXISTS idx_sii_accounts_user_id ON public.sii_accounts(user_id);

-- Step 6: Enable RLS
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sii_accounts ENABLE ROW LEVEL SECURITY;

-- Step 7: Create RLS policies for invoices
DROP POLICY IF EXISTS "invoices_select_own" ON public.invoices;
CREATE POLICY "invoices_select_own" ON public.invoices FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "invoices_insert_own" ON public.invoices;
CREATE POLICY "invoices_insert_own" ON public.invoices FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "invoices_update_own" ON public.invoices;
CREATE POLICY "invoices_update_own" ON public.invoices FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "invoices_delete_own" ON public.invoices;
CREATE POLICY "invoices_delete_own" ON public.invoices FOR DELETE USING (auth.uid() = user_id);

-- Step 8: Create RLS policies for SII accounts
DROP POLICY IF EXISTS "sii_accounts_select_own" ON public.sii_accounts;
CREATE POLICY "sii_accounts_select_own" ON public.sii_accounts FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "sii_accounts_insert_own" ON public.sii_accounts;
CREATE POLICY "sii_accounts_insert_own" ON public.sii_accounts FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "sii_accounts_update_own" ON public.sii_accounts;
CREATE POLICY "sii_accounts_update_own" ON public.sii_accounts FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "sii_accounts_delete_own" ON public.sii_accounts;
CREATE POLICY "sii_accounts_delete_own" ON public.sii_accounts FOR DELETE USING (auth.uid() = user_id);

-- Step 9: Function to generate invoice number
CREATE OR REPLACE FUNCTION public.generate_invoice_number(user_id_param UUID)
RETURNS TEXT AS $$
DECLARE
  year_num TEXT;
  sequence_num INTEGER;
  invoice_num TEXT;
BEGIN
  year_num := TO_CHAR(NOW(), 'YYYY');
  
  -- Get next sequence number for this user and year
  SELECT COALESCE(MAX(CAST(SUBSTRING(invoice_number FROM '[0-9]+$') AS INTEGER)), 0) + 1
  INTO sequence_num
  FROM public.invoices
  WHERE user_id = user_id_param
    AND invoice_number LIKE 'INV-' || year_num || '-%';
  
  invoice_num := 'INV-' || year_num || '-' || LPAD(sequence_num::TEXT, 4, '0');
  
  RETURN invoice_num;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'Invoice and SII support added successfully!';
  RAISE NOTICE 'Created tables: invoices, sii_accounts';
  RAISE NOTICE 'Added columns to income_entries: invoice_id, iva_amount, net_amount, document_type, sii_emitted, etc.';
END $$;

