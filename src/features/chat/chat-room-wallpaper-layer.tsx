"use client";

import {
  findWallpaperPreset,
  resolveRoomAppearanceVars,
} from "./chat-appearance-presets";
import type { ChatRoomAppearance } from "./types";

export function ChatRoomWallpaperLayer({
  appearance,
  isDarkTheme,
  previewImageUrl,
}: {
  appearance: ChatRoomAppearance | null | undefined;
  isDarkTheme: boolean;
  previewImageUrl?: string | null;
}) {
  if (!appearance || appearance.wallpaperType === "NONE") {
    return null;
  }

  const { overlayColor } = resolveRoomAppearanceVars(appearance, isDarkTheme);
  const blurPx = Math.max(0, Math.min(20, appearance.wallpaperBlurPx || 0));
  const overlayOpacity =
    Math.max(0, Math.min(80, appearance.wallpaperOverlayOpacity || 0)) / 100;

  let backgroundStyle: React.CSSProperties | null = null;
  if (appearance.wallpaperType === "PRESET") {
    const preset = findWallpaperPreset(appearance.wallpaperPresetId);
    if (!preset) return null;
    const tokens = isDarkTheme ? preset.dark : preset.light;
    backgroundStyle = {
      backgroundImage: tokens.background,
      backgroundSize: tokens.backgroundSize ?? "cover",
      backgroundPosition: "center",
    };
  } else if (appearance.wallpaperType === "CUSTOM") {
    const imageUrl = previewImageUrl ?? appearance.wallpaperUrl;
    if (!imageUrl) return null;
    backgroundStyle = {
      backgroundImage: `url("${imageUrl.replace(/"/g, '\\"')}")`,
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundRepeat: "no-repeat",
    };
  }

  if (!backgroundStyle) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div
        className="absolute inset-0 transition-[filter,transform] duration-200"
        style={{
          ...backgroundStyle,
          filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
          transform: blurPx > 0 ? "scale(1.06)" : undefined,
        }}
      />
      {overlayOpacity > 0 ? (
        <div
          className="absolute inset-0 transition-opacity duration-200"
          style={{
            backgroundColor: overlayColor,
            opacity: overlayOpacity,
          }}
        />
      ) : null}
    </div>
  );
}
