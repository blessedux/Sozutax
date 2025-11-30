"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { FileTextIcon, Share2Icon } from "lucide-react"
import { useTranslation } from "@/hooks/use-translation"

interface CreateInvoiceProps {
  user: any
  onClose: () => void
  onInvoiceCreated?: () => void
}

export function CreateInvoice({ user, onClose, onInvoiceCreated }: CreateInvoiceProps) {
  const router = useRouter()
  const { t } = useTranslation()
  const [netAmount, setNetAmount] = useState("")
  const [description, setDescription] = useState("")
  const [clientName, setClientName] = useState("")
  const [clientRut, setClientRut] = useState("")
  const [clientEmail, setClientEmail] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sendVia, setSendVia] = useState<"email" | "whatsapp" | null>(null)

  const net = Number.parseFloat(netAmount) || 0
  const iva = net * 0.19
  const total = net + iva

  const handleCreateInvoice = async () => {
    if (!netAmount || !description) {
      return
    }

    setIsSubmitting(true)
    const supabase = createClient()

    try {
      // Generate invoice number
      const year = new Date().getFullYear()
      
      // Get count of invoices for this user this year
      const { count } = await supabase
        .from("invoices")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .like("invoice_number", `INV-${year}-%`)

      const sequenceNum = ((count || 0) + 1).toString().padStart(4, "0")
      const invoiceNumber = `INV-${year}-${sequenceNum}`

      // Create invoice
      const { data: invoice, error: invoiceError } = await supabase
        .from("invoices")
        .insert({
          user_id: user.id,
          invoice_number: invoiceNumber,
          net_amount: net,
          iva_amount: iva,
          total_amount: total,
          description,
          client_name: clientName || null,
          client_rut: clientRut || null,
          client_email: clientEmail || null,
          status: "draft",
        })
        .select()
        .single()

      if (invoiceError) throw invoiceError

      // If sending via socials, update status
      if (sendVia) {
        await supabase
          .from("invoices")
          .update({
            status: "sent",
            sent_via: sendVia,
            sent_at: new Date().toISOString(),
          })
          .eq("id", invoice.id)
      }

      if (onInvoiceCreated) {
        onInvoiceCreated()
      }

      router.refresh()
      onClose()
    } catch (error) {
      console.error("Error creating invoice:", error)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="glass-strong rounded-2xl p-8">
      <div className="mb-6 flex items-center gap-2">
        <FileTextIcon className="h-5 w-5" />
        <h2 className="text-2xl font-light">{t("invoice.title")}</h2>
      </div>

      <div className="space-y-6">
        <div className="space-y-2">
          <Input
            type="number"
            step="0.01"
            placeholder={t("invoice.netAmountBeforeIVA")}
            value={netAmount}
            onChange={(e) => setNetAmount(e.target.value)}
            required
            className="glass border-white/10 bg-white/5 text-center text-2xl font-light"
          />
          {netAmount && (
            <div className="space-y-1 rounded-lg bg-white/5 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("invoice.netAmount")}</span>
                <span className="font-medium">${net.toFixed(0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("invoice.iva")}</span>
                <span className="text-green-400">+${iva.toFixed(0)}</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-1">
                <span className="text-muted-foreground">{t("invoice.totalInvoice")}</span>
                <span className="font-medium text-lg">${total.toFixed(0)}</span>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <Input
            type="text"
            placeholder={t("invoice.description")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            className="glass border-white/10 bg-white/5"
          />
        </div>

        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("invoice.clientInformation")}</p>
          <Input
            type="text"
            placeholder={t("invoice.clientName")}
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            className="glass border-white/10 bg-white/5"
          />
          <Input
            type="text"
            placeholder={t("invoice.clientRUT")}
            value={clientRut}
            onChange={(e) => setClientRut(e.target.value)}
            className="glass border-white/10 bg-white/5"
          />
          <Input
            type="email"
            placeholder={t("invoice.clientEmail")}
            value={clientEmail}
            onChange={(e) => setClientEmail(e.target.value)}
            className="glass border-white/10 bg-white/5"
          />
        </div>

        {netAmount && description && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{t("invoice.sendInvoice")}</p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSendVia(sendVia === "email" ? null : "email")}
                className={`flex-1 ${sendVia === "email" ? "bg-white/10" : ""}`}
              >
                <Share2Icon className="mr-2 h-4 w-4" />
                Email
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSendVia(sendVia === "whatsapp" ? null : "whatsapp")}
                className={`flex-1 ${sendVia === "whatsapp" ? "bg-white/10" : ""}`}
              >
                <Share2Icon className="mr-2 h-4 w-4" />
                WhatsApp
              </Button>
            </div>
          </div>
        )}

        <div className="flex gap-3 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="flex-1 border-white/10 bg-transparent hover:bg-white/5"
            disabled={isSubmitting}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            onClick={handleCreateInvoice}
            className="flex-1 bg-white text-black hover:bg-white/90"
            disabled={isSubmitting || !netAmount || !description}
          >
            {isSubmitting ? t("common.creating") : t("invoice.title")}
          </Button>
        </div>
      </div>
    </div>
  )
}

