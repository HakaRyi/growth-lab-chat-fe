"use client";

import { Lock, Users } from "lucide-react";
import { useState } from "react";
import { cn } from "@/src/lib/utils";

function GroupAvatarInner({
  name,
  avatarUrl,
  archived = false,
  sizeClass = "size-10",
  iconClass = "size-5",
  roundedClass = "rounded-control",
  className,
}: {
  name: string;
  avatarUrl?: string | null;
  archived?: boolean;
  sizeClass?: string;
  iconClass?: string;
  roundedClass?: string;
  className?: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(avatarUrl) && !imageFailed;

  return (
    <span
      title={name}
      aria-label={name}
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden",
        sizeClass,
        roundedClass,
        archived
          ? "bg-subtle text-secondary"
          : "bg-brand-soft text-brand-strong",
        className,
      )}
    >
      {showImage ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={avatarUrl!}
          alt=""
          aria-hidden="true"
          className={cn("size-full object-cover", roundedClass)}
          onError={() => setImageFailed(true)}
        />
      ) : archived ? (
        <Lock className={iconClass} aria-hidden="true" />
      ) : (
        <Users className={iconClass} aria-hidden="true" />
      )}
    </span>
  );
}

export function GroupAvatar(props: {
  name: string;
  avatarUrl?: string | null;
  archived?: boolean;
  sizeClass?: string;
  iconClass?: string;
  roundedClass?: string;
  className?: string;
}) {
  return <GroupAvatarInner key={props.avatarUrl ?? "__none__"} {...props} />;
}
