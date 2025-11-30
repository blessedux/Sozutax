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
    
    const { email, displayName, accountType } = requestData
    
    let supabase
    try {
      supabase = await createServerClient()
    } catch (supabaseError) {
      console.error("[v0] Supabase client creation error:", supabaseError)
      return NextResponse.json({ 
        error: "Database connection failed. Please check your Supabase configuration." 
      }, { status: 500 })
    }

    // Create user account first (without password)
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password: crypto.randomUUID(), // Random password they'll never use
      options: {
        data: {
          display_name: displayName,
          account_type: accountType,
        },
      },
    })

    if (authError || !authData.user) {
      throw new Error(authError?.message || "Failed to create user")
    }

    // Generate challenge
    const challenge = crypto.getRandomValues(new Uint8Array(32))
    const challengeBase64 = bufferToBase64URLString(challenge.buffer)

    // Store challenge
    const { error: challengeError } = await supabase.from("sozutax_webauthn.challenges").insert({
      challenge: challengeBase64,
      user_id: authData.user.id,
      type: "registration",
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

    // Return registration options
    const options = {
      challenge: challengeBase64,
      rp: {
        name: "SozuTax",
        id: new URL(request.url).hostname,
      },
      user: {
        id: bufferToBase64URLString(new TextEncoder().encode(authData.user.id)),
        name: email,
        displayName: displayName,
      },
      pubKeyCredParams: [
        { alg: -7, type: "public-key" }, // ES256
        { alg: -257, type: "public-key" }, // RS256
      ],
      timeout: 60000,
      attestation: "none",
      authenticatorSelection: {
        authenticatorAttachment: "platform", // Device-locked
        requireResidentKey: true,
        residentKey: "required",
        userVerification: "required",
      },
    }

    return NextResponse.json({ options, userId: authData.user.id })
  } catch (error) {
    console.error("[v0] Passkey registration options error:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json({ 
      error: `Failed to generate registration options: ${errorMessage}` 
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
