# SozuTax Database Setup Scripts

This directory contains SQL scripts to set up the SozuTax database schema in Supabase.

## Quick Setup (Recommended)

For a fresh database, use the **complete setup script**:

1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Copy and paste the contents of **006_complete_setup.sql**
4. Click "Run"
5. Done! ✅

## Step-by-Step Setup

If you prefer to run scripts individually, execute them in this order:

1. **000_initial_setup.sql** - Sets up extensions and permissions
2. **001_create_schema.sql** - Creates main tables (profiles, income_entries, expenses, chat_messages)
3. **002_profile_trigger.sql** - Creates trigger to auto-create profiles on user signup
4. **003_add_tax_fields.sql** - Adds tax-related fields to income_entries and expenses
5. **004_add_passkeys.sql** - Creates WebAuthn/passkey schema and tables
6. **005_add_email_to_profiles.sql** - Adds email column to profiles (migration for existing databases)

## How to Run

1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Run each script in order (copy and paste, then click "Run")
4. Verify each script completes successfully before moving to the next

## Database Schema Overview

### Tables

- **profiles** - User profile information (extends auth.users)
- **income_entries** - Income records (boletas, business income)
- **expenses** - Business expenses with IVA tracking
- **chat_messages** - AI chat history
- **webauthn.credentials** - Passkey credentials
- **webauthn.challenges** - Passkey authentication challenges

### Security

All tables use Row Level Security (RLS) policies to ensure users can only access their own data.

## Troubleshooting

If you encounter errors:

1. Make sure you're running scripts in order
2. Check that extensions are enabled (000_initial_setup.sql)
3. Verify RLS policies are created correctly
4. Check Supabase logs for detailed error messages
