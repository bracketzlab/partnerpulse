"use client";

import { useId, useMemo, useState } from "react";

export interface ActivityPoint {
  date: string;
  sent: number;
  replied: number;
}

interface ActivityChartProps {
  data: ActivityPoint[];
  height?: number;
  showLegend?: boolean;
}

const COLORS = {
  sent: {
    top: "#34d399",
    bottom: "#059669",
    solid: "#059669",
  },
  replied: {
    start: "#fbbf24",
    end: "#d97706",
    fill: "#f59e0b",
    solid: "#d97706",
  },
} as const;

function formatCompact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}m`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(value % 1_000 === 0 ? 0 : 1)}k`;
  return String(value);
}

function shortDate(value: string): string {
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function longDate(value: string): string {
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Gives a clean integer axis step with roughly four intervals. */
function niceStep(rawStep: number): number {
  const safe = Math.max(rawStep, 0.0001);
  const magnitude = 10 ** Math.floor(Math.log10(safe));
  const normalized = safe / magnitude;
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  const step = nice * magnitude;
  return step >= 1 ? Math.ceil(step) : 1;
}

/** Monotone cubic interpolation (Fritsch–Carlson) for a smooth, overshoot-free curve. */
function smoothPath(points: Array<{ x: number; y: number }>): string {
  const n = points.length;
  if (n === 0) return "";
  if (n === 1) return `M ${points[0].x} ${points[0].y}`;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = points[i + 1].x - points[i].x || 1;
    m[i] = (points[i + 1].y - points[i].y) / dx[i];
  }
  const t = new Array<number>(n);
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (m[i - 1] * m[i] <= 0) {
      t[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      t[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]);
    }
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < n - 1; i += 1) {
    const h = dx[i] / 3;
    d += ` C ${points[i].x + h} ${points[i].y + t[i] * h}, ${points[i + 1].x - h} ${
      points[i + 1].y - t[i + 1] * h
    }, ${points[i + 1].x} ${points[i + 1].y}`;
  }
  return d;
}

function roundedTopBar(x: number, y: number, width: number, height: number, radius: number): string {
  if (height <= 0) return "";
  const r = Math.max(0, Math.min(radius, height, width / 2));
  const bottom = y + height;
  return `M ${x} ${bottom} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} L ${x + width - r} ${y} Q ${
    x + width
  } ${y} ${x + width} ${y + r} L ${x + width} ${bottom} Z`;
}

function labelIndices(count: number, maxLabels: number): number[] {
  if (count <= 0) return [];
  if (count <= maxLabels) return Array.from({ length: count }, (_, index) => index);
  const step = Math.ceil((count - 1) / (maxLabels - 1));
  const indices: number[] = [];
  for (let index = 0; index < count; index += step) indices.push(index);
  const last = count - 1;
  if (indices[indices.length - 1] !== last) {
    const previous = indices[indices.length - 1];
    if (last - previous < Math.ceil(step / 2)) {
      indices[indices.length - 1] = last;
    } else {
      indices.push(last);
    }
  }
  return indices;
}

/**
 * Outbound performance chart: solid rounded bars for emails sent and a smooth,
 * gradient area line for replies. Both series share one axis and one hover readout.
 */
