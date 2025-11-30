"use client"

import type React from "react"
import { useState } from "react"
import type { User } from "@supabase/supabase-js"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { PlusIcon, DownloadIcon, TrendingUpIcon, FileTextIcon, SettingsIcon } from "lucide-react"
import { TaxRetentionChart } from "@/components/tax-retention-chart"
import { Checkbox } from "@/components/ui/checkbox"
import { TaxChatButton } from "@/components/tax-chat-button"
import { CreateInvoice } from "@/components/create-invoice"
import { InvoiceHistory } from "@/components/invoice-history"
import { InvoiceActionsDialog } from "@/components/invoice-actions-dialog"
import { PNLCard } from "@/components/pnl-card"
import Link from "next/link"
import { useTranslation } from "@/hooks/use-translation"

interface DashboardClientProps {
  user: User
  profile: any
  incomeEntries: any[]
  expenses: any[]
  invoices: any[]
}

export default function DashboardClient({
  user,
  profile,
  incomeEntries,
  expenses,
  invoices,
}: DashboardClientProps) {
  const router = useRouter()
  const { t } = useTranslation()
  const [showAddIncome, setShowAddIncome] = useState(false)
  const [showAddExpense, setShowAddExpense] = useState(false)
  const [showCreateInvoice, setShowCreateInvoice] = useState(false)
  const [showInvoiceHistory, setShowInvoiceHistory] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null)
  const [amount, setAmount] = useState("")
  const [description, setDescription] = useState("")
  const [entryType, setEntryType] = useState<"boleta" | "business_income">("boleta")
  const [paymentType, setPaymentType] = useState<"debit" | "credit">("debit")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [selectedForExport, setSelectedForExport] = useState<Set<string>>(new Set())

  // Calculate gross income (before any deductions)
  const grossIncome = incomeEntries.reduce((sum, entry) => {
    // Use gross_amount if available, otherwise calculate from amount
    if (entry.gross_amount) {
      return sum + Number(entry.gross_amount)
    }
    // For boletas: amount is net, so gross = amount / (1 - retention_rate)
    if (entry.entry_type === "boleta") {
      const retentionRate = entry.retention_rate || 14.5
      return sum + Number(entry.amount) / (1 - retentionRate / 100)
    }
    // For business income: amount is already gross (net + IVA)
    return sum + Number(entry.amount)
  }, 0)

  const totalIncome = incomeEntries.reduce((sum, entry) => sum + Number(entry.amount), 0)
  const totalExpenses = expenses.reduce((sum, exp) => sum + Number(exp.amount), 0)

  // Calculate retention (14.5% on boletas)
  const totalRetention = incomeEntries
    .filter((e) => e.entry_type === "boleta")
    .reduce((sum, entry) => {
      if (entry.retention_amount) {
        return sum + Number(entry.retention_amount)
      }
      // Fallback calculation
      return sum + Number(entry.amount) * 0.145
    }, 0)

  // Calculate IVA credit from expenses (19% IVA on business expenses)
  const deductibleExpenses = expenses.filter((e) => e.is_deductible !== false)
  const totalIVACredit = deductibleExpenses.reduce((sum, exp) => {
    // Use stored iva_amount if available, otherwise calculate from amount
    if (exp.iva_amount) {
      return sum + Number(exp.iva_amount)
    }
    const expAmount = Number(exp.amount)
    // IVA is 19% of net amount, or amount * 0.19/1.19 if IVA included
    // If includes_iva is true (default), extract IVA from total
    const includesIVA = exp.includes_iva !== false
    if (includesIVA) {
      return sum + expAmount * (19 / 119)
    } else {
      // If IVA is not included, calculate 19% of the amount
      return sum + expAmount * 0.19
    }
  }, 0)

  // Calculate IVA owed on business income only (boletas don't charge IVA)
  // For business income: gross_amount includes IVA, so IVA = gross * (19/119)
  // Or use stored iva_amount if available
  const estimatedIVAOwed = incomeEntries.reduce((sum, entry) => {
    // Boletas don't generate IVA owed
    if (entry.entry_type === "boleta") {
      return sum
    }
    // Business income: use stored iva_amount if available
    if (entry.iva_amount) {
      return sum + Number(entry.iva_amount)
    }
    // Otherwise, calculate from gross_amount (which includes IVA)
    const gross = entry.gross_amount || Number(entry.amount)
    // IVA is 19% of net, or gross * (19/119) if gross includes IVA
    return sum + gross * (19 / 119)
  }, 0)

  // Net tax owed = IVA owed - IVA credit - retention credit
  // (retention is a credit, so we subtract it from tax owed)
  const netTaxOwed = estimatedIVAOwed - totalIVACredit - totalRetention

  // Net tax position: (Retention + IVA Credit) - IVA Owed
  // Positive = you have more credits than you owe
  // Negative = you owe more than you have in credits
  const netTaxPosition = (totalRetention + totalIVACredit) - estimatedIVAOwed

  // Business Growth Metrics
  // Profit = Gross Income - Expenses - Net Tax Owed
  const profit = grossIncome - totalExpenses - (netTaxOwed > 0 ? netTaxOwed : 0)
  
  // Liquid capital = available cash (profit for now, can be enhanced with cash tracking)
  const liquidCapital = profit
  
  // Positions/Investments/Locked Capital (placeholder - can be enhanced with investments table)
  const lockedCapital = 0
  
  // Credit/Debt: Sum of all credit card expenses (negative = debt, positive = credit available)
  // Credit card expenses are debt, so they should be negative
  const creditCardDebt = expenses
    .filter((exp) => exp.payment_type === "credit")
    .reduce((sum, exp) => sum + Number(exp.amount), 0)
  const creditDebt = -creditCardDebt // Negative because it's debt

  // PNL (Profit & Loss) = Profit + Investment Returns - Investment Costs
  // For now: PNL = Profit (can be enhanced with investment tracking)
  const investmentReturns = 0 // Placeholder for investment returns
  const investmentCosts = 0 // Placeholder for investment costs
  const pnl = profit + investmentReturns - investmentCosts

  const handleAddIncome = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    const inputAmount = Number.parseFloat(amount)
    let grossAmount = inputAmount
    let netAmount = inputAmount
    let retentionAmount = 0
    let ivaAmount = 0
    const retentionRate = entryType === "boleta" ? 14.5 : 0

    if (entryType === "boleta") {
      // Boleta: input is gross, calculate retention
      grossAmount = inputAmount
      retentionAmount = (grossAmount * retentionRate) / 100
      netAmount = grossAmount - retentionAmount
    } else {
      // Business: input is NET, add IVA to get gross
      netAmount = inputAmount
      ivaAmount = netAmount * 0.19 // 19% IVA
      grossAmount = netAmount + ivaAmount
    }

    const supabase = createClient()
    const { error } = await supabase.from("income_entries").insert({
      user_id: user.id,
      amount: entryType === "boleta" ? netAmount : grossAmount, // Store net for boleta, gross for business
      gross_amount: grossAmount,
      net_amount: entryType === "business_income" ? netAmount : null,
      iva_amount: entryType === "business_income" ? ivaAmount : null,
      retention_amount: retentionAmount,
      retention_rate: retentionRate,
      description,
      entry_type: entryType,
      document_type: entryType === "boleta" ? "boleta" : "business_income",
      status: "issued",
      issued_at: new Date().toISOString(),
    })

    if (!error) {
      setAmount("")
      setDescription("")
      setShowAddIncome(false)
      router.refresh()
    }

    setIsSubmitting(false)
  }

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    try {
      const expenseAmount = Number.parseFloat(amount)
      
      // Validate amount and description
      if (isNaN(expenseAmount) || expenseAmount <= 0) {
        throw new Error(t("errors.invalidAmount"))
      }
      
      if (!description || description.trim() === "") {
        throw new Error(t("errors.invalidDescription"))
      }
      
      const response = await fetch("/api/expenses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: expenseAmount,
          description: description.trim(),
          expense_type: "business",
          includes_iva: true,
          is_deductible: true,
          payment_type: paymentType,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        console.error("Error creating expense:", errorData.error)
        throw new Error(errorData.error || t("errors.failedToCreateExpense"))
      }

      setAmount("")
      setDescription("")
      setPaymentType("debit")
      setShowAddExpense(false)
      router.refresh()
    } catch (error) {
      console.error("Error adding expense:", error)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleExportSelected = () => {
    const selectedEntries = incomeEntries.filter((entry) => selectedForExport.has(entry.id))
    const csvContent = [
      [t("dashboard.date"), t("dashboard.type"), t("common.description"), t("dashboard.grossAmount"), t("dashboard.retention"), t("dashboard.netAmount")],
      ...selectedEntries.map((entry) => [
        new Date(entry.created_at).toLocaleDateString(),
        entry.entry_type,
        entry.description || "-",
        entry.gross_amount || entry.amount,
        entry.retention_amount || 0,
        entry.amount,
      ]),
    ]
      .map((row) => row.join(","))
      .join("\n")

    const blob = new Blob([csvContent], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `sozu-export-${new Date().toISOString().split("T")[0]}.csv`
    a.click()
  }

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/auth/login")
  }

  const toggleSelection = (id: string) => {
    const newSet = new Set(selectedForExport)
    if (newSet.has(id)) {
      newSet.delete(id)
    } else {
      newSet.add(id)
    }
    setSelectedForExport(newSet)
  }

  if (showAddExpense) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="glass-strong rounded-2xl p-8">
            <h2 className="mb-6 text-center text-2xl font-light">{t("dashboard.addExpense")}</h2>

            <form onSubmit={handleAddExpense} className="space-y-6">
              <div className="space-y-2">
                <Input
                  type="number"
                  step="0.01"
                  placeholder={t("dashboard.amountWithIVA")}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className="glass border-white/10 bg-white/5 text-center text-2xl font-light"
                />
                {amount && (
                  <p className="text-center text-xs text-muted-foreground">
                    IVA: ${((Number.parseFloat(amount) * 19) / 119).toFixed(0)}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Input
                  type="text"
                  placeholder={t("common.description")}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  className="glass border-white/10 bg-white/5"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-muted-foreground">{t("dashboard.paymentMethod")}</label>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentType("debit")}
                    className={`flex-1 rounded-lg border px-4 py-3 text-sm transition-colors ${
                      paymentType === "debit" ? "border-white bg-white/10" : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    {t("dashboard.debit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentType("credit")}
                    className={`flex-1 rounded-lg border px-4 py-3 text-sm transition-colors ${
                      paymentType === "credit"
                        ? "border-white bg-white/10"
                        : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    {t("dashboard.credit")}
                  </button>
                </div>
              </div>

              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddExpense(false)}
                  className="flex-1 border-white/10 bg-transparent hover:bg-white/5"
                  disabled={isSubmitting}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" className="flex-1 bg-white text-black hover:bg-white/90" disabled={isSubmitting}>
                  {isSubmitting ? t("common.adding") : t("common.add")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    )
  }

  if (showAddIncome) {
    const inputAmount = Number.parseFloat(amount) || 0
    let grossAmount = inputAmount
    let netAmount = inputAmount
    let retentionAmount = 0
    let ivaAmount = 0
    const retentionRate = entryType === "boleta" ? 14.5 : 0

    if (entryType === "boleta") {
      // Boleta: input is gross, calculate retention
      grossAmount = inputAmount
      retentionAmount = (grossAmount * retentionRate) / 100
      netAmount = grossAmount - retentionAmount
    } else {
      // Business: input is NET, add IVA to get gross
      netAmount = inputAmount
      ivaAmount = netAmount * 0.19 // 19% IVA
      grossAmount = netAmount + ivaAmount
    }

    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="glass-strong rounded-2xl p-8">
            <h2 className="mb-6 text-center text-2xl font-light">{t("dashboard.addIncome")}</h2>

            <form onSubmit={handleAddIncome} className="space-y-6">
              <div className="space-y-3">
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setEntryType("boleta")}
                    className={`flex-1 rounded-lg border px-4 py-3 text-sm transition-colors ${
                      entryType === "boleta" ? "border-white bg-white/10" : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    {t("dashboard.boleta")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryType("business_income")}
                    className={`flex-1 rounded-lg border px-4 py-3 text-sm transition-colors ${
                      entryType === "business_income"
                        ? "border-white bg-white/10"
                        : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    {t("dashboard.business")}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Input
                  type="number"
                  step="0.01"
                  placeholder={entryType === "boleta" ? t("dashboard.grossAmount") : t("dashboard.netAmount")}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className="glass border-white/10 bg-white/5 text-center text-2xl font-light"
                />
                {amount && entryType === "boleta" && (
                  <div className="space-y-1 rounded-lg bg-white/5 p-3 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("dashboard.retention")}</span>
                      <span className="text-red-400">-${retentionAmount.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between border-t border-white/10 pt-1">
                      <span className="text-muted-foreground">{t("dashboard.youReceive")}</span>
                      <span className="font-medium">${netAmount.toFixed(0)}</span>
                    </div>
                  </div>
                )}
                {amount && entryType === "business_income" && (
                  <div className="space-y-1 rounded-lg bg-white/5 p-3 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("dashboard.netAmount")}</span>
                      <span className="font-medium">${netAmount.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">IVA (19%)</span>
                      <span className="text-green-400">+${ivaAmount.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between border-t border-white/10 pt-1">
                      <span className="text-muted-foreground">{t("dashboard.totalWithIVA")}</span>
                      <span className="font-medium">${grossAmount.toFixed(0)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Input
                  type="text"
                  placeholder={t("dashboard.descriptionOptional")}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="glass border-white/10 bg-white/5"
                />
              </div>

              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddIncome(false)}
                  className="flex-1 border-white/10 bg-transparent hover:bg-white/5"
                  disabled={isSubmitting}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" className="flex-1 bg-white text-black hover:bg-white/90" disabled={isSubmitting}>
                  {isSubmitting ? t("common.adding") : t("common.add")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen p-4 pb-24">
      {/* Header */}
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-light">{t("dashboard.title")}</h1>
          <div className="flex items-center gap-2">
            <Link href="/settings">
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                <SettingsIcon className="mr-2 h-4 w-4" />
                {t("dashboard.settings")}
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              className="text-muted-foreground hover:text-foreground"
            >
              {t("common.exit")}
            </Button>
          </div>
        </div>

        {/* PNL Card - Mobile First */}
        <div className="mb-6">
          <PNLCard
            pnl={pnl}
            profit={profit}
            grossIncome={grossIncome}
            totalExpenses={totalExpenses}
            totalRetention={totalRetention}
            totalIVACredit={totalIVACredit}
            estimatedIVAOwed={estimatedIVAOwed}
            liquidCapital={liquidCapital}
            lockedCapital={lockedCapital}
            creditDebt={creditDebt}
          />
        </div>



        {/* Invoice History Panel */}
        {profile?.account_type === "business" && invoices.length > 0 && (
          <div className="glass mb-8 rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-light">{t("dashboard.invoices")}</h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowInvoiceHistory(!showInvoiceHistory)}
                className="border-white/10 bg-transparent hover:bg-white/5"
              >
                <FileTextIcon className="mr-2 h-4 w-4" />
                {t("dashboard.history")} ({invoices.length})
              </Button>
            </div>
            {showInvoiceHistory && (
              <div className="mt-4 border-t border-white/10 pt-4">
                <InvoiceHistory
                  user={user}
                  invoices={invoices}
                  onClose={() => setShowInvoiceHistory(false)}
                />
              </div>
            )}
            {!showInvoiceHistory && (
              <div className="space-y-2">
                {invoices.slice(0, 3).map((invoice) => (
                  <div
                    key={invoice.id}
                    className="flex items-center justify-between rounded-lg border border-white/5 p-3 cursor-pointer hover:bg-white/5 transition-colors"
                    onClick={() => setSelectedInvoice(invoice)}
                  >
                    <div>
                      <p className="text-sm font-medium">{invoice.invoice_number}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(invoice.created_at).toLocaleDateString()} • {invoice.status}
                      </p>
                    </div>
                    <p className="text-lg font-light">${Number(invoice.total_amount).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Recent Entries */}
        <div className="glass rounded-2xl p-6">
          <h2 className="mb-4 text-lg font-light">{t("dashboard.recent")}</h2>
          {incomeEntries.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("dashboard.noEntries")}</p>
          ) : (
            <div className="space-y-3">
              {incomeEntries.slice(0, 5).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between border-b border-white/5 pb-3 last:border-0"
                >
                  <div>
                    <p className="text-sm">{entry.description || entry.entry_type}</p>
                    <p className="text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleDateString()}</p>
                  </div>
                  <p className="text-lg font-light">${Number(entry.amount).toLocaleString()}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create Invoice Modal */}
      {showCreateInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md">
            <CreateInvoice
              user={user}
              onClose={() => setShowCreateInvoice(false)}
              onInvoiceCreated={() => {
                setShowCreateInvoice(false)
                router.refresh()
              }}
            />
          </div>
        </div>
      )}

      <div className="fixed bottom-8 right-8 flex flex-col gap-3">
        <Button
          size="icon"
          onClick={() => setShowAddExpense(true)}
          className="h-12 w-12 rounded-full border border-white/20 bg-white/10 text-white shadow-lg backdrop-blur-xl hover:bg-white/20"
          title={t("dashboard.addExpense")}
        >
          <span className="text-xl">-</span>
        </Button>
        {profile?.account_type === "business" && (
          <Button
            size="icon"
            onClick={() => setShowCreateInvoice(true)}
            className="h-12 w-12 rounded-full border border-white/20 bg-white/10 text-white shadow-lg backdrop-blur-xl hover:bg-white/20"
            title={t("dashboard.createInvoice")}
          >
            <FileTextIcon className="h-5 w-5" />
          </Button>
        )}
        <Button
          size="icon"
          onClick={() => setShowAddIncome(true)}
          className="h-14 w-14 rounded-full bg-white text-black shadow-lg hover:bg-white/90"
          title={t("dashboard.addIncome")}
        >
          <PlusIcon className="h-6 w-6" />
        </Button>
      </div>

      {/* AI Tax Chat Button */}
      <TaxChatButton
        totalIncome={totalIncome}
        totalExpenses={totalExpenses}
        totalRetention={totalRetention}
        estimatedIVAOwed={estimatedIVAOwed}
        totalIVACredit={totalIVACredit}
        accountType={profile?.account_type || "personal"}
      />

      {/* Invoice Actions Dialog */}
      {selectedInvoice && (
        <InvoiceActionsDialog
          invoice={selectedInvoice}
          isOpen={!!selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          onUpdate={() => {
            setSelectedInvoice(null)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}
