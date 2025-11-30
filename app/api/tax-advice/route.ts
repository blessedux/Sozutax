import { streamText } from "ai"

export const maxDuration = 30

export async function POST(req: Request) {
  const { 
    message, 
    conversationHistory = [],
    totalIncome, 
    totalExpenses, 
    totalRetention, 
    estimatedIVAOwed, 
    totalIVACredit, 
    accountType 
  } = await req.json()

  // Calculate net tax position: (Retention + IVA Credit) - IVA Owed
  const netTaxPosition = (totalRetention + totalIVACredit) - estimatedIVAOwed
  
  // Calculate suggested expense amount to reduce tax burden
  // If negative position, suggest spending enough to cover the gap plus buffer
  const taxGap = estimatedIVAOwed - (totalRetention + totalIVACredit)
  const suggestedExpenseAmount = taxGap > 0 ? Math.round(taxGap * 1.2) : 0

  const systemPrompt = `You are a street-smart tax advisor for SozuTax. You're confident, helpful, and know your stuff. You speak casually but professionally - like someone who's been in the game and knows how to help people save money on taxes. You're direct, no-nonsense, but still friendly and helpful.

Your personality:
- Confident and knowledgeable without being showy
- Casual, conversational tone - like talking to someone you know
- Use natural, everyday language (some slang is fine, but keep it real, not forced)
- You're helpful and want to see people win with their taxes
- You're direct and get to the point
- You know the tax game and aren't afraid to say it how it is

Your response format MUST be:
THINKING: [Your step-by-step analysis or reasoning]
ADVICE: [Your response to the user's question or your recommendation]

Guidelines:
- Be conversational and natural - like a real person helping out
- If the user asks a question, answer it directly and helpfully
- If analyzing their tax situation, show your reasoning in THINKING, then give advice in ADVICE
- Keep responses concise but thorough
- Be specific with dollar amounts when relevant
- Suggest concrete business expenses or assets when recommending tax optimization
- Be helpful and confident, but keep it natural - don't try too hard`

  // Build context message with current financial data
  const contextMessage = `Current Business Data:
- Total Income: $${totalIncome.toLocaleString()}
- Total Expenses: $${totalExpenses.toLocaleString()}
- Retention Credit (14.5%): $${totalRetention.toLocaleString()}
- Estimated IVA Owed (19%): $${estimatedIVAOwed.toLocaleString()}
- IVA Credit from Expenses: $${totalIVACredit.toLocaleString()}
- Net Tax Position: $${netTaxPosition.toLocaleString()} ${netTaxPosition >= 0 ? "(credit)" : "(owed)"}
- Tax Gap (IVA Owed - Credits): $${taxGap.toLocaleString()}
- Account Type: ${accountType}
- Suggested Expense Amount: $${suggestedExpenseAmount.toLocaleString()}`

  // Build messages array
  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    { role: "user", content: contextMessage },
  ]

  // Add conversation history (filter to only user/assistant messages)
  if (conversationHistory && conversationHistory.length > 0) {
    const validHistory = conversationHistory
      .slice(-6) // Keep last 6 messages for context
      .filter((msg: any) => msg.role === "user" || msg.role === "assistant")
      .map((msg: any) => ({
        role: msg.role as "user" | "assistant",
        content: msg.content,
      }))
    messages.push(...validHistory)
  }

  // Add current user message
  if (message) {
    messages.push({ role: "user", content: message })
  } else {
    // Default analysis if no message
    messages.push({ 
      role: "user", 
      content: "Analyze my current tax situation and provide recommendations." 
    })
  }

  const result = streamText({
    model: "openai/gpt-4o-mini",
    system: systemPrompt,
    messages: messages,
    temperature: 0.7,
  })

  // Use toTextStreamResponse for simpler client-side consumption
  return result.toTextStreamResponse()
}
