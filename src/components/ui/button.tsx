import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/src/lib/utils";

export const buttonVariants = cva(
  "focus-ring inline-flex min-h-9 items-center justify-center gap-2 rounded-control px-3 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-brand text-on-brand hover:bg-brand-hover",
        secondary: "border border-default bg-surface text-primary hover:bg-subtle",
        subtle: "text-secondary hover:bg-subtle hover:text-primary",
        danger: "bg-danger text-on-danger hover:opacity-90",
        icon: "size-9 p-0 text-secondary hover:bg-subtle hover:text-primary",
      },
      size: {
        sm: "min-h-8 px-2.5 text-xs",
        md: "min-h-9",
        lg: "min-h-10 px-4",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export function Button({ className, variant, size, loading, children, disabled, ...props }: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

