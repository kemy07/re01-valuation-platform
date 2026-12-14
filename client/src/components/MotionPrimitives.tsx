import React, { useEffect, useRef, useState } from 'react';

/**
 * Smooth 60fps requestAnimationFrame counter for KPI numbers and valuation prices.
 * Respects reduced-motion preferences and isolates LTR numeric rendering in RTL layouts.
 */
interface AnimatedNumberProps {
  value: number;
  duration?: number;
  format?: (n: number) => string;
  className?: string;
}

export function AnimatedNumber({
  value,
  duration = 560,
  format = (n) => Math.round(n).toLocaleString('ar-EG'),
  className = '',
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState<number>(value);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = Number.isFinite(value) ? value : 0;
    if (Math.abs(endVal - startVal) < 0.0001) {
      setDisplay(endVal);
      return;
    }

    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      prevRef.current = endVal;
      setDisplay(endVal);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTs) / duration);
      // Cubic ease-out spring curve
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startVal + (endVal - startVal) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
        setDisplay(endVal);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  return <span className={`tabular-nums ${className}`}>{format(display)}</span>;
}

/**
 * Animated circular SVG progress gauge for Confidence Score / Homogeneity Score.
 */
interface ConfidenceRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function ConfidenceRing({ score, size = 76, strokeWidth = 6, label = 'درجة الثقة' }: ConfidenceRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);
  const strokeColor = clamped >= 80 ? '#10b981' : clamped >= 65 ? '#d4a853' : '#f43f5e';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="opacity-15"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="text-sm font-extrabold tabular-nums bidi-ltr" style={{ color: strokeColor }}>
          {clamped}%
        </span>
        {label && <span className="text-[8.5px] font-bold text-[var(--text-muted)] mt-0.5">{label}</span>}
      </div>
    </div>
  );
}

/**
 * Smooth stage entrance wrapper keyed by active route/tab/step.
 */
export function StageTransition({
  stageKey,
  className = '',
  children,
}: {
  stageKey: string | number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div key={stageKey} className={`anim-stage-enter ${className}`}>
      {children}
    </div>
  );
}
