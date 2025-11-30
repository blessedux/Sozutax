-- ============================================
-- SozuTax Database Initial Setup
-- ============================================
-- Run this script first to set up the database
-- Execute in Supabase SQL Editor in order:
-- 1. 000_initial_setup.sql (this file)
-- 2. 001_create_schema.sql
-- 3. 002_profile_trigger.sql
-- 4. 003_add_tax_fields.sql
-- 5. 004_add_passkeys.sql
-- ============================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Grant necessary permissions
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

