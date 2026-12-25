import { ArrowDownRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";

export interface FunnelStage {
  label: string;
  value: number;
  /** Tailwind gradient classes for the bar fill. */
  gradient?: string;
  /** Tailwind classes for the stage index chip. */
  chip?: string;
}

interface FunnelChartProps {
  stages: FunnelStage[];
  className?: string;
  /** Whether to show the step-over-step conversion chip. */
  showConversion?: boolean;
}

const DEFAULT_GRADIENTS = [
  "bg-gradient-to-r from-sage-500 to-sage-300",
  "bg-gradient-to-r from-teal-600 to-teal-400",
  "bg-gradient-to-r from-emerald-600 to-emerald-400",
  "bg-gradient-to-r from-emerald-600 to-teal-400",
  "bg-gradient-to-r from-emerald-500 to-teal-400",
  "bg-gradient-to-r from-teal-500 to-emerald-400",
  "bg-gradient-to-r from-amber-500 to-amber-300",
];

const DEFAULT_CHIPS = [
  "bg-sage-100 text-sage-700",
  "bg-teal-50 text-teal-700",
  "bg-emerald-50 text-emerald-700",
  "bg-emerald-50 text-emerald-700",
  "bg-emerald-50 text-emerald-700",
  "bg-teal-50 text-teal-700",
  "bg-amber-50 text-amber-700",
];

function conversionTone(conversion: number): string {
  if (conversion >= 75) return "bg-emerald-50 text-emerald-700 ring-emerald-200/70";
  if (conversion >= 35) return "bg-teal-50 text-teal-700 ring-teal-200/70";
  return "bg-amber-50 text-amber-700 ring-amber-200/70";
}

/** Horizontal pipeline funnel with step-over-step conversion pills. */
export function FunnelChart({ stages, className, showConversion = true }: FunnelChartProps) {
  const max = Math.max(1, ...stages.map((stage) => stage.value));

  return (
    <ol className={cn("space-y-3", className)}>
      {stages.map((stage, index) => {
        const previous = index > 0 ? stages[index - 1].value : null;
        const conversion =
          previous !== null && previous > 0 ? Math.round((stage.value / previous) * 100) : null;
        const width = stage.value > 0 ? Math.max(3, (stage.value / max) * 100) : 0;

        return (
          <li key={stage.label} className="group">
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2.5 text-[12.5px] font-semibold text-navy-900">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[9.5px] font-bold tabular-nums ring-1 ring-inset ring-black/[0.03]",
                    stage.chip ?? DEFAULT_CHIPS[index % DEFAULT_CHIPS.length],
                  )}
                >
                  {index + 1}
                </span>
                <span className="truncate">{stage.label}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {showConversion && conversion !== null ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[9.5px] font-semibold tabular-nums ring-1 ring-inset",
                      conversionTone(conversion),
                    )}
                  >
                    <ArrowDownRight className="h-2.5 w-2.5" aria-hidden />
                    {conversion}%
                  </span>
                ) : null}
                <span className="min-w-[2ch] text-right text-[13px] font-semibold tabular-nums tracking-[-0.015em] text-navy-950">
                  {formatNumber(stage.value)}
                </span>
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sage-100/70 ring-1 ring-inset ring-sage-200/40">
              <div
                className={cn(
                  "h-full origin-left rounded-full transition-[width,filter] duration-500 group-hover:brightness-105",
                  stage.gradient ?? DEFAULT_GRADIENTS[index % DEFAULT_GRADIENTS.length],
                )}
                style={{ width: `${width}%` }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
