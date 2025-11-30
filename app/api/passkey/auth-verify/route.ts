import { createServerClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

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
    
    const { credential } = requestData
    
    if (!credential || !credential.id) {
      return NextResponse.json({ error: "Invalid credential data" }, { status: 400 })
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

    // Find credential
    const { data: credData, error: credError } = await supabase
      .from("sozutax_webauthn.credentials")
      .select("*")
      .eq("id", credential.id)
      .single()

    if (credError) {
      console.error("[v0] Credential lookup error:", credError)
      // Check if it's a table/schema not found error
      if (credError.message?.includes("does not exist") || credError.message?.includes("relation")) {
        return NextResponse.json({ 
          error: "Database tables not set up. Please run the SQL setup script first.",
          details: credError.message
        }, { status: 500 })
      }
      return NextResponse.json({ 
        error: "Credential lookup failed",
        details: credError.message
      }, { status: 500 })
    }

    if (!credData) {
      return NextResponse.json({ 
        error: "Credential not found" 
      }, { status: 404 })
    }

    // Update last used
    const { error: updateError } = await supabase
      .from("sozutax_webauthn.credentials")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", credential.id)
    
    if (updateError) {
      console.error("[v0] Update last used error:", updateError)
      // Non-critical error, continue anyway
    }

    // Get user email - try from auth.users using admin client if available
    let userEmail: string | null = null
    
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        }
      )
      
      const { data: userData } = await supabaseAdmin.auth.admin.getUserById(credData.user_id)
      userEmail = userData.user?.email || null
    } else {
      // Fallback: get from sozutax profile (if email stored there)
      // Note: We don't store email in sozutax_profiles to avoid data custody
      // Email should come from auth.users via service role
      userEmail = null
    }

    return NextResponse.json({ 
      success: true, 
      userId: credData.user_id,
      email: userEmail 
    })
  } catch (error) {
    console.error("[v0] Passkey auth verify error:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json({ 
      error: `Authentication failed: ${errorMessage}` 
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
