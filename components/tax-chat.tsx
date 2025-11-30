"use client"

import { useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { X, Send, Bot, User } from "lucide-react"
import { useTranslation } from "@/hooks/use-translation"
import { cn } from "@/lib/utils"

interface Message {
  id: string
  role: "user" | "assistant"
  content: string
  timestamp: Date
}

interface TaxChatProps {
  totalIncome: number
  totalExpenses: number
  totalRetention: number
  estimatedIVAOwed: number
  totalIVACredit: number
  accountType: string
  isOpen: boolean
  onClose: () => void
}

export function TaxChat({
  totalIncome,
  totalExpenses,
  totalRetention,
  estimatedIVAOwed,
  totalIVACredit,
  accountType,
  isOpen,
  onClose,
}: TaxChatProps) {
  const { t } = useTranslation()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [isOpen])

  // Send initial greeting when chat opens for the first time
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      const greeting: Message = {
        id: "greeting",
        role: "assistant",
        content: t("taxChat.greeting") || "Hello! I'm your tax advisor. How can I help you today?",
        timestamp: new Date(),
      }
      setMessages([greeting])
    }
  }, [isOpen, messages.length, t])

  const sendMessage = async (messageContent?: string) => {
    const content = messageContent || input.trim()
    if (!content || isLoading) return

    // Add user message
    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content,
      timestamp: new Date(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInput("")
    setIsLoading(true)

    try {
      const response = await fetch("/api/tax-advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content,
          conversationHistory: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          totalIncome,
          totalExpenses,
          totalRetention,
          estimatedIVAOwed,
          totalIVACredit,
          accountType,
        }),
      })

      if (!response.ok) {
        throw new Error("Failed to get response")
      }

      // Stream the response
      const reader = response.body?.getReader()
      const decoder = new TextDecoder()

      if (!reader) {
        throw new Error("Response body is not readable")
      }

      // Create assistant message
      const assistantMessageId = `assistant-${Date.now()}`
      const assistantMessage: Message = {
        id: assistantMessageId,
        role: "assistant",
        content: "",
        timestamp: new Date(),
      }

      setMessages((prev) => [...prev, assistantMessage])

      let fullText = ""
      let thinkingText = ""
      let adviceText = ""

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        fullText += chunk

        // Parse THINKING and ADVICE sections
        const thinkingMatch = fullText.match(/THINKING:\s*([\s\S]*?)(?=ADVICE:|$)/i)
        const adviceMatch = fullText.match(/ADVICE:\s*([\s\S]*?)$/i)

        if (thinkingMatch) {
          thinkingText = thinkingMatch[1].trim()
        }

        if (adviceMatch) {
          adviceText = adviceMatch[1].trim()
        } else if (thinkingText && !adviceText) {
          adviceText = thinkingText
        }

        // Update the assistant message with streaming content
        const displayText = adviceText || thinkingText || fullText
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessageId
              ? { ...msg, content: displayText }
              : msg
          )
        )
      }

      // Final update
      if (!adviceText && fullText) {
        const finalAdviceMatch = fullText.match(/ADVICE:\s*([\s\S]*?)$/i)
        if (finalAdviceMatch) {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessageId
                ? { ...msg, content: finalAdviceMatch[1].trim() }
                : msg
            )
          )
        } else {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessageId
                ? { ...msg, content: fullText.trim() }
                : msg
            )
          )
        }
      }
    } catch (error) {
      console.error("Error sending message:", error)
      const errorMessage: Message = {
        id: `error-${Date.now()}`,
        role: "assistant",
        content: t("taxChat.error") || "Sorry, I encountered an error. Please try again.",
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    sendMessage()
  }

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
        onClick={onClose}
      />

      {/* Chat Window */}
      <div className="fixed bottom-20 left-4 right-4 md:right-auto md:w-96 z-50 animate-in slide-in-from-bottom-4 fade-in">
        <Card className="w-full h-[600px] md:h-[500px] flex flex-col bg-zinc-900 border-zinc-800 text-white shadow-2xl">
          <CardHeader className="flex flex-row items-center justify-between border-b border-zinc-800 pb-3">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-purple-400" />
              <CardTitle className="text-lg font-semibold">
                {t("taxChat.title") || "Tax Advisor"}
              </CardTitle>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-8 w-8 text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>

          <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    "flex gap-3",
                    message.role === "user" ? "justify-end" : "justify-start"
                  )}
                >
                  {message.role === "assistant" && (
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center">
                      <Bot className="h-4 w-4 text-purple-400" />
                    </div>
                  )}
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-4 py-2.5",
                      message.role === "user"
                        ? "bg-white text-black"
                        : "bg-zinc-800 text-white"
                    )}
                  >
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                      {message.content}
                      {isLoading && message.id.startsWith("assistant") && message.content === "" && (
                        <span className="inline-block ml-1 h-4 w-0.5 animate-pulse bg-white/50" />
                      )}
                    </p>
                  </div>
                  {message.role === "user" && (
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                      <User className="h-4 w-4 text-white" />
                    </div>
                  )}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <form onSubmit={handleSubmit} className="p-4 border-t border-zinc-800">
              <div className="flex gap-2">
                <Input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={t("taxChat.placeholder") || "Ask about your taxes..."}
                  disabled={isLoading}
                  className="flex-1 bg-zinc-800 border-zinc-700 text-white placeholder:text-zinc-500 focus:border-purple-500"
                />
                <Button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className="bg-purple-500 hover:bg-purple-600 text-white"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

