-- ============================================
-- SozuTax Complete Database Setup
-- ============================================
-- This script combines all setup steps for convenience
-- Run this if you're setting up a fresh database
-- ============================================

-- Step 1: Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Step 2: Create profiles table with email
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  display_name TEXT,
  rut TEXT,
  account_type TEXT CHECK (account_type IN ('personal', 'business')) DEFAULT 'personal',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 3: Create income_entries table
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

-- Step 4: Create expenses table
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
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 5: Create chat_messages table
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT CHECK (role IN ('user', 'assistant')) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 6: Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.income_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Step 7: Create RLS Policies for profiles
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Step 8: Create RLS Policies for income_entries
DROP POLICY IF EXISTS "income_entries_select_own" ON public.income_entries;
CREATE POLICY "income_entries_select_own" ON public.income_entries FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "income_entries_insert_own" ON public.income_entries FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "income_entries_update_own" ON public.income_entries FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "income_entries_delete_own" ON public.income_entries FOR DELETE USING (auth.uid() = user_id);

-- Step 9: Create RLS Policies for expenses
DROP POLICY IF EXISTS "expenses_select_own" ON public.expenses;
CREATE POLICY "expenses_select_own" ON public.expenses FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "expenses_insert_own" ON public.expenses FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "expenses_update_own" ON public.expenses FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "expenses_delete_own" ON public.expenses FOR DELETE USING (auth.uid() = user_id);

-- Step 10: Create RLS Policies for chat_messages
DROP POLICY IF EXISTS "chat_messages_select_own" ON public.chat_messages;
CREATE POLICY "chat_messages_select_own" ON public.chat_messages FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "chat_messages_insert_own" ON public.chat_messages FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Step 11: Create profile trigger function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, account_type)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', NULL),
    COALESCE(NEW.raw_user_meta_data ->> 'account_type', 'personal')
  )
  ON CONFLICT (id) DO UPDATE
  SET email = COALESCE(EXCLUDED.email, profiles.email);
  RETURN NEW;
END;
$$;

-- Step 12: Create profile trigger
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Step 13: Create WebAuthn schema
CREATE SCHEMA IF NOT EXISTS webauthn;

-- Step 14: Create WebAuthn credentials table
CREATE TABLE IF NOT EXISTS webauthn.credentials (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,
  counter BIGINT NOT NULL DEFAULT 0,
  device_type TEXT,
  backed_up BOOLEAN DEFAULT false,
  transports TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);

-- Step 15: Create WebAuthn challenges table
CREATE TABLE IF NOT EXISTS webauthn.challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('registration', 'authentication')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '5 minutes'
);

-- Step 16: Create indexes
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);
CREATE INDEX IF NOT EXISTS idx_credentials_user_id ON webauthn.credentials(user_id);
CREATE INDEX IF NOT EXISTS idx_challenges_challenge ON webauthn.challenges(challenge);
CREATE INDEX IF NOT EXISTS idx_challenges_expires ON webauthn.challenges(expires_at);

-- Step 17: Enable RLS for WebAuthn tables
ALTER TABLE webauthn.credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE webauthn.challenges ENABLE ROW LEVEL SECURITY;

-- Step 18: Create WebAuthn RLS policies
DROP POLICY IF EXISTS "Users can view own credentials" ON webauthn.credentials;
CREATE POLICY "Users can view own credentials" ON webauthn.credentials FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Service role full access credentials" ON webauthn.credentials;
CREATE POLICY "Service role full access credentials" ON webauthn.credentials FOR ALL USING (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Service role full access challenges" ON webauthn.challenges;
CREATE POLICY "Service role full access challenges" ON webauthn.challenges FOR ALL USING (auth.role() = 'service_role');

-- Step 19: Create function to delete expired challenges
CREATE OR REPLACE FUNCTION webauthn.delete_expired_challenges()
RETURNS void AS $$
BEGIN
  DELETE FROM webauthn.challenges WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'SozuTax database setup completed successfully!';
END $$;

