"use client"

import { useEffect, useState, useRef } from "react"
import { BrainCircuitIcon } from "lucide-react"
import { useTranslation } from "@/hooks/use-translation"

interface TaxAdvisorProps {
  totalIncome: number
  totalExpenses: number
  totalRetention: number
  estimatedIVAOwed: number
  totalIVACredit: number
  accountType: string
}

export function TaxAdvisor({
  totalIncome,
  totalExpenses,
  totalRetention,
  estimatedIVAOwed,
  totalIVACredit,
  accountType,
}: TaxAdvisorProps) {
  const { t } = useTranslation()
  const [displayedThought, setDisplayedThought] = useState("")
  const [displayedAdvice, setDisplayedAdvice] = useState("")
  const [thoughtComplete, setThoughtComplete] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const abortControllerRef = useRef<AbortController | null>(null)
  const cacheRef = useRef<Map<string, { thinking: string; advice: string; timestamp: number }>>(new Map())
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    // Clear any pending debounce
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    // Create cache key from input values
    const cacheKey = `${totalIncome}-${totalExpenses}-${totalRetention}-${estimatedIVAOwed}-${totalIVACredit}-${accountType}`
    
    // Check cache (valid for 5 minutes)
    const cached = cacheRef.current.get(cacheKey)
    const cacheAge = cached ? Date.now() - cached.timestamp : Infinity
    const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

    if (cached && cacheAge < CACHE_DURATION) {
      setDisplayedThought(cached.thinking)
      setDisplayedAdvice(cached.advice)
      setThoughtComplete(true)
      setIsLoading(false)
      return
    }

    // Reset states
    setDisplayedThought("")
    setDisplayedAdvice("")
    setThoughtComplete(false)
    setIsLoading(true)

    // Cancel any ongoing requests
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    // Fallback thought for empty state (before debounce)
    if (totalIncome === 0 && totalExpenses === 0) {
      setDisplayedThought(t("taxAdvisor.analyzingEmptyState"))
      setThoughtComplete(true)
      setDisplayedAdvice(t("taxAdvisor.addFirstIncome"))
      setIsLoading(false)
      return
    }

    // Debounce: wait 1 second before making request (prevents rapid-fire calls)
    debounceTimerRef.current = setTimeout(() => {
      // Show thinking indicator
      setDisplayedThought(t("taxAdvisor.analyzingTaxPosition"))
      setThoughtComplete(false)

      // Create new abort controller for this request
      abortControllerRef.current = new AbortController()

      // Fetch AI advice
      const fetchAdvice = async () => {
      try {
        const response = await fetch("/api/tax-advice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            totalIncome,
            totalExpenses,
            totalRetention,
            estimatedIVAOwed,
            totalIVACredit,
            accountType,
          }),
          signal: abortControllerRef.current?.signal,
        })

        if (!response.ok) {
          throw new Error("Failed to fetch advice")
        }

        // Stream the text response and parse THINKING vs ADVICE
        let fullText = ""
        let thinkingText = ""
        let adviceText = ""
        const reader = response.body?.getReader()
        const decoder = new TextDecoder()

        if (!reader) {
          throw new Error("Response body is not readable")
        }

        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          // Decode the chunk and append to full text
          const chunk = decoder.decode(value, { stream: true })
          fullText += chunk
          
          // Parse THINKING and ADVICE sections (using [\s\S] instead of . with s flag)
          const thinkingMatch = fullText.match(/THINKING:\s*([\s\S]*?)(?=ADVICE:|$)/i)
          const adviceMatch = fullText.match(/ADVICE:\s*([\s\S]*?)$/i)
          
          if (thinkingMatch) {
            thinkingText = thinkingMatch[1].trim()
            setDisplayedThought(thinkingText)
          }
          
          if (adviceMatch) {
            adviceText = adviceMatch[1].trim()
            setDisplayedAdvice(adviceText)
            setThoughtComplete(true)
            setIsLoading(false)
          } else if (thinkingText && !adviceText) {
            // Still streaming, show thinking
            setDisplayedThought(thinkingText)
          }
        }
        
        // Final update in case parsing didn't catch everything
        if (!adviceText && fullText) {
          // If no ADVICE section found, try to extract it
          const finalAdviceMatch = fullText.match(/ADVICE:\s*([\s\S]*?)$/i)
          if (finalAdviceMatch) {
            adviceText = finalAdviceMatch[1].trim()
            setDisplayedAdvice(adviceText)
          } else {
            // Fallback: use everything after THINKING as advice, or all text if no THINKING
            const finalThinkingMatch = fullText.match(/THINKING:\s*([\s\S]*?)(?=ADVICE:|$)/i)
            if (finalThinkingMatch) {
              const remaining = fullText.replace(/THINKING:\s*[\s\S]*?(?=ADVICE:|$)/i, "").replace(/ADVICE:\s*/, "").trim()
              if (remaining) {
                setDisplayedAdvice(remaining)
              }
            } else {
              setDisplayedAdvice(fullText)
            }
          }
        }

        // Ensure we mark as complete
        if (adviceText || fullText) {
          setThoughtComplete(true)
          setIsLoading(false)
          
          // Cache the result (cacheKey is in closure)
          const currentCacheKey = `${totalIncome}-${totalExpenses}-${totalRetention}-${estimatedIVAOwed}-${totalIVACredit}-${accountType}`
          if (thinkingText && adviceText) {
            cacheRef.current.set(currentCacheKey, {
              thinking: thinkingText,
              advice: adviceText,
              timestamp: Date.now(),
            })
            
            // Limit cache size to 10 entries (prevent memory issues)
            if (cacheRef.current.size > 10) {
              const firstKey = cacheRef.current.keys().next().value
              if (firstKey) {
                cacheRef.current.delete(firstKey)
              }
            }
          }
        }
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          // Request was cancelled, ignore
          return
        }
        
        console.error("Error fetching tax advice:", error)
        
        // Fallback to calculated advice
        const taxGap = estimatedIVAOwed - (totalRetention + totalIVACredit)
        const suggestedExpense = taxGap > 0 ? Math.round(taxGap * 1.2) : 0
        const ivaCreditFromExpense = Math.round(suggestedExpense * 0.19)
        
        if (taxGap > 5000) {
          setDisplayedThought(t("taxAdvisor.taxGapHigh", { amount: taxGap.toLocaleString() }))
          setDisplayedAdvice(t("taxAdvisor.spendForCredit", { amount: suggestedExpense.toLocaleString(), credit: ivaCreditFromExpense.toLocaleString() }))
        } else if (taxGap > 0) {
          setDisplayedThought(t("taxAdvisor.taxGap", { amount: taxGap.toLocaleString() }))
          setDisplayedAdvice(t("taxAdvisor.considerSpending", { amount: suggestedExpense.toLocaleString(), credit: ivaCreditFromExpense.toLocaleString() }))
        } else if (totalExpenses / totalIncome < 0.1 && totalIncome > 0) {
          setDisplayedThought(t("taxAdvisor.expenseRatioLow"))
          setDisplayedAdvice(t("taxAdvisor.trackMoreExpenses"))
        } else {
          setDisplayedThought(t("taxAdvisor.taxPositionAnalyzed"))
          setDisplayedAdvice(t("taxAdvisor.keepTracking"))
        }
        setThoughtComplete(true)
        setIsLoading(false)
      }
    }

      fetchAdvice()
    }, 1000) // 1 second debounce

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [totalIncome, totalExpenses, totalRetention, estimatedIVAOwed, totalIVACredit, accountType])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 px-4 pb-6">
      <div className="mx-auto max-w-4xl">
        <div className="space-y-2 text-center">
          {/* Thought process */}
          {displayedThought && (
            <div className="flex items-center justify-center gap-2 text-xs text-white/40">
              <BrainCircuitIcon className="h-3 w-3" />
              <span className="font-mono italic">{displayedThought}</span>
              {!thoughtComplete && <span className="inline-block h-3 w-0.5 animate-pulse bg-white/40" />}
            </div>
          )}

          {/* Main advice */}
          {displayedAdvice && (
            <p className="text-sm leading-relaxed text-white/90">
              {displayedAdvice}
              {isLoading && (
                <span className="ml-1 inline-block h-4 w-0.5 animate-pulse bg-white/50" />
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
