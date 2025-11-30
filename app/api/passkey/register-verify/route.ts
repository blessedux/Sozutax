import { createServerClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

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
    
    const { credential, userId } = requestData
    
    if (!credential || !userId) {
      return NextResponse.json({ 
        error: "credential and userId are required" 
      }, { status: 400 })
    }
    
    let supabase
    try {
      supabase = await createServerClient()
    } catch (supabaseError) {
      console.error("[v0] Supabase client creation error:", supabaseError)
      return NextResponse.json({ 
        error: "Database connection failed. Please check your Supabase configuration." 
      }, { status: 500 })
    }

    // Verify challenge exists and is valid
    const { data: challengeData, error: challengeError } = await supabase
      .from("sozutax_webauthn.challenges")
      .select("*")
      .eq("user_id", userId)
      .eq("type", "registration")
      .single()

    if (challengeError) {
      console.error("[v0] Challenge lookup error:", challengeError)
      if (challengeError.message?.includes("does not exist") || challengeError.message?.includes("relation")) {
        return NextResponse.json({ 
          error: "Database tables not set up. Please run the SQL setup script first.",
          details: challengeError.message
        }, { status: 500 })
      }
      return NextResponse.json({ 
        error: "Invalid or expired challenge",
        details: challengeError.message
      }, { status: 400 })
    }

    if (!challengeData) {
      return NextResponse.json({ 
        error: "Invalid or expired challenge" 
      }, { status: 400 })
    }

    // Store credential
    const { error: credError } = await supabase.from("sozutax_webauthn.credentials").insert({
      id: credential.id,
      user_id: userId,
      public_key: credential.response.publicKey,
      counter: 0,
      device_type: "platform",
      backed_up: false,
      transports: credential.response.transports || [],
    })

    if (credError) {
      console.error("[v0] Credential insert error:", credError)
      if (credError.message?.includes("does not exist") || credError.message?.includes("relation")) {
        return NextResponse.json({ 
          error: "Database tables not set up. Please run the SQL setup script first.",
          details: credError.message
        }, { status: 500 })
      }
      throw credError
    }

    // Delete used challenge
    await supabase.from("sozutax_webauthn.challenges").delete().eq("id", challengeData.id)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Passkey registration verify error:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json({ 
      error: `Failed to verify registration: ${errorMessage}` 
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
