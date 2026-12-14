import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

export interface ShapFactorItem {
  key: string;
  label: string;
  impact_pct: number;
  direction: 'up' | 'down' | 'neutral';
  signed_log_delta: number;
}

export function ShapChart({ factors }: { factors: ShapFactorItem[] }) {
  const maxPct = Math.max(...factors.map((f) => f.impact_pct), 30);

  return (
    <div className="space-y-3">
      {factors.map((f, idx) => {
        const widthPct = Math.min(100, Math.max(8, Math.round((f.impact_pct / maxPct) * 100)));
        const isUp = f.direction === 'up';
        const isDown = f.direction === 'down';
        const barGradient = isUp
          ? 'bg-gradient-to-l from-emerald-500 to-teal-500'
          : isDown
            ? 'bg-gradient-to-l from-amber-500 to-orange-500'
            : 'bg-gradient-to-l from-teal-500 to-sky-500';
        const pillCls = isUp
          ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-400'
          : isDown
            ? 'bg-amber-500/12 border-amber-500/30 text-amber-400'
            : 'bg-teal-500/12 border-teal-500/30 text-teal-400';

        return (
          <div key={f.key} className="p-2.5 rounded-xl elevated-box space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-5 h-5 rounded-md bg-teal-500/12 border border-teal-500/30 text-teal-400 font-mono font-extrabold text-[10px] flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="font-bold truncate">{f.label}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-0.5 ${pillCls}`}>
                  {isUp && <ArrowUpRight className="w-3 h-3" />}
                  {isDown && <ArrowDownRight className="w-3 h-3" />}
                  {!isUp && !isDown && <Minus className="w-3 h-3" />}
                  <span>{isUp ? 'رافع' : isDown ? 'خافض' : 'متوازن'}</span>
                </span>
                <span className="font-extrabold tabular-nums text-teal-400 min-w-[34px] text-left">
                  {f.impact_pct}%
                </span>
              </div>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-500/20 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${barGradient}`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
