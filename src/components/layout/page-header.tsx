import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <span className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.14)]" aria-hidden />
            {eyebrow}
          </span>
        ) : null}
        <h1 className="text-[27px] font-semibold leading-tight tracking-[-0.03em] text-navy-950 sm:text-[33px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-sage-600">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-sage-300/80 bg-white/80 px-6 py-14 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ${className}`}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-16 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full bg-emerald-400/10 blur-3xl"
      />
      {icon ? (
        <div className="relative mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-sage-100 text-emerald-700 ring-1 ring-emerald-200/60">
          {icon}
        </div>
      ) : null}
      <h3 className="relative text-[15px] font-semibold tracking-[-0.01em] text-navy-950">{title}</h3>
      {description ? (
        <div className="relative mt-1.5 max-w-md text-sm leading-relaxed text-sage-600">{description}</div>
      ) : null}
      {action ? <div className="relative mt-4">{action}</div> : null}
    </div>
  );
}
