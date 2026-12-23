import { Suspense } from "react";
import { Skeleton } from "@/src/components/ui/skeleton";
import { GlobalChatHub } from "@/src/features/chat/global-chat-hub";

function GlobalChatHubFallback() {
  return (
    <div className="flex h-full w-full flex-col bg-surface">
      <div className="w-full flex-1 bg-surface p-5">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="mt-3 h-10 w-full" />
        <div className="mt-5 space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      </div>
    </div>
  );
}

export default function ChatIndexPage() {
  return (
    <Suspense fallback={<GlobalChatHubFallback />}>
      <GlobalChatHub />
    </Suspense>
  );
}
