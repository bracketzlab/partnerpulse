"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatPercent } from "@/lib/format";

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  emptyLabel?: string;
  className?: string;
}

/** Interactive SVG donut with a center metric and a breakdown legend. */
export function DonutChart({
  segments,
  centerValue,
  centerLabel,
  emptyLabel = "No data yet",
  className,
}: DonutChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  const visible = segments
    .map((segment, index) => ({ segment, index }))
    .filter(({ segment }) => segment.value > 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const gap = total > 0 ? Math.min(2.5, circumference / Math.max(1, visible.length) / 7) : 0;

  let offset = 0;
  const arcs = segments.map((segment, index) => {
    if (segment.value <= 0 || total <= 0) return null;
    const fraction = segment.value / total;
    const length = Math.max(0, fraction * circumference - gap);
    const currentOffset = offset;
    offset += fraction * circumference;
    return { index, segment, length, currentOffset };
  });

  const activeSegment =
    active !== null && segments[active] && segments[active].value > 0 ? segments[active] : null;
  const displayValue = activeSegment ? String(activeSegment.value) : centerValue;
  const displayLabel = activeSegment ? activeSegment.label : centerLabel;

  return (
    <div
      className={cn("flex flex-col items-center gap-4", className)}
    >
      <div className="relative h-[168px] w-[168px] shrink-0">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-3 rounded-full bg-emerald-400/[0.06] blur-2xl"
        />
        <svg
          viewBox="0 0 120 120"
          className="relative h-full w-full"
          role="img"
          aria-label={`${centerLabel}: ${centerValue}`}
        >
          <circle cx="60" cy="60" r={radius} fill="none" stroke="#eef4f1" strokeWidth="11" />
          <g transform="rotate(-90 60 60)">
            {arcs.map((arc) => {
              if (!arc) return null;
              const isActive = active === arc.index;
              const dimmed = active !== null && !isActive;
              return (
                <circle
                  key={arc.segment.label}
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke={arc.segment.color}
                  strokeWidth={isActive ? 14 : 11}
                  strokeDasharray={`${arc.length} ${circumference - arc.length}`}
                  strokeDashoffset={-arc.currentOffset}
                  opacity={dimmed ? 0.28 : 1}
                  className="cursor-pointer transition-[stroke-width,opacity] duration-200"
                  onMouseEnter={() => setActive(arc.index)}
                  onMouseLeave={() => setActive(null)}
                />
              );
            })}
          </g>
          {total === 0 ? (
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="#d2e3da"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
          ) : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="text-[26px] font-semibold leading-none tabular-nums tracking-[-0.04em] text-navy-950">
            {displayValue}
          </span>
          <span className="mt-1.5 max-w-[82px] truncate text-[9px] font-semibold uppercase leading-tight tracking-[0.14em] text-sage-500">
            {displayLabel}
          </span>
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-1">
        {segments.map((segment, index) => {
          const percent = total > 0 ? (segment.value / total) * 100 : 0;
          const isActive = active === index;
          return (
            <li
              key={segment.label}
              className="rounded-xl px-2 py-2 transition-colors duration-200"
              style={isActive ? { backgroundColor: `${segment.color}12` } : undefined}
              onMouseEnter={() => setActive(segment.value > 0 ? index : null)}
              onMouseLeave={() => setActive(null)}
            >
              <div className="flex items-center gap-2.5 text-[12px]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: segment.color, boxShadow: `0 0 0 3px ${segment.color}1f` }}
                />
                <span className="min-w-0 flex-1 truncate font-medium text-sage-700">{segment.label}</span>
                <span className="font-semibold tabular-nums text-navy-950">{segment.value}</span>
                <span className="w-12 text-right text-[10.5px] tabular-nums text-sage-400">
                  {total > 0 ? formatPercent(percent, 0) : emptyLabel}
                </span>
              </div>
              {total > 0 ? (
                <div className="ml-5 mt-1.5 h-1 overflow-hidden rounded-full bg-sage-100/80">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${percent}%`, backgroundColor: segment.color }}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
