"use client"

import { useEffect, useState } from "react"

interface TaxRetentionChartProps {
  retention: number
  ivaOwed: number
  ivaCredit: number
  netPosition: number
}

export function TaxRetentionChart({ retention, ivaOwed, ivaCredit, netPosition }: TaxRetentionChartProps) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const maxValue = Math.max(retention, ivaOwed, ivaCredit)
  const retentionPercent = maxValue > 0 ? (retention / maxValue) * 100 : 0
  const ivaOwedPercent = maxValue > 0 ? (ivaOwed / maxValue) * 100 : 0
  const ivaCreditPercent = maxValue > 0 ? (ivaCredit / maxValue) * 100 : 0

  return (
    <div className="space-y-4">
      {/* Retention Bar */}
      <div>
        <div className="mb-2 flex justify-between text-xs">
          <span className="text-muted-foreground">Retention Accumulated</span>
          <span className="font-medium text-green-400">${retention.toLocaleString()}</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-green-500 to-green-400 transition-all duration-1000 ease-out"
            style={{ width: mounted ? `${retentionPercent}%` : "0%" }}
          />
        </div>
      </div>

      {/* IVA Owed Bar */}
      <div>
        <div className="mb-2 flex justify-between text-xs">
          <span className="text-muted-foreground">IVA Owed (19%)</span>
          <span className="font-medium text-red-400">${ivaOwed.toLocaleString()}</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-red-500 to-red-400 transition-all duration-1000 ease-out"
            style={{ width: mounted ? `${ivaOwedPercent}%` : "0%", transitionDelay: "200ms" }}
          />
        </div>
      </div>

      {/* IVA Credit Bar */}
      <div>
        <div className="mb-2 flex justify-between text-xs">
          <span className="text-muted-foreground">IVA Credit from Expenses</span>
          <span className="font-medium text-purple-400">${ivaCredit.toLocaleString()}</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-purple-500 to-purple-400 transition-all duration-1000 ease-out"
            style={{ width: mounted ? `${ivaCreditPercent}%` : "0%", transitionDelay: "400ms" }}
          />
        </div>
      </div>
    </div>
  )
}
