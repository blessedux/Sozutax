import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import SettingsClient from "@/components/settings-client"

export default async function SettingsPage() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect("/auth/login")
  }

  // Fetch SII account
  const { data: siiAccount } = await supabase
    .from("sii_accounts")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .single()

  return <SettingsClient user={user} siiAccount={siiAccount} />
}

