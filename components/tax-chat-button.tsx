"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Bot } from "lucide-react"
import { TaxChat } from "./tax-chat"

interface TaxChatButtonProps {
  totalIncome: number
  totalExpenses: number
  totalRetention: number
  estimatedIVAOwed: number
  totalIVACredit: number
  accountType: string
}

export function TaxChatButton({
  totalIncome,
  totalExpenses,
  totalRetention,
  estimatedIVAOwed,
  totalIVACredit,
  accountType,
}: TaxChatButtonProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <Button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-4 left-4 z-30 h-12 w-12 rounded-full bg-purple-500 hover:bg-purple-600 text-white shadow-lg transition-all hover:scale-110"
        size="icon"
        title="Tax Advisor Chat"
      >
        <Bot className="h-5 w-5" />
      </Button>

      <TaxChat
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        totalIncome={totalIncome}
        totalExpenses={totalExpenses}
        totalRetention={totalRetention}
        estimatedIVAOwed={estimatedIVAOwed}
        totalIVACredit={totalIVACredit}
        accountType={accountType}
      />
    </>
  )
}

