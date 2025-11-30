import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    
    // Verify user is authenticated
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { amount, description, expense_type, category, includes_iva, is_deductible, payment_type } = body

    if (!amount || !description || description.trim() === "") {
      return NextResponse.json(
        { error: "Amount and description are required" },
        { status: 400 }
      )
    }

    const expenseAmount = Number.parseFloat(amount)
    if (isNaN(expenseAmount) || expenseAmount <= 0) {
      return NextResponse.json(
        { error: "Invalid amount" },
        { status: 400 }
      )
    }

    // Calculate IVA amount
    const ivaAmount = includes_iva !== false 
      ? (expenseAmount * 19) / 119 // Extract IVA from total if included
      : expenseAmount * 0.19 // Calculate IVA if not included

    // Insert expense
    const { data, error } = await supabase
      .from("expenses")
      .insert({
        user_id: user.id,
        amount: expenseAmount,
        iva_amount: ivaAmount,
        description,
        expense_type: expense_type || "business",
        category: category || null,
        includes_iva: includes_iva !== false,
        is_deductible: is_deductible !== false,
        payment_type: payment_type || "debit",
      })
      .select()
      .single()

    if (error) {
      console.error("Error creating expense:", error)
      // Check if it's a table not found error
      if (error.message?.includes("does not exist") || error.message?.includes("relation")) {
        return NextResponse.json(
          { 
            error: "Expenses table not found. Please run the database setup script first.",
            details: error.message
          },
          { status: 500 }
        )
      }
      return NextResponse.json(
        { error: error.message || "Failed to create expense" },
        { status: 500 }
      )
    }

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error("Error in expenses API:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    )
  }
}

export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    
    // Verify user is authenticated
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Fetch expenses for the user
    const { data, error } = await supabase
      .from("expenses")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching expenses:", error)
      // Check if it's a table not found error
      if (error.message?.includes("does not exist") || error.message?.includes("relation")) {
        return NextResponse.json(
          { 
            error: "Expenses table not found. Please run the database setup script first.",
            details: error.message
          },
          { status: 500 }
        )
      }
      return NextResponse.json(
        { error: error.message || "Failed to fetch expenses" },
        { status: 500 }
      )
    }

    return NextResponse.json({ data: data || [] }, { status: 200 })
  } catch (error) {
    console.error("Error in expenses API:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    )
  }
}

