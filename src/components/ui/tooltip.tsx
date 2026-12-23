"use client";

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "@/src/lib/utils";

export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent({ className, sideOffset = 6, ...props }: TooltipPrimitive.TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content sideOffset={sideOffset} className={cn("z-[80] max-w-64 rounded-control bg-tooltip px-2.5 py-1.5 text-xs text-tooltip-foreground shadow-elevated", className)} {...props} />
    </TooltipPrimitive.Portal>
  );
}

