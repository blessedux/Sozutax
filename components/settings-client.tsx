"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { SettingsIcon, ArrowLeftIcon, LockIcon, LanguagesIcon } from "lucide-react"
import Link from "next/link"
import { useTranslation } from "@/hooks/use-translation"
import { useLanguage } from "@/contexts/language-context"

interface SettingsClientProps {
  user: any
  siiAccount: any
}

export default function SettingsClient({ user, siiAccount }: SettingsClientProps) {
  const router = useRouter()
  const { t } = useTranslation()
  const { language, setLanguage } = useLanguage()
  const [rut, setRut] = useState(siiAccount?.rut || "")
  const [businessName, setBusinessName] = useState(siiAccount?.business_name || "")
  const [businessAddress, setBusinessAddress] = useState(siiAccount?.business_address || "")
  const [businessActivity, setBusinessActivity] = useState(siiAccount?.business_activity || "")
  const [siiUsername, setSiiUsername] = useState("")
  const [siiPassword, setSiiPassword] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSaveSII = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    const supabase = createClient()

    try {
      if (siiAccount) {
        // Update existing
        const { error } = await supabase
          .from("sii_accounts")
          .update({
            rut,
            business_name: businessName,
            business_address: businessAddress,
            business_activity: businessActivity,
            sii_username: siiUsername || null,
            sii_password_encrypted: siiPassword ? btoa(siiPassword) : null, // Simple base64 encoding (in production, use proper encryption)
            updated_at: new Date().toISOString(),
          })
          .eq("id", siiAccount.id)

        if (error) throw error
      } else {
        // Create new
        // Deactivate any existing accounts first
        await supabase.from("sii_accounts").update({ is_active: false }).eq("user_id", user.id)

        const { error } = await supabase.from("sii_accounts").insert({
          user_id: user.id,
          rut,
          business_name: businessName,
          business_address: businessAddress,
          business_activity: businessActivity,
          sii_username: siiUsername || null,
          sii_password_encrypted: siiPassword ? btoa(siiPassword) : null,
          is_active: true,
        })

        if (error) throw error
      }

      router.refresh()
      alert(t("settings.siiAccountSaved"))
    } catch (error) {
      console.error("Error saving SII account:", error)
      alert(t("settings.siiAccountFailed"))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen p-4">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center gap-4">
          <Link href="/dashboard">
            <Button variant="ghost" size="sm" className="text-muted-foreground">
              <ArrowLeftIcon className="mr-2 h-4 w-4" />
              {t("common.back")}
            </Button>
          </Link>
          <div className="flex items-center gap-2">
            <SettingsIcon className="h-5 w-5" />
            <h1 className="text-2xl font-light">{t("settings.title")}</h1>
          </div>
        </div>

        {/* Language Toggle */}
        <div className="glass-strong mb-8 rounded-2xl p-6">
          <div className="mb-4 flex items-center gap-2">
            <LanguagesIcon className="h-5 w-5" />
            <h2 className="text-xl font-light">{t("settings.language")}</h2>
          </div>
          <div className="flex gap-3">
            <Button
              type="button"
              variant={language === "en" ? "default" : "outline"}
              onClick={() => setLanguage("en")}
              className={language === "en" ? "bg-white text-black hover:bg-white/90" : "border-white/10 bg-transparent hover:bg-white/5"}
            >
              {t("settings.english")}
            </Button>
            <Button
              type="button"
              variant={language === "es" ? "default" : "outline"}
              onClick={() => setLanguage("es")}
              className={language === "es" ? "bg-white text-black hover:bg-white/90" : "border-white/10 bg-transparent hover:bg-white/5"}
            >
              {t("settings.spanish")}
            </Button>
          </div>
        </div>

        <div className="glass-strong rounded-2xl p-8">
          <div className="mb-6 flex items-center gap-2">
            <LockIcon className="h-5 w-5" />
            <h2 className="text-xl font-light">{t("settings.siiAccountConfig")}</h2>
          </div>
          <p className="mb-6 text-sm text-muted-foreground">
            {t("settings.siiAccountDescription")}
          </p>

          <form onSubmit={handleSaveSII} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="rut" className="text-sm font-light">
                {t("settings.businessRUT")}
              </Label>
              <Input
                id="rut"
                type="text"
                placeholder="12.345.678-9"
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                required
                className="glass border-white/10 bg-white/5"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="businessName" className="text-sm font-light">
                {t("settings.businessName")}
              </Label>
              <Input
                id="businessName"
                type="text"
                placeholder={t("settings.businessName")}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
                className="glass border-white/10 bg-white/5"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="businessAddress" className="text-sm font-light">
                {t("settings.businessAddress")}
              </Label>
              <Input
                id="businessAddress"
                type="text"
                placeholder={t("settings.businessAddress")}
                value={businessAddress}
                onChange={(e) => setBusinessAddress(e.target.value)}
                className="glass border-white/10 bg-white/5"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="businessActivity" className="text-sm font-light">
                {t("settings.businessActivity")}
              </Label>
              <Input
                id="businessActivity"
                type="text"
                placeholder={t("settings.businessActivityPlaceholder")}
                value={businessActivity}
                onChange={(e) => setBusinessActivity(e.target.value)}
                className="glass border-white/10 bg-white/5"
              />
            </div>

            <div className="border-t border-white/10 pt-6">
              <p className="mb-4 text-sm text-muted-foreground">
                {t("settings.siiPortalCredentials")}
              </p>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="siiUsername" className="text-sm font-light">
                    {t("settings.siiUsername")}
                  </Label>
                  <Input
                    id="siiUsername"
                    type="text"
                    placeholder={t("settings.siiUsername")}
                    value={siiUsername}
                    onChange={(e) => setSiiUsername(e.target.value)}
                    className="glass border-white/10 bg-white/5"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="siiPassword" className="text-sm font-light">
                    {t("settings.siiPassword")}
                  </Label>
                  <Input
                    id="siiPassword"
                    type="password"
                    placeholder={t("settings.siiPassword")}
                    value={siiPassword}
                    onChange={(e) => setSiiPassword(e.target.value)}
                    className="glass border-white/10 bg-white/5"
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("settings.siiPasswordDescription")}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
                className="flex-1 border-white/10 bg-transparent hover:bg-white/5"
                disabled={isSubmitting}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" className="flex-1 bg-white text-black hover:bg-white/90" disabled={isSubmitting}>
                {isSubmitting ? t("common.saving") : t("settings.saveSIIAccount")}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

