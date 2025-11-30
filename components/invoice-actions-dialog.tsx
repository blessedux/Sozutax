"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { X, Check, XCircle, Download, FileText } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { useTranslation } from "@/hooks/use-translation"
import { cn } from "@/lib/utils"

interface InvoiceActionsDialogProps {
  invoice: any
  isOpen: boolean
  onClose: () => void
  onUpdate: () => void
}

export function InvoiceActionsDialog({
  invoice,
  isOpen,
  onClose,
  onUpdate,
}: InvoiceActionsDialogProps) {
  const { t } = useTranslation()
  const router = useRouter()
  const [isProcessing, setIsProcessing] = useState(false)
  const [showExportOption, setShowExportOption] = useState(false)

  if (!isOpen) return null

  const handleMarkAsPaid = async (exportReceipt: boolean = false) => {
    setIsProcessing(true)
    const supabase = createClient()

    try {
      // Update invoice status to paid
      const { error: updateError } = await supabase
        .from("invoices")
        .update({
          status: "paid",
          paid_at: new Date().toISOString(),
        })
        .eq("id", invoice.id)

      if (updateError) throw updateError

      // Create income entry from paid invoice (only if it doesn't already exist)
      const { data: existingEntry } = await supabase
        .from("income_entries")
        .select("*")
        .eq("invoice_id", invoice.id)
        .single()

      if (!existingEntry) {
        const { error: incomeError } = await supabase.from("income_entries").insert({
          user_id: invoice.user_id,
          invoice_id: invoice.id,
          net_amount: invoice.net_amount,
          iva_amount: invoice.iva_amount,
          gross_amount: invoice.total_amount,
          amount: invoice.total_amount,
          description: invoice.description || `Invoice ${invoice.invoice_number}`,
          entry_type: "business_income",
          document_type: "invoice",
          status: "paid",
          issued_at: invoice.created_at,
          client_rut: invoice.client_rut,
          client_name: invoice.client_name,
        })

        if (incomeError) throw incomeError
      }

      if (incomeError) throw incomeError

      // Export receipt if requested
      if (exportReceipt) {
        // Generate receipt data
        const receiptData = {
          invoiceNumber: invoice.invoice_number,
          date: new Date(invoice.created_at).toLocaleDateString(),
          clientName: invoice.client_name || "N/A",
          clientRUT: invoice.client_rut || "N/A",
          description: invoice.description,
          netAmount: invoice.net_amount,
          ivaAmount: invoice.iva_amount,
          totalAmount: invoice.total_amount,
          status: "Paid",
          paidDate: new Date().toLocaleDateString(),
        }

        // Create CSV content
        const csvContent = [
          ["Receipt", "Value"],
          ["Invoice Number", receiptData.invoiceNumber],
          ["Date", receiptData.date],
          ["Client Name", receiptData.clientName],
          ["Client RUT", receiptData.clientRUT],
          ["Description", receiptData.description],
          ["Net Amount", `$${receiptData.netAmount.toLocaleString()}`],
          ["IVA (19%)", `$${receiptData.ivaAmount.toLocaleString()}`],
          ["Total Amount", `$${receiptData.totalAmount.toLocaleString()}`],
          ["Status", receiptData.status],
          ["Paid Date", receiptData.paidDate],
        ]
          .map((row) => row.join(","))
          .join("\n")

        // Download CSV
        const blob = new Blob([csvContent], { type: "text/csv" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `receipt-${invoice.invoice_number}-${new Date().toISOString().split("T")[0]}.csv`
        a.click()
        URL.revokeObjectURL(url)
      }

      router.refresh()
      onUpdate()
      onClose()
    } catch (error) {
      console.error("Error marking invoice as paid:", error)
      alert(t("invoice.markPaidError") || "Failed to mark invoice as paid")
    } finally {
      setIsProcessing(false)
      setShowExportOption(false)
    }
  }

  const handleMarkAsDeclined = async () => {
    setIsProcessing(true)
    const supabase = createClient()

    try {
      const { error } = await supabase
        .from("invoices")
        .update({
          status: "declined",
          declined_at: new Date().toISOString(),
        })
        .eq("id", invoice.id)

      if (error) throw error

      router.refresh()
      onUpdate()
      onClose()
    } catch (error) {
      console.error("Error marking invoice as declined:", error)
      alert(t("invoice.markDeclinedError") || "Failed to mark invoice as declined")
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
        onClick={onClose}
      />

      {/* Dialog */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-zinc-900 border-zinc-800 text-white">
          <CardContent className="p-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-semibold">{invoice.invoice_number}</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                className="h-8 w-8 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="mb-6 space-y-2">
              <p className="text-sm text-zinc-400">{t("invoice.description")}</p>
              <p className="text-white">{invoice.description || "-"}</p>
              <p className="text-sm text-zinc-400 mt-4">{t("invoice.totalInvoice")}</p>
              <p className="text-2xl font-bold text-white">${Number(invoice.total_amount).toLocaleString()}</p>
              {invoice.client_name && (
                <>
                  <p className="text-sm text-zinc-400 mt-4">{t("invoice.clientName")}</p>
                  <p className="text-white">{invoice.client_name}</p>
                </>
              )}
            </div>

            {!showExportOption ? (
              <div className="space-y-3">
                <Button
                  onClick={() => setShowExportOption(true)}
                  disabled={isProcessing || invoice.status === "paid"}
                  className="w-full bg-green-500 hover:bg-green-600 text-white"
                >
                  <Check className="mr-2 h-4 w-4" />
                  {t("invoice.markAsPaid") || "Mark as Paid"}
                </Button>
                <Button
                  onClick={handleMarkAsDeclined}
                  disabled={isProcessing || invoice.status === "declined"}
                  variant="outline"
                  className="w-full border-red-500/50 text-red-400 hover:bg-red-500/10"
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  {t("invoice.markAsDeclined") || "Mark as Declined"}
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-zinc-400 mb-4">
                  {t("invoice.exportReceiptQuestion") || "Export receipt now or later?"}
                </p>
                <Button
                  onClick={() => handleMarkAsPaid(true)}
                  disabled={isProcessing}
                  className="w-full bg-green-500 hover:bg-green-600 text-white"
                >
                  <Download className="mr-2 h-4 w-4" />
                  {t("invoice.exportNow") || "Export Now"}
                </Button>
                <Button
                  onClick={() => handleMarkAsPaid(false)}
                  disabled={isProcessing}
                  variant="outline"
                  className="w-full border-zinc-700 text-white hover:bg-zinc-800"
                >
                  <FileText className="mr-2 h-4 w-4" />
                  {t("invoice.exportLater") || "Export Later"}
                </Button>
                <Button
                  onClick={() => setShowExportOption(false)}
                  disabled={isProcessing}
                  variant="ghost"
                  className="w-full text-zinc-400 hover:text-white"
                >
                  {t("common.cancel")}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}

