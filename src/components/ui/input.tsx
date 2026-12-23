import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/src/lib/utils";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "focus-ring h-9 w-full rounded-control border border-default bg-surface px-3 text-sm text-primary placeholder:text-secondary disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "focus-ring min-h-24 w-full resize-y rounded-control border border-default bg-surface px-3 py-2 text-sm text-primary placeholder:text-secondary disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

