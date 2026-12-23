"use client";

import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import { cn } from "@/src/lib/utils";

export const DropdownMenu = DropdownPrimitive.Root;
export const DropdownMenuTrigger = DropdownPrimitive.Trigger;

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: DropdownPrimitive.DropdownMenuContentProps) {
  return (
    <DropdownPrimitive.Portal>
      <DropdownPrimitive.Content
        sideOffset={sideOffset}
        className={cn("z-50 min-w-44 rounded-card border border-default bg-surface p-1 shadow-elevated", className)}
        {...props}
      />
    </DropdownPrimitive.Portal>
  );
}

export function DropdownMenuItem({ className, ...props }: DropdownPrimitive.DropdownMenuItemProps) {
  return (
    <DropdownPrimitive.Item
      className={cn("focus-ring flex min-h-9 cursor-default select-none items-center gap-2 rounded-control px-2.5 text-sm text-primary outline-none data-[highlighted]:bg-subtle data-[disabled]:opacity-50", className)}
      {...props}
    />
  );
}

export function DropdownMenuRadioItem({ className, children, ...props }: DropdownPrimitive.DropdownMenuRadioItemProps) {
  return (
    <DropdownPrimitive.RadioItem
      className={cn("focus-ring relative flex min-h-9 cursor-default select-none items-center rounded-control py-1 pl-8 pr-2.5 text-sm text-primary outline-none data-[highlighted]:bg-subtle", className)}
      {...props}
    >
      <span className="absolute left-2.5"><DropdownPrimitive.ItemIndicator><Check className="size-4" /></DropdownPrimitive.ItemIndicator></span>
      {children}
    </DropdownPrimitive.RadioItem>
  );
}

export const DropdownMenuRadioGroup = DropdownPrimitive.RadioGroup;
export const DropdownMenuSeparator = ({ className, ...props }: DropdownPrimitive.DropdownMenuSeparatorProps) => (
  <DropdownPrimitive.Separator className={cn("my-1 h-px bg-border", className)} {...props} />
);

