import type { LucideIcon } from "lucide-react";

export function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center rounded-card border border-dashed border-default bg-subtle/50 p-6 text-center">
      <span className="mb-3 rounded-full bg-surface p-3 text-secondary"><Icon className="size-5" aria-hidden="true" /></span>
      <h3 className="font-semibold text-primary">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-secondary">{description}</p>
    </div>
  );
}

