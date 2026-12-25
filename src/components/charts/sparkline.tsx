import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export type ChartTone = "emerald" | "teal" | "amber" | "sky" | "rose" | "violet" | "sage";

export interface SparklineProps {
  data: number[];
  tone?: ChartTone;
  className?: string;
}

const TONE_HEX: Record<ChartTone, { line: string; fill: string }> = {
  emerald: { line: "#059669", fill: "#10b981" },
  teal: { line: "#0b8a7c", fill: "#14b8a6" },
  amber: { line: "#d97706", fill: "#f59e0b" },
  sky: { line: "#0284c7", fill: "#0ea5e9" },
  rose: { line: "#e11d48", fill: "#f43f5e" },
  violet: { line: "#7c3aed", fill: "#8b5cf6" },
  sage: { line: "#5f8d78", fill: "#83ab97" },
};

/** Lightweight SVG sparkline with a soft gradient wash and end-point marker. */
export function Sparkline({ data, tone = "emerald", className = "h-10 w-24" }: SparklineProps) {
  const width = 112;
  const height = 40;
  const values = data.length > 0 ? data : [0, 0];
  const n = values.length;
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const flat = rawMax === rawMin;
  const range = flat ? 1 : rawMax - rawMin;
  const top = 6;
  const bottom = height - 6;

  const flatY = rawMax === 0 ? bottom : height / 2;
  const points = values.map((value, index) => ({
    x: n <= 1 ? width / 2 : 2 + (index / (n - 1)) * (width - 6),
    y: flat ? flatY : top + (1 - (value - rawMin) / range) * (bottom - top),
  }));

  let line = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const current = points[i];
    const midX = (prev.x + current.x) / 2;
    line += ` C ${midX} ${prev.y}, ${midX} ${current.y}, ${current.x} ${current.y}`;
  }
  const area = `${line} L ${points[n - 1].x} ${height} L ${points[0].x} ${height} Z`;
  const colors = TONE_HEX[tone];
  // Stable id based on geometry and tone; identical sparklines share the same gradient definition.
  const gradientId = `spark-${tone}-${n}-${Math.round(rawMax * 100)}-${Math.round(rawMin * 100)}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={className}
      aria-hidden
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colors.fill} stopOpacity="0.26" />
          <stop offset="100%" stopColor={colors.fill} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={colors.line}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={points[n - 1].x}
        cy={points[n - 1].y}
        r="2.6"
        fill="#ffffff"
        stroke={colors.line}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

type StatCardTone = ChartTone;

export interface StatCardMeter {
  /** 0–100 value used to draw the slim progress rail. */
  value: number;
  tone?: StatCardTone;
}

export interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  icon: React.ReactNode;
  tone?: StatCardTone;
  sparkline?: number[];
  sparkTone?: ChartTone;
  meter?: StatCardMeter;
  href?: string;
  hrefLabel?: string;
  className?: string;
}

const ICON_TONE: Record<StatCardTone, string> = {
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  teal: "bg-teal-50 text-teal-700 ring-teal-100",
  amber: "bg-amber-50 text-amber-700 ring-amber-100",
  sky: "bg-sky-50 text-sky-700 ring-sky-100",
  rose: "bg-rose-50 text-rose-700 ring-rose-100",
  violet: "bg-violet-50 text-violet-700 ring-violet-100",
  sage: "bg-sage-50 text-sage-700 ring-sage-200",
};

const METER_TONE: Record<StatCardTone, string> = {
  emerald: "from-emerald-500 to-teal-400",
  teal: "from-teal-500 to-emerald-400",
  amber: "from-amber-500 to-orange-400",
  sky: "from-sky-500 to-cyan-400",
  rose: "from-rose-500 to-rose-400",
  violet: "from-violet-500 to-purple-400",
  sage: "from-sage-500 to-sage-300",
};

/** KPI card shared by the dashboard and analytics overview. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "emerald",
  sparkline,
  sparkTone,
  meter,
  href,
  hrefLabel,
  className = "",
}: StatCardProps) {
  const meterValue = meter ? Math.max(0, Math.min(100, meter.value)) : 0;
  const meterTone = meter?.tone ?? tone;

  const content = (
    <>
      <span
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-14 h-32 w-32 rounded-full bg-emerald-400/0 blur-2xl transition-colors duration-300 group-hover:bg-emerald-400/10"
      />
      <div className="relative flex items-start justify-between gap-3">
        <p className="min-w-0 truncate text-[10.5px] font-semibold uppercase tracking-[0.15em] text-sage-500">
          {label}
        </p>
        <span
          className={`-mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset transition-transform duration-300 group-hover:scale-105 ${ICON_TONE[tone]}`}
        >
          {icon}
        </span>
      </div>

      <div className="relative mt-2.5 flex items-end justify-between gap-3">
        <p className="min-w-0 text-[32px] font-semibold leading-none tabular-nums tracking-[-0.04em] text-navy-950">
          {value}
        </p>
        {sparkline && sparkline.length > 0 ? (
          <Sparkline data={sparkline} tone={sparkTone ?? tone} className="h-9 w-[76px] shrink-0" />
        ) : null}
      </div>

      {hint ? (
        <p className="relative mt-2.5 text-[11.5px] leading-relaxed text-sage-500">{hint}</p>
      ) : null}

      {meter ? (
        <div className="relative mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-sage-100/80">
          <div
            className={`h-full rounded-full bg-gradient-to-r transition-[width] duration-500 ${METER_TONE[meterTone]}`}
            style={{ width: `${meterValue}%` }}
          />
        </div>
      ) : null}

      {href && hrefLabel ? (
        <span className="relative mt-auto inline-flex items-center gap-1 pt-4 text-[11.5px] font-semibold text-emerald-700 transition-colors group-hover:text-emerald-900">
          {hrefLabel}
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      ) : null}
    </>
  );

  const cardClass = `group relative flex h-full flex-col overflow-hidden rounded-2xl border border-sage-200/80 bg-white p-5 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300/70 hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${className}`;

  if (href) {
    return (
      <Link href={href} className={cardClass}>
        {content}
      </Link>
    );
  }

  return <div className={cardClass}>{content}</div>;
}
