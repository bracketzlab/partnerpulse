import * as React from "react";
import { cn } from "@/lib/utils";

function Separator({
  className,
  orientation = "horizontal",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { orientation?: "horizontal" | "vertical" }) {
  return (
    <div
      role="separator"
      className={cn(
        "shrink-0 bg-gradient-to-r from-transparent via-sage-200 to-transparent",
        orientation === "vertical" ? "h-full w-px bg-sage-200 bg-none" : "h-px w-full",
        className,
      )}
      {...props}
    />
  );
}

function Progress({
  value,
  className,
  indicatorClassName,
}: {
  value: number;
  className?: string;
  indicatorClassName?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div className={cn("relative h-2 w-full overflow-hidden rounded-full bg-sage-100", className)}>
      <div
        className={cn(
          "h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-500",
          indicatorClassName,
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export { Separator, Progress };
