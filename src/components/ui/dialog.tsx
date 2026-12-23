"use client";

import { useI18n } from "@/src/components/providers/i18n-provider";
import { cn } from "@/src/lib/utils";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;

export function DialogContent({
  className,
  children,
  dismissOnInteractOutside = true,
  onInteractOutside,
  ...props
}: DialogPrimitive.DialogContentProps & { dismissOnInteractOutside?: boolean }) {
  const { t } = useI18n();
  const overlay = <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay pointer-events-auto data-[state=open]:animate-in motion-reduce:animate-none" />;
  return (
    <DialogPrimitive.Portal>
      {dismissOnInteractOutside ? <DialogPrimitive.Close asChild>{overlay}</DialogPrimitive.Close> : overlay}
      <DialogPrimitive.Content
        className={cn(
          "fixed left-1/2 top-1/2 z-50 w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-modal border border-default bg-surface p-6 shadow-elevated focus:outline-none",
          className,
        )}
        {...props}
        onInteractOutside={(event) => {
          if (!dismissOnInteractOutside) event.preventDefault();
          onInteractOutside?.(event);
        }}
      >
        {children}
        <DialogPrimitive.Close
          className="focus-ring absolute right-3 top-3 rounded-control p-2 text-secondary hover:bg-subtle hover:text-primary"
          aria-label={t("common.close")}
        >
          <X className="size-4" aria-hidden="true" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogTitle({
  className,
  ...props
}: DialogPrimitive.DialogTitleProps) {
  return (
    <DialogPrimitive.Title
      className={cn("pr-8 text-lg font-semibold text-primary", className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: DialogPrimitive.DialogDescriptionProps) {
  return (
    <DialogPrimitive.Description
      className={cn("mt-2 text-sm leading-6 text-secondary", className)}
      {...props}
    />
  );
}
