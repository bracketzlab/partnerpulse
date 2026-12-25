import * as React from "react";
import { cn } from "@/lib/utils";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, ...props }, ref) => (
  <textarea
    className={cn(
      "flex min-h-[84px] w-full rounded-xl border border-sage-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition-all duration-150 placeholder:text-sage-400 hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10 disabled:cursor-not-allowed disabled:border-sage-200 disabled:bg-sage-50 disabled:opacity-60",
      className,
    )}
    ref={ref}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export { Textarea };
