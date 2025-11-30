import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import DashboardClient from "@/components/dashboard-client"

export default async function DashboardPage() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect("/auth/login")
  }

  // Fetch SozuTax profile
  const { data: profile } = await supabase.from("sozutax_profiles").select("*").eq("id", user.id).single()

  // Fetch income entries
  const { data: incomeEntries } = await supabase
    .from("income_entries")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })

  // Fetch expenses
  const { data: expenses } = await supabase
    .from("expenses")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })

  // Fetch invoices
  const { data: invoices } = await supabase
    .from("invoices")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })

  return (
    <DashboardClient
      user={user}
      profile={profile}
      incomeEntries={incomeEntries || []}
      expenses={expenses || []}
      invoices={invoices || []}
    />
  )
}
