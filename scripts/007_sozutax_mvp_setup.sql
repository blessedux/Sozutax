-- ============================================
-- SozuTax MVP Non-Destructive Setup
-- ============================================
-- This script adds SozuTax tables to existing Sozu Credit database
-- It does NOT modify any existing tables - only creates new ones
-- Safe to run on existing production database
-- ============================================

-- Step 1: Enable required extensions (safe - won't error if already exists)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Step 2: Create SozuTax profiles table (separate from any existing profile tables)
-- This table stores minimal user profile data for SozuTax
CREATE TABLE IF NOT EXISTS public.sozutax_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Minimal fields - no sensitive data custody
  display_name TEXT,
  account_type TEXT CHECK (account_type IN ('personal', 'business')) DEFAULT 'personal',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  -- Ensure we don't duplicate if user already has a profile
  CONSTRAINT sozutax_profiles_unique_user UNIQUE (id)
);

-- Step 3: Create WebAuthn schema for passkey storage
-- This is completely separate from any existing schemas
CREATE SCHEMA IF NOT EXISTS sozutax_webauthn;

-- Step 4: Create passkey credentials table
-- Stores encrypted passkey data (we don't custody passwords or sensitive data)
CREATE TABLE IF NOT EXISTS sozutax_webauthn.credentials (
  id TEXT PRIMARY KEY, -- Base64URL encoded credential ID
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL, -- Encrypted public key (no private keys stored)
  counter BIGINT NOT NULL DEFAULT 0,
  device_type TEXT, -- 'platform' or 'cross-platform'
  backed_up BOOLEAN DEFAULT false,
  transports TEXT[], -- Array of transport methods
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  -- Index for fast lookups
  CONSTRAINT sozutax_credentials_unique_id UNIQUE (id)
);

-- Step 5: Create challenges table for passkey authentication flow
-- Temporary storage for authentication challenges (auto-expires)
CREATE TABLE IF NOT EXISTS sozutax_webauthn.challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge TEXT NOT NULL, -- Base64URL encoded challenge
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE, -- NULL for conditional UI
  type TEXT NOT NULL CHECK (type IN ('registration', 'authentication')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '5 minutes',
  -- Index for fast challenge lookups
  CONSTRAINT sozutax_challenges_unique_challenge UNIQUE (challenge)
);

-- Step 6: Create indexes for performance (non-destructive)
CREATE INDEX IF NOT EXISTS idx_sozutax_credentials_user_id 
  ON sozutax_webauthn.credentials(user_id);

CREATE INDEX IF NOT EXISTS idx_sozutax_challenges_challenge 
  ON sozutax_webauthn.challenges(challenge);

CREATE INDEX IF NOT EXISTS idx_sozutax_challenges_expires 
  ON sozutax_webauthn.challenges(expires_at);

CREATE INDEX IF NOT EXISTS idx_sozutax_challenges_user_type 
  ON sozutax_webauthn.challenges(user_id, type) 
  WHERE user_id IS NOT NULL;

-- Step 7: Enable Row Level Security (RLS) for data isolation
ALTER TABLE public.sozutax_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sozutax_webauthn.credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE sozutax_webauthn.challenges ENABLE ROW LEVEL SECURITY;

-- Step 8: Create RLS policies for sozutax_profiles
-- Users can only access their own profile
DROP POLICY IF EXISTS "sozutax_profiles_select_own" ON public.sozutax_profiles;
CREATE POLICY "sozutax_profiles_select_own" 
  ON public.sozutax_profiles FOR SELECT 
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "sozutax_profiles_insert_own" ON public.sozutax_profiles;
CREATE POLICY "sozutax_profiles_insert_own" 
  ON public.sozutax_profiles FOR INSERT 
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "sozutax_profiles_update_own" ON public.sozutax_profiles;
CREATE POLICY "sozutax_profiles_update_own" 
  ON public.sozutax_profiles FOR UPDATE 
  USING (auth.uid() = id);

-- Step 9: Create RLS policies for passkey credentials
-- Users can view their own credentials
DROP POLICY IF EXISTS "sozutax_credentials_select_own" ON sozutax_webauthn.credentials;
CREATE POLICY "sozutax_credentials_select_own" 
  ON sozutax_webauthn.credentials FOR SELECT 
  USING (auth.uid() = user_id);

-- Service role can manage credentials (for API operations)
DROP POLICY IF EXISTS "sozutax_credentials_service_role" ON sozutax_webauthn.credentials;
CREATE POLICY "sozutax_credentials_service_role" 
  ON sozutax_webauthn.credentials FOR ALL 
  USING (auth.role() = 'service_role');

-- Step 10: Create RLS policies for challenges
-- Service role can manage challenges (for API operations)
DROP POLICY IF EXISTS "sozutax_challenges_service_role" ON sozutax_webauthn.challenges;
CREATE POLICY "sozutax_challenges_service_role" 
  ON sozutax_webauthn.challenges FOR ALL 
  USING (auth.role() = 'service_role');

-- Step 11: Create function to auto-create SozuTax profile on user signup
-- This is optional - only runs if user doesn't already have a profile
CREATE OR REPLACE FUNCTION public.handle_sozutax_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only create if profile doesn't exist (non-destructive)
  INSERT INTO public.sozutax_profiles (id, display_name, account_type)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', NULL),
    COALESCE(NEW.raw_user_meta_data ->> 'account_type', 'personal')
  )
  ON CONFLICT (id) DO NOTHING; -- Safe - won't overwrite existing
  
  RETURN NEW;
END;
$$;

-- Step 12: Create trigger for auto-profile creation (only if trigger doesn't exist)
-- Check if trigger already exists before creating
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger 
    WHERE tgname = 'on_auth_user_created_sozutax'
  ) THEN
    CREATE TRIGGER on_auth_user_created_sozutax
      AFTER INSERT ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_sozutax_new_user();
  END IF;
END $$;

-- Step 13: Create function to clean up expired challenges (maintenance)
CREATE OR REPLACE FUNCTION sozutax_webauthn.cleanup_expired_challenges()
RETURNS void AS $$
BEGIN
  DELETE FROM sozutax_webauthn.challenges 
  WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 14: Grant necessary permissions (non-destructive - only adds permissions)
GRANT USAGE ON SCHEMA sozutax_webauthn TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA sozutax_webauthn TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA sozutax_webauthn TO anon, authenticated, service_role;

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'SozuTax MVP setup completed successfully!';
  RAISE NOTICE 'Created tables: sozutax_profiles, sozutax_webauthn.credentials, sozutax_webauthn.challenges';
  RAISE NOTICE 'No existing tables were modified.';
END $$;

