import { createServerClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { bufferToBase64URLString } from "@/lib/webauthn/utils"

export async function POST(request: Request) {
  try {
    let requestData
    try {
      requestData = await request.json()
    } catch (jsonError) {
      return NextResponse.json({ 
        error: "Invalid JSON in request body" 
      }, { status: 400 })
    }
    
    const { email } = requestData
    
    let supabase
    try {
      supabase = await createServerClient()
    } catch (supabaseError) {
      console.error("[v0] Supabase client creation error:", supabaseError)
      return NextResponse.json({ 
        error: "Database connection failed. Please check your Supabase configuration." 
      }, { status: 500 })
    }

    // Generate challenge
    const challenge = crypto.getRandomValues(new Uint8Array(32))
    const challengeBase64 = bufferToBase64URLString(challenge.buffer)

    // Store challenge (without user_id for conditional auth)
    const { error: challengeError } = await supabase.from("sozutax_webauthn.challenges").insert({
      challenge: challengeBase64,
      type: "authentication",
    })

    if (challengeError) {
      console.error("[v0] Challenge insert error:", challengeError)
      // Check if it's a table/schema not found error
      if (challengeError.message?.includes("does not exist") || challengeError.message?.includes("relation")) {
        return NextResponse.json({ 
          error: "Database tables not set up. Please run the SQL setup script first.",
          details: challengeError.message
        }, { status: 500 })
      }
      throw challengeError
    }

    const options = {
      challenge: challengeBase64,
      timeout: 60000,
      rpId: new URL(request.url).hostname,
      userVerification: "required",
    }

    return NextResponse.json({ options })
  } catch (error) {
    console.error("[v0] Passkey auth options error:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json({ 
      error: `Failed to generate auth options: ${errorMessage}` 
    }, { status: 500 })
  }
}

// Ensure this route always returns JSON
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Error boundary to ensure JSON responses
export async function GET() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 })
}
