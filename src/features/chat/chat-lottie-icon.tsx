"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentType } from "react";

interface DynamicLottieProps {
  src: string | object;
  loop?: boolean | number;
  autoplay?: boolean;
  className?: string;
}

const LottiePlayer = dynamic(
  () =>
    import("lottie-react").then((mod) => ({
      default: mod.Lottie as unknown as ComponentType<DynamicLottieProps>,
    })),
  { ssr: false },
);

export function ChatLottieIcon({
  animationData,
  className,
  ariaHidden = true,
}: {
  animationData: Record<string, unknown>;
  className?: string;
  ariaHidden?: boolean;
}) {
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <span aria-hidden={ariaHidden} className={className}>
      <LottiePlayer
        src={animationData}
        loop={!reducedMotion}
        autoplay={!reducedMotion}
        className="h-full w-full"
      />
    </span>
  );
}
