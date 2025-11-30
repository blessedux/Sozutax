"use client"

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

interface PNLCardProps {
  pnl: number;
  profit: number;
  grossIncome: number;
  totalExpenses: number;
  totalRetention: number;
  totalIVACredit: number;
  estimatedIVAOwed: number;
  liquidCapital: number;
  lockedCapital: number;
  creditDebt: number;
}

export function PNLCard({
  pnl,
  profit,
  grossIncome,
  totalExpenses,
  totalRetention,
  totalIVACredit,
  estimatedIVAOwed,
  liquidCapital,
  lockedCapital,
  creditDebt,
}: PNLCardProps) {
  const { t } = useTranslation();
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);

  // Calculate percentage change
  const pnlPercentage = grossIncome > 0 ? ((pnl / grossIncome) * 100).toFixed(1) : '0.0';
  const isPositive = pnl >= 0;

  // Calculate breakdown with actual values
  const totalForBreakdown = Math.max(grossIncome + totalRetention + totalIVACredit + totalExpenses + estimatedIVAOwed, 1);
  
  const breakdown = [
    { 
      label: t("dashboard.grossIncome"), 
      value: grossIncome,
      percent: (grossIncome / totalForBreakdown) * 100, 
      color: 'bg-white' 
    },
    { 
      label: t("dashboard.retentionCredit"), 
      value: totalRetention,
      percent: (totalRetention / totalForBreakdown) * 100, 
      color: 'bg-green-400' 
    },
    { 
      label: t("dashboard.ivaCredit"), 
      value: totalIVACredit,
      percent: (totalIVACredit / totalForBreakdown) * 100, 
      color: 'bg-purple-400' 
    },
    { 
      label: t("dashboard.expenses"), 
      value: totalExpenses,
      percent: (totalExpenses / totalForBreakdown) * 100, 
      color: 'bg-red-500' 
    },
    { 
      label: t("dashboard.estimatedIVAOwed"), 
      value: estimatedIVAOwed,
      percent: (estimatedIVAOwed / totalForBreakdown) * 100, 
      color: 'bg-orange-500' 
    },
  ].filter(item => item.value > 0);

  // Normalize percentages to 100%
  const totalPercent = breakdown.reduce((sum, item) => sum + item.percent, 0);
  const normalizeFactor = totalPercent > 0 ? 100 / totalPercent : 1;

  let normalizedBreakdown = breakdown.map(item => ({
    ...item,
    percent: item.percent * normalizeFactor,
  }));

  // Apply minimum width for visibility (8% minimum, but only if there are multiple items)
  const MIN_WIDTH = normalizedBreakdown.length > 1 ? 8 : 0;
  const itemsNeedingMin = normalizedBreakdown.filter(item => item.percent < MIN_WIDTH && item.percent > 0);
  const itemsAboveMin = normalizedBreakdown.filter(item => item.percent >= MIN_WIDTH);
  
  if (itemsNeedingMin.length > 0 && itemsAboveMin.length > 0) {
    // Calculate how much we need to take from items above min
    const totalNeeded = itemsNeedingMin.length * MIN_WIDTH;
    const currentTotal = normalizedBreakdown.reduce((sum, item) => sum + item.percent, 0);
    const excess = currentTotal - totalNeeded;
    
    if (excess > 0) {
      // Redistribute: give minimum to small items, scale down larger items proportionally
      const totalAboveMin = itemsAboveMin.reduce((sum, item) => sum + item.percent, 0);
      const scaleFactor = excess / totalAboveMin;
      
      normalizedBreakdown = normalizedBreakdown.map(item => {
        if (item.percent < MIN_WIDTH && item.percent > 0) {
          return { ...item, percent: MIN_WIDTH };
        }
        return { ...item, percent: item.percent * scaleFactor };
      });
    }
  }

  const finalBreakdown = normalizedBreakdown;

  return (
    <div className="w-full max-w-xl mx-auto">
      <Card className="w-full rounded-2xl shadow-xl border-0 bg-zinc-900 text-white">
        <CardHeader className="border-0 pb-4 pt-6">
          <CardTitle className="text-base font-medium text-zinc-400">{t("dashboard.profit")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-2 mb-6">
            <span className="text-3xl font-bold tracking-tight text-white">
              ${pnl.toLocaleString()}
            </span>
            <span className={cn(
              "text-sm font-medium",
              isPositive ? "text-green-400" : "text-red-400"
            )}>
              {isPositive ? '+' : ''}{pnlPercentage}%
            </span>
          </div>

          {/* Segmented Progress Bar */}
          <div className="flex items-center gap-0.5 w-full mb-3">
            {finalBreakdown.map((item) => (
              <div
                key={item.label}
                className={cn(
                  item.color,
                  'h-2.5 rounded-sm transition-all cursor-pointer hover:opacity-90',
                  hoveredItem === item.label && 'ring-1 ring-white/30'
                )}
                style={{
                  minWidth: '8px',
                  width: `${item.percent}%`,
                }}
                onMouseEnter={() => setHoveredItem(item.label)}
                onMouseLeave={() => setHoveredItem(null)}
                title={`${item.label}: $${item.value.toLocaleString()}`}
              />
            ))}
          </div>

          {/* Color Legend */}
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
            {finalBreakdown.map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-1.5"
              >
                <div className={cn(item.color, 'w-2.5 h-2.5 rounded-sm flex-shrink-0')} />
                <span className="text-zinc-400">{item.label}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