export function ActivityChart({ data, height = 260, showLegend = true }: ActivityChartProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9]/g, "");
  const [active, setActive] = useState<number | null>(null);

  const geometry = useMemo(() => {
    const W = 820;
    const H = height;
    const padding = { top: 20, right: 16, bottom: 36, left: 44 };
    const innerW = W - padding.left - padding.right;
    const innerH = H - padding.top - padding.bottom;
    const safe =
      data.length > 0 ? data : [{ date: "", sent: 0, replied: 0 }];
    const n = safe.length;
    const maxValue = Math.max(1, ...safe.map((point) => Math.max(point.sent, point.replied)));
    const step = niceStep(maxValue / 4);
    const tickCount = Math.max(1, Math.ceil(maxValue / step));
    const yMax = step * tickCount;
    const slot = innerW / n;
    const barWidth = Math.max(4, Math.min(20, slot * 0.46));

    const xFor = (index: number) => padding.left + slot * (index + 0.5);
    const yFor = (value: number) => padding.top + innerH - (value / yMax) * innerH;

    const sentPoints = safe.map((point, index) => ({ x: xFor(index), y: yFor(point.sent) }));
    const repliedPoints = safe.map((point, index) => ({ x: xFor(index), y: yFor(point.replied) }));
    const repliedLine = smoothPath(repliedPoints);
    const baseline = padding.top + innerH;
    const repliedArea =
      repliedPoints.length > 0
        ? `${repliedLine} L ${repliedPoints[repliedPoints.length - 1].x} ${baseline} L ${repliedPoints[0].x} ${baseline} Z`
        : "";

    const ticks = Array.from({ length: tickCount + 1 }, (_, index) => ({
      value: step * index,
      y: yFor(step * index),
    }));
    const bars = safe.map((point, index) => {
      const y = yFor(point.sent);
      return {
        x: xFor(index) - barWidth / 2,
        y,
        height: Math.max(0, baseline - y),
      };
    });

    return {
      W,
      H,
      padding,
      innerW,
      innerH,
      slot,
      barWidth,
      safe,
      n,
      sentPoints,
      repliedPoints,
      repliedLine,
      repliedArea,
      ticks,
      bars,
      baseline,
      xFor,
      yFor,
      labels: labelIndices(n, 7),
    };
  }, [data, height]);

  const {
    W,
    H,
    padding,
    innerW,
    innerH,
    safe,
    n,
    sentPoints,
    repliedPoints,
    repliedLine,
    repliedArea,
    ticks,
    bars,
    baseline,
    xFor,
    labels,
  } = geometry;

  const activeIndex = active !== null ? Math.min(n - 1, Math.max(0, active)) : null;
  const activePoint = activeIndex !== null ? safe[activeIndex] : null;
  const activeX = activeIndex !== null ? xFor(activeIndex) : null;
  const activeMinY =
    activeIndex !== null
      ? Math.min(sentPoints[activeIndex].y, repliedPoints[activeIndex].y)
      : 0;
  const tooltipBelow = activeMinY < H * 0.42;
  const isFlat = safe.every((point) => point.sent === 0 && point.replied === 0);

  return (
    <div className="relative w-full">
      <div className="overflow-x-auto pb-1 scrollbar-thin">
        <div className="relative min-w-[620px]">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full select-none overflow-visible"
            role="img"
            aria-label="Daily outbound emails sent and replies received"
            onPointerMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              if (!rect.width) return;
              const svgX = ((event.clientX - rect.left) / rect.width) * W;
              const ratio = (svgX - padding.left) / innerW;
              setActive(Math.min(n - 1, Math.max(0, Math.floor(ratio * n))));
            }}
            onPointerDown={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              if (!rect.width) return;
              const svgX = ((event.clientX - rect.left) / rect.width) * W;
              const ratio = (svgX - padding.left) / innerW;
              setActive(Math.min(n - 1, Math.max(0, Math.floor(ratio * n))));
            }}
            onPointerLeave={() => setActive(null)}
          >
            <defs>
              <linearGradient id={`sentBar-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={COLORS.sent.top} />
                <stop offset="100%" stopColor={COLORS.sent.bottom} />
              </linearGradient>
              <linearGradient id={`repliedArea-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={COLORS.replied.fill} stopOpacity="0.22" />
                <stop offset="100%" stopColor={COLORS.replied.fill} stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`repliedStroke-${uid}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={COLORS.replied.start} />
                <stop offset="100%" stopColor={COLORS.replied.end} />
              </linearGradient>
            </defs>

            {/* Horizontal grid + y-axis labels */}
            {ticks.map((tick) => (
              <g key={tick.value}>
                <line
                  x1={padding.left}
                  x2={W - padding.right}
                  y1={tick.y}
                  y2={tick.y}
                  className={tick.value === 0 ? "stroke-sage-200" : "chart-grid-line"}
                  strokeWidth="1"
                />
                <text
                  x={padding.left - 10}
                  y={tick.y + 3.5}
                  textAnchor="end"
                  fill="#7f9f90"
                  fontSize="10"
                  fontWeight="500"
                >
                  {formatCompact(tick.value)}
                </text>
              </g>
            ))}

            {/* X-axis labels */}
            {labels.map((index) => {
              const point = safe[index];
              if (!point.date) return null;
              return (
                <text
                  key={`${point.date}-${index}`}
                  x={xFor(index)}
                  y={H - 12}
                  textAnchor="middle"
                  fill="#7f9f90"
                  fontSize="10"
                  fontWeight="500"
                >
                  {shortDate(point.date)}
                </text>
              );
            })}

            {/* Active column backdrop */}
            {activeX !== null ? (
              <rect
                x={activeX - innerW / n / 2 + 2}
                y={padding.top}
                width={Math.max(4, innerW / n - 4)}
                height={innerH}
                rx="7"
                fill="#059669"
                opacity="0.055"
              />
            ) : null}

            {/* Sent bars */}
            {bars.map((bar, index) => (
              <path
                key={`bar-${safe[index].date}-${index}`}
                d={roundedTopBar(bar.x, bar.y, geometry.barWidth, bar.height, 4)}
                fill={`url(#sentBar-${uid})`}
                opacity={activeIndex === null || activeIndex === index ? 1 : 0.55}
                className="transition-opacity duration-150"
              />
            ))}

            {/* Replies area + line */}
            <path d={repliedArea} fill={`url(#repliedArea-${uid})`} />
            <path
              d={repliedLine}
              fill="none"
              stroke={`url(#repliedStroke-${uid})`}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray="1"
              className="animate-draw-line"
            />
            {/* Keeps a hairline visible when every reply count is zero */}
            {safe.every((point) => point.replied === 0) ? (
              <line
                x1={padding.left}
                x2={W - padding.right}
                y1={baseline}
                y2={baseline}
                stroke={COLORS.replied.solid}
                strokeWidth="2"
                strokeLinecap="round"
                strokeOpacity="0.55"
              />
            ) : null}

            {/* Active guide */}
            {activeX !== null ? (
              <line
                x1={activeX}
                x2={activeX}
                y1={padding.top}
                y2={baseline}
                stroke="#7fae99"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
            ) : null}

            {/* End-point markers */}
            {n > 0 && activeIndex === null ? (
              <>
                <circle
                  cx={sentPoints[n - 1].x}
                  cy={sentPoints[n - 1].y}
                  r="4"
                  fill="#ffffff"
                  stroke={COLORS.sent.solid}
                  strokeWidth="2.4"
                />
                <circle
                  cx={repliedPoints[n - 1].x}
                  cy={repliedPoints[n - 1].y}
                  r="3.6"
                  fill="#ffffff"
                  stroke={COLORS.replied.solid}
                  strokeWidth="2.2"
                />
              </>
            ) : null}

            {/* Active markers */}
            {activeIndex !== null ? (
              <>
                <circle
                  cx={repliedPoints[activeIndex].x}
                  cy={repliedPoints[activeIndex].y}
                  r="5"
                  fill="#ffffff"
                  stroke={COLORS.replied.solid}
                  strokeWidth="2.6"
                />
                <circle
                  cx={sentPoints[activeIndex].x}
                  cy={sentPoints[activeIndex].y}
                  r="5.5"
                  fill="#ffffff"
                  stroke={COLORS.sent.solid}
                  strokeWidth="2.8"
                />
              </>
            ) : null}
          </svg>

          {isFlat ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="rounded-full border border-sage-200/80 bg-white/90 px-3 py-1.5 text-[11px] font-medium text-sage-500 shadow-sm backdrop-blur">
                No outbound activity in this period
              </span>
            </div>
          ) : null}

          {/* Tooltip */}
          {activePoint && activeX !== null && activeIndex !== null ? (
            <div
              className="pointer-events-none absolute z-20 min-w-[152px] rounded-xl border border-sage-200/80 bg-white/95 px-3 py-2.5 shadow-elevated backdrop-blur"
              style={{
                left: `${Math.min(86, Math.max(14, (activeX / W) * 100))}%`,
                top: `${(activeMinY / H) * 100}%`,
                transform: tooltipBelow
                  ? "translate(-50%, 14px)"
                  : "translate(-50%, calc(-100% - 12px))",
              }}
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500">
                {longDate(activePoint.date)}
              </p>
              <div className="mt-2 space-y-1.5">
                <p className="flex items-center justify-between gap-5 text-[11.5px] text-sage-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-1.5 rounded-sm bg-gradient-to-b from-emerald-400 to-emerald-600" />
                    Sent
                  </span>
                  <span className="font-semibold tabular-nums text-navy-950">{activePoint.sent}</span>
                </p>
                <p className="flex items-center justify-between gap-5 text-[11.5px] text-sage-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-amber-500 bg-white" />
                    Replies
                  </span>
                  <span className="font-semibold tabular-nums text-navy-950">{activePoint.replied}</span>
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {showLegend ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sage-600">
            <span className="h-2.5 w-1.5 rounded-sm bg-gradient-to-b from-emerald-400 to-emerald-600" /> Sent
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sage-600">
            <span className="relative flex h-2.5 w-4 items-center">
              <span className="h-[2px] w-full rounded-full bg-amber-500" />
              <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-amber-500 bg-white" />
            </span>
            Replies
          </span>
          <span className="ml-auto hidden text-[10.5px] text-sage-400 sm:block">
            Hover the chart for daily detail
          </span>
        </div>
      ) : null}
    </div>
  );
}
