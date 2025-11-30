-- ============================================
-- Add Payment Type to Expenses
-- ============================================
-- This script adds payment_type field to expenses table
-- Non-destructive - only adds new column
-- ============================================

-- Step 1: Create expenses table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL,
  iva_amount NUMERIC(12, 2),
  includes_iva BOOLEAN DEFAULT true,
  is_deductible BOOLEAN DEFAULT true,
  description TEXT,
  category TEXT,
  receipt_url TEXT,
  expense_type TEXT CHECK (expense_type IN ('business', 'personal')) DEFAULT 'business',
  payment_type TEXT CHECK (payment_type IN ('debit', 'credit')) DEFAULT 'debit',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 2: Enable RLS if not already enabled
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- Step 3: Create RLS policies if they don't exist
DROP POLICY IF EXISTS "expenses_select_own" ON public.expenses;
CREATE POLICY "expenses_select_own" ON public.expenses FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "expenses_insert_own" ON public.expenses;
CREATE POLICY "expenses_insert_own" ON public.expenses FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "expenses_update_own" ON public.expenses;
CREATE POLICY "expenses_update_own" ON public.expenses FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "expenses_delete_own" ON public.expenses;
CREATE POLICY "expenses_delete_own" ON public.expenses FOR DELETE USING (auth.uid() = user_id);

-- Step 4: Add payment_type column if table exists but column doesn't
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'expenses') THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'expenses' AND column_name = 'payment_type') THEN
      ALTER TABLE public.expenses 
      ADD COLUMN payment_type TEXT CHECK (payment_type IN ('debit', 'credit')) DEFAULT 'debit';
      
      COMMENT ON COLUMN public.expenses.payment_type IS 'Payment method: debit or credit card';
    END IF;
  END IF;
END $$;

