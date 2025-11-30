# SozuTax MVP Setup for Existing Sozu Credit Database

## Overview

This setup adds SozuTax authentication and profile tables to your existing Sozu Credit Supabase database **without modifying any existing tables**. It's completely non-destructive and safe to run on production.

## What This Script Does

✅ **Creates new tables only:**
- `sozutax_profiles` - Minimal user profiles (no sensitive data custody)
- `sozutax_webauthn.credentials` - Passkey storage (encrypted public keys only)
- `sozutax_webauthn.challenges` - Temporary authentication challenges

✅ **Non-destructive:**
- Uses `IF NOT EXISTS` for all tables
- Uses `ON CONFLICT DO NOTHING` for safe inserts
- Checks for existing triggers before creating
- Only adds new schemas/tables, never modifies existing ones

✅ **Security:**
- Row Level Security (RLS) enabled on all tables
- Users can only access their own data
- Service role can manage passkey operations
- No password or sensitive data storage

## Quick Setup

1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Copy and paste the entire contents of **`007_sozutax_mvp_setup.sql`**
4. Click **"Run"**
5. Done! ✅

## Table Structure

### `sozutax_profiles`
Minimal profile data - no sensitive information:
- `id` (UUID, references auth.users)
- `display_name` (optional)
- `account_type` ('personal' or 'business')
- `created_at`, `updated_at`

### `sozutax_webauthn.credentials`
Passkey storage - only public keys (no private keys):
- `id` (TEXT, credential ID)
- `user_id` (UUID, references auth.users)
- `public_key` (TEXT, encrypted public key)
- `counter`, `device_type`, `transports`, etc.

### `sozutax_webauthn.challenges`
Temporary authentication challenges (auto-expire after 5 minutes):
- `id` (UUID)
- `challenge` (TEXT, base64URL encoded)
- `user_id` (UUID, nullable for conditional UI)
- `type` ('registration' or 'authentication')
- `expires_at` (TIMESTAMPTZ)

## Code Updates Required

After running the SQL script, update your API routes to use the new table names:

**Old:** `webauthn.credentials` → **New:** `sozutax_webauthn.credentials`  
**Old:** `webauthn.challenges` → **New:** `sozutax_webauthn.challenges`  
**Old:** `profiles` → **New:** `sozutax_profiles` (for SozuTax-specific queries)

## Verification

After running the script, verify in Supabase:

1. **Table Editor** - You should see:
   - `sozutax_profiles` in `public` schema
   - `credentials` and `challenges` in `sozutax_webauthn` schema

2. **Authentication** - Existing users remain unchanged

3. **RLS Policies** - Check that policies are created in **Authentication > Policies**

## Rollback (if needed)

If you need to remove SozuTax tables:

```sql
DROP SCHEMA IF EXISTS sozutax_webauthn CASCADE;
DROP TABLE IF EXISTS public.sozutax_profiles CASCADE;
DROP FUNCTION IF EXISTS public.handle_sozutax_new_user() CASCADE;
DROP TRIGGER IF EXISTS on_auth_user_created_sozutax ON auth.users;
```

This will **NOT** affect any existing Sozu Credit tables or data.

## Notes

- **No data custody**: We don't store passwords, emails, or sensitive financial data
- **MVP focused**: Minimal schema for simple passkey authentication
- **Isolated**: All SozuTax tables are prefixed to avoid conflicts
- **Safe**: Can be run multiple times without errors

