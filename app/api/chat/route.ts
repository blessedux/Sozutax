import { createClient } from "@/lib/supabase/server"
import { streamText } from "ai"

export async function POST(req: Request) {
  const supabase = await createClient()
  const { messages, userId } = await req.json()

  // Verify user
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.id !== userId) {
    return new Response("Unauthorized", { status: 401 })
  }

  // Fetch user's financial data for context
  const { data: incomeEntries } = await supabase.from("income_entries").select("*").eq("user_id", userId)

  const { data: expenses } = await supabase.from("expenses").select("*").eq("user_id", userId)

  const totalIncome = incomeEntries?.reduce((sum, e) => sum + Number(e.amount), 0) || 0
  const totalExpenses = expenses?.reduce((sum, e) => sum + Number(e.amount), 0) || 0

  const systemPrompt = `You are a Zen-like business intelligence advisor for Sozu, a minimal tax intelligence ERP.

User's financial summary:
- Total Income: $${totalIncome}
- Total Expenses: $${totalExpenses}
- Net: $${totalIncome - totalExpenses}

Provide calm, focused, actionable recommendations. Be brief and intentional. Think Rick Rubin's philosophy applied to business growth.`

  const result = streamText({
    model: "openai/gpt-4o-mini",
    system: systemPrompt,
    messages,
  })

  return result.toUIMessageStreamResponse()
}
