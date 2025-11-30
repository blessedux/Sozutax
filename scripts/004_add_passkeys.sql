-- Create schema for passkey storage
CREATE SCHEMA IF NOT EXISTS webauthn;

-- Credentials table to store registered passkeys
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

-- Challenges table for registration and authentication
CREATE TABLE IF NOT EXISTS webauthn.challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('registration', 'authentication')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '5 minutes'
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_credentials_user_id ON webauthn.credentials(user_id);
CREATE INDEX IF NOT EXISTS idx_challenges_challenge ON webauthn.challenges(challenge);
CREATE INDEX IF NOT EXISTS idx_challenges_expires ON webauthn.challenges(expires_at);

-- RLS Policies
ALTER TABLE webauthn.credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE webauthn.challenges ENABLE ROW LEVEL SECURITY;

-- Users can view their own credentials
CREATE POLICY "Users can view own credentials"
  ON webauthn.credentials FOR SELECT
  USING (auth.uid() = user_id);

-- Service role can manage everything
CREATE POLICY "Service role full access credentials"
  ON webauthn.credentials FOR ALL
  USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access challenges"
  ON webauthn.challenges FOR ALL
  USING (auth.role() = 'service_role');

-- Auto-delete expired challenges
CREATE OR REPLACE FUNCTION webauthn.delete_expired_challenges()
RETURNS void AS $$
BEGIN
  DELETE FROM webauthn.challenges WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
