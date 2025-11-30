"use client"

import type React from "react"

import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { base64URLStringToBuffer, bufferToBase64URLString } from "@/lib/webauthn/utils"
import { useTranslation } from "@/hooks/use-translation"

export default function SignUpPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [accountType, setAccountType] = useState<"personal" | "business">("personal")
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [showBackup, setShowBackup] = useState(false)
  const router = useRouter()

  const handlePasskeySignUp = async () => {
    if (!displayName) {
      setError(t("auth.pleaseEnterName"))
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      // Check if WebAuthn is supported
      if (!window.PublicKeyCredential) {
        throw new Error("Passkeys not supported on this device")
      }

      // Get registration options
      const optionsRes = await fetch("/api/passkey/register-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email || `${displayName.toLowerCase().replace(/\s+/g, "")}@sozu.local`,
          displayName,
          accountType,
        }),
      })

      if (!optionsRes.ok) {
        const errorText = await optionsRes.text()
        throw new Error(`Failed to get registration options: ${optionsRes.status} ${errorText}`)
      }

      const regOptionsContentType = optionsRes.headers.get("content-type")
      if (!regOptionsContentType || !regOptionsContentType.includes("application/json")) {
        const text = await optionsRes.text()
        throw new Error(`Expected JSON but got ${regOptionsContentType}: ${text.substring(0, 100)}`)
      }

      const optionsData = await optionsRes.json()
      if (!optionsData.options || !optionsData.userId) {
        throw new Error(optionsData.error || "Invalid response from registration options endpoint")
      }
      const { options, userId } = optionsData

      // Create credential
      const credential = (await navigator.credentials.create({
        publicKey: {
          ...options,
          challenge: base64URLStringToBuffer(options.challenge),
          user: {
            ...options.user,
            id: base64URLStringToBuffer(options.user.id),
          },
        },
      })) as PublicKeyCredential

      if (!credential) throw new Error("Registration cancelled")

      const response = credential.response as AuthenticatorAttestationResponse

      // Verify registration
      const verifyRes = await fetch("/api/passkey/register-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          credential: {
            id: credential.id,
            type: credential.type,
            rawId: bufferToBase64URLString(credential.rawId),
            response: {
              publicKey: bufferToBase64URLString(response.getPublicKey()!),
              transports: response.getTransports?.() || [],
            },
          },
          userId,
        }),
      })

      if (!verifyRes.ok) {
        const errorText = await verifyRes.text()
        throw new Error(`Registration verification failed: ${verifyRes.status} ${errorText}`)
      }

      const regVerifyContentType = verifyRes.headers.get("content-type")
      if (!regVerifyContentType || !regVerifyContentType.includes("application/json")) {
        const text = await verifyRes.text()
        throw new Error(`Expected JSON but got ${regVerifyContentType}: ${text.substring(0, 100)}`)
      }

      const verifyData = await verifyRes.json()
      if (!verifyData.success) {
        throw new Error(verifyData.error || "Registration failed")
      }

      router.push("/dashboard")
    } catch (error: unknown) {
      console.error("[v0] Passkey signup error:", error)
      setError(error instanceof Error ? error.message : "Registration failed")
    } finally {
      setIsLoading(false)
    }
  }

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: displayName,
            account_type: accountType,
          },
        },
      })
      if (error) throw error
      router.push("/dashboard")
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="glass-strong rounded-2xl p-8">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-light tracking-tight">{t("auth.joinSozu")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t("auth.yourPathBegins")}</p>
          </div>

          {!showBackup ? (
            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="displayName" className="text-sm font-light">
                  {t("common.name")}
                </Label>
                <Input
                  id="displayName"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  className="glass border-white/10 bg-white/5"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-light">{t("auth.accountType")}</Label>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setAccountType("personal")}
                    className={`flex-1 rounded-lg border px-4 py-3 text-sm transition-colors ${
                      accountType === "personal" ? "border-white bg-white/10" : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    {t("auth.personal")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountType("business")}
                    className={`flex-1 rounded-lg border px-4 py-3 text-sm transition-colors ${
                      accountType === "business" ? "border-white bg-white/10" : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    {t("auth.business")}
                  </button>
                </div>
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button
                onClick={handlePasskeySignUp}
                className="w-full bg-white text-black hover:bg-white/90"
                disabled={isLoading}
              >
                {isLoading ? t("common.creating") : t("auth.createAccountWithDevice")}
              </Button>

              <button
                type="button"
                onClick={() => setShowBackup(true)}
                className="w-full text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                {t("auth.useEmailPassword")}
              </button>

              <p className="text-center text-sm text-muted-foreground">
                {t("auth.alreadyHaveAccount")}{" "}
                <a href="/auth/login" className="text-foreground underline underline-offset-4">
                  {t("auth.signIn")}
                </a>
              </p>
            </div>
          ) : (
            <form onSubmit={handleSignUp} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="displayName" className="text-sm font-light">
                  {t("common.name")}
                </Label>
                <Input
                  id="displayName"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  className="glass border-white/10 bg-white/5"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-light">{t("auth.accountType")}</Label>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setAccountType("personal")}
                    className={`flex-1 rounded-lg border px-4 py-3 text-sm transition-colors ${
                      accountType === "personal" ? "border-white bg-white/10" : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    {t("auth.personal")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountType("business")}
                    className={`flex-1 rounded-lg border px-4 py-3 text-sm transition-colors ${
                      accountType === "business" ? "border-white bg-white/10" : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    {t("auth.business")}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-light">
                  {t("common.email")}
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="glass border-white/10 bg-white/5"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm font-light">
                  {t("common.password")}
                </Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="glass border-white/10 bg-white/5"
                />
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button type="submit" className="w-full bg-white text-black hover:bg-white/90" disabled={isLoading}>
                {isLoading ? t("common.creating") : t("auth.begin")}
              </Button>

              <button
                type="button"
                onClick={() => setShowBackup(false)}
                className="w-full text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                {t("auth.useDeviceAuth")}
              </button>

              <p className="text-center text-sm text-muted-foreground">
                {t("auth.alreadyHaveAccount")}{" "}
                <a href="/auth/login" className="text-foreground underline underline-offset-4">
                  {t("auth.signIn")}
                </a>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
