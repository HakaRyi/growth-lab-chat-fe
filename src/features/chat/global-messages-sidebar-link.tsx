"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/src/components/ui/tooltip";
import { cn } from "@/src/lib/utils";
import { useGlobalChatUnreadSummary } from "./use-global-chat-hub";

export function GlobalMessagesSidebarLink({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "";
  const { t } = useI18n();
  const { totalUnread } = useGlobalChatUnreadSummary();

  const active =
    pathname === "/chat" ||
    pathname.startsWith("/chat/") ||
    pathname === "/channels" ||
    pathname.startsWith("/channels/");

  const label = t("nav.messages");
  const ariaLabel =
    totalUnread > 0
      ? `${label}, ${totalUnread} ${t("chat.hub.unreadSummary")}`
      : label;

  const linkNode = (
    <Link
      href="/chat"
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={ariaLabel}
      className={cn(
        "focus-ring relative mt-1 flex min-h-10 items-center gap-3 rounded-control px-3 text-sm font-semibold text-secondary transition-colors hover:bg-subtle hover:text-primary",
        active && "bg-brand-soft text-brand-strong",
        collapsed && "lg:justify-center lg:px-0",
      )}
    >
      {active && !collapsed ? (
        <span
          aria-hidden="true"
          className="absolute left-0 h-5 w-0.5 rounded-full bg-brand"
        />
      ) : null}
      <MessageSquare className="size-[18px] shrink-0" aria-hidden="true" />
      <span className={cn("min-w-0 flex-1 truncate", collapsed && "lg:hidden")}>
        {label}
      </span>
      {totalUnread > 0 ? (
        <>
          <span
            aria-hidden="true"
            className={cn(
              "shrink-0 rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold leading-none text-on-brand",
              collapsed && "lg:hidden",
            )}
          >
            {totalUnread > 99 ? "99+" : totalUnread}
          </span>
          {collapsed ? (
            <span
              aria-hidden="true"
              className="hidden size-2 rounded-full bg-brand ring-2 ring-surface lg:absolute lg:right-2 lg:top-2 lg:block"
            />
          ) : null}
        </>
      ) : null}
    </Link>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
        <TooltipContent side="right">
          {totalUnread > 0 ? `${label} (${totalUnread})` : label}
        </TooltipContent>
      </Tooltip>
    );
  }

  return linkNode;
}
