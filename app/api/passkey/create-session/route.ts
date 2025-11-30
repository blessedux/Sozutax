import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export async function POST(request: Request) {
  try {
    let requestData
    try {
      requestData = await request.json()
    } catch (jsonError) {
      return NextResponse.json({ 
        success: false,
        error: "Invalid JSON in request body" 
      }, { status: 400 })
    }
    
    const { userId } = requestData
    
    if (!userId) {
      return NextResponse.json({ 
        success: false,
        error: "userId is required" 
      }, { status: 400 })
    }

    // Use service role key if available to create a session
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      // Without service role key, we can't create sessions server-side
      // Return userId - the client will need to handle session differently
      // In production, you should set SUPABASE_SERVICE_ROLE_KEY
      return NextResponse.json({ 
        success: true, 
        userId,
        needsClientSession: true,
      })
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
      return NextResponse.json({ 
        success: false,
        error: "Supabase URL not configured" 
      }, { status: 500 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    )

    // Get user data
    const { data: userData, error: userError } = await supabaseAdmin.auth.admin.getUserById(userId)
    
    if (userError || !userData.user) {
      throw new Error("User not found")
    }

    // Generate a magic link to extract session token
    // This is a workaround since Supabase Admin API doesn't have direct session creation
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: userData.user.email!,
      options: {
        redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/dashboard`,
      },
    })

    if (linkError || !linkData) {
      throw new Error("Failed to generate session link")
    }

    // Extract tokens from the magic link URL
    // The link format is: https://...?token=...&type=magiclink#access_token=...&refresh_token=...
    const linkUrl = linkData.properties.action_link
    const url = new URL(linkUrl)
    const hash = url.hash.substring(1) // Remove #
    const params = new URLSearchParams(hash)
    const accessToken = params.get("access_token")
    const refreshToken = params.get("refresh_token")

    return NextResponse.json({ 
      success: true, 
      userId,
      email: userData.user.email,
      accessToken,
      refreshToken,
    })
  } catch (error) {
    console.error("[v0] Create session error:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json({ 
      success: false,
      error: `Failed to create session: ${errorMessage}`,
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

