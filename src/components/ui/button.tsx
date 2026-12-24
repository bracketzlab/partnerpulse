import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold tracking-[-0.01em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none active:translate-y-px [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-[0_1px_2px_rgba(5,46,38,0.25),0_10px_22px_-10px_rgba(16,185,129,0.65),inset_0_1px_0_rgba(255,255,255,0.22)] hover:from-emerald-400 hover:to-emerald-600 hover:shadow-[0_2px_4px_rgba(5,46,38,0.2),0_14px_28px_-10px_rgba(16,185,129,0.7),inset_0_1px_0_rgba(255,255,255,0.26)]",
        destructive:
          "bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_1px_2px_rgba(80,10,25,0.2),0_10px_22px_-10px_rgba(225,29,72,0.55),inset_0_1px_0_rgba(255,255,255,0.18)] hover:from-rose-400 hover:to-rose-600",
        outline:
          "border border-slate-200 bg-white text-navy-800 shadow-sm hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-900",
        secondary: "bg-navy-50 text-navy-800 hover:bg-navy-100",
        ghost: "text-slate-600 hover:bg-slate-100/80 hover:text-navy-900",
        dark: "bg-navy-950 text-white shadow-sm hover:bg-navy-900",
        link: "text-emerald-700 underline-offset-4 hover:text-emerald-900 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-lg px-3 text-[13px]",
        lg: "h-11 rounded-xl px-6 text-sm",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
