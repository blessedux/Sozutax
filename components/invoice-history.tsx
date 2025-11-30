"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { FileTextIcon, SendIcon, CheckIcon } from "lucide-react"
import { useTranslation } from "@/hooks/use-translation"
import { InvoiceActionsDialog } from "./invoice-actions-dialog"

interface InvoiceHistoryProps {
  user: any
  invoices: any[]
  onClose: () => void
}

export function InvoiceHistory({ user, invoices, onClose }: InvoiceHistoryProps) {
  const router = useRouter()
  const { t } = useTranslation()
  const [emittingInvoiceId, setEmittingInvoiceId] = useState<string | null>(null)
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null)

  const handleEmitToSII = async (invoiceId: string) => {
    setEmittingInvoiceId(invoiceId)
    const supabase = createClient()

    try {
      // Check if user has SII account configured
      const { data: siiAccount } = await supabase
        .from("sii_accounts")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .single()

      if (!siiAccount) {
        alert(t("invoice.configureSIIFirst"))
        return
      }

      // Get invoice data
      const { data: invoice } = await supabase.from("invoices").select("*").eq("id", invoiceId).single()

      if (!invoice) {
        throw new Error("Invoice not found")
      }

      // Create boleta from invoice
      const { data: boleta, error: boletaError } = await supabase
        .from("income_entries")
        .insert({
          user_id: user.id,
          invoice_id: invoiceId,
          net_amount: invoice.net_amount,
          iva_amount: invoice.iva_amount,
          gross_amount: invoice.total_amount,
          amount: invoice.total_amount, // Gross amount for boleta
          description: invoice.description,
          entry_type: "boleta",
          document_type: "boleta",
          status: "issued",
          issued_at: new Date().toISOString(),
          sii_emitted: true,
          sii_emitted_at: new Date().toISOString(),
          client_rut: invoice.client_rut,
          client_name: invoice.client_name,
        })
        .select()
        .single()

      if (boletaError) throw boletaError

      // Update invoice with boleta link
      await supabase
        .from("invoices")
        .update({ boleta_id: boleta.id })
        .eq("id", invoiceId)

      // Update boleta with SII folio (in real implementation, this would come from SII API)
      const siiFolio = `BOL-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`
      await supabase
        .from("income_entries")
        .update({ sii_folio: siiFolio })
        .eq("id", boleta.id)

      router.refresh()
    } catch (error) {
      console.error("Error emitting to SII:", error)
      alert(t("invoice.emitFailed"))
    } finally {
      setEmittingInvoiceId(null)
    }
  }

  return (
    <div className="glass-strong rounded-2xl p-8">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileTextIcon className="h-5 w-5" />
          <h2 className="text-2xl font-light">{t("invoice.invoiceHistory")}</h2>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} className="text-muted-foreground">
          {t("common.close")}
        </Button>
      </div>

      <div className="space-y-3">
        {invoices.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t("invoice.noInvoices")}</p>
        ) : (
          invoices.map((invoice) => (
            <div
              key={invoice.id}
              className="flex items-center justify-between rounded-lg border border-white/5 p-4 hover:bg-white/5 cursor-pointer transition-colors"
              onClick={(e) => {
                e.stopPropagation()
                setSelectedInvoice(invoice)
              }}
            >
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-medium">{invoice.invoice_number}</p>
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${
                      invoice.status === "paid"
                        ? "bg-green-500/20 text-green-400"
                        : invoice.status === "sent"
                          ? "bg-blue-500/20 text-blue-400"
                          : "bg-gray-500/20 text-gray-400"
                    }`}
                  >
                    {invoice.status}
                  </span>
                  {invoice.boleta_id && (
                    <span className="rounded bg-purple-500/20 px-2 py-0.5 text-xs text-purple-400">
                      <CheckIcon className="mr-1 inline h-3 w-3" />
                      {t("invoice.emitted")}
                    </span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">{invoice.description}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(invoice.created_at).toLocaleDateString()}
                  {invoice.client_name && ` • ${invoice.client_name}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-lg font-light">${Number(invoice.total_amount).toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">
                    Net: ${Number(invoice.net_amount).toLocaleString()}
                  </p>
                </div>
                {!invoice.boleta_id && (
                  <Button
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleEmitToSII(invoice.id)
                    }}
                    disabled={emittingInvoiceId === invoice.id}
                    className="bg-white text-black hover:bg-white/90"
                  >
                    {emittingInvoiceId === invoice.id ? (
                      t("invoice.emitting")
                    ) : (
                      <>
                        <SendIcon className="mr-2 h-4 w-4" />
                        {t("invoice.emitToSII")}
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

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

