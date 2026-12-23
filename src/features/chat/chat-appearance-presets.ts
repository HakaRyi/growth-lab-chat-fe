import type { CSSProperties } from "react";
import type { enChatOps } from "@/src/lib/i18n/chat-ops-messages";
import type {
  ChatBubbleMotion,
  ChatBubbleStyle,
  ChatRoomAppearance,
  ChatWallpaperType,
} from "./types";

export type ChatAppearanceLabelKey = keyof typeof enChatOps;

export interface WallpaperPaletteTokens {
  background: string;
  backgroundSize?: string;
  outgoingBg: string;
  outgoingText: string;
  outgoingBorder: string;
  incomingBg: string;
  incomingText: string;
  incomingBorder: string;
  pillBg: string;
  pillText: string;
  overlayColor: string;
  isDarkSurface: boolean;
}

export interface ChatWallpaperPreset {
  id: string;
  labelKey: ChatAppearanceLabelKey;
  swatch: string;
  accentSwatch: string;
  light: WallpaperPaletteTokens;
  dark: WallpaperPaletteTokens;
}

export const CHAT_WALLPAPER_PRESETS: readonly ChatWallpaperPreset[] = [
  {
    id: "ocean-breeze",
    labelKey: "chat.appearance.preset.oceanBreeze",
    swatch: "linear-gradient(135deg, #e0f2fe 0%, #bae6fd 50%, #dbeafe 100%)",
    accentSwatch: "#0369a1",
    light: {
      background:
        "radial-gradient(circle at 12% 18%, rgba(56, 189, 248, 0.24), transparent 46%), radial-gradient(circle at 88% 82%, rgba(59, 130, 246, 0.22), transparent 48%), linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 52%, #dbeafe 100%)",
      outgoingBg: "linear-gradient(135deg, #0369a1 0%, #1d4ed8 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(3, 105, 161, 0.45)",
      incomingBg: "rgba(255, 255, 255, 0.9)",
      incomingText: "#0f172a",
      incomingBorder: "rgba(148, 163, 184, 0.35)",
      pillBg: "rgba(255, 255, 255, 0.84)",
      pillText: "#0c4a6e",
      overlayColor: "#0f172a",
      isDarkSurface: false,
    },
    dark: {
      background:
        "radial-gradient(circle at 15% 20%, rgba(14, 165, 233, 0.22), transparent 46%), radial-gradient(circle at 85% 80%, rgba(37, 99, 235, 0.24), transparent 50%), linear-gradient(135deg, #082f49 0%, #0f172a 55%, #172554 100%)",
      outgoingBg: "linear-gradient(135deg, #0284c7 0%, #2563eb 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(56, 189, 248, 0.5)",
      incomingBg: "rgba(15, 23, 42, 0.84)",
      incomingText: "#f1f5f9",
      incomingBorder: "rgba(148, 163, 184, 0.24)",
      pillBg: "rgba(15, 23, 42, 0.78)",
      pillText: "#bae6fd",
      overlayColor: "#020617",
      isDarkSurface: true,
    },
  },
  {
    id: "sunset-glow",
    labelKey: "chat.appearance.preset.sunsetGlow",
    swatch: "linear-gradient(135deg, #ffedd5 0%, #fecdd3 55%, #fde68a 100%)",
    accentSwatch: "#c2410c",
    light: {
      background:
        "radial-gradient(circle at 18% 15%, rgba(251, 146, 60, 0.26), transparent 46%), radial-gradient(circle at 84% 78%, rgba(244, 63, 94, 0.2), transparent 50%), linear-gradient(135deg, #fff7ed 0%, #ffedd5 48%, #ffe4e6 100%)",
      outgoingBg: "linear-gradient(135deg, #c2410c 0%, #be123c 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(194, 65, 12, 0.45)",
      incomingBg: "rgba(255, 255, 255, 0.9)",
      incomingText: "#1c1917",
      incomingBorder: "rgba(214, 211, 209, 0.5)",
      pillBg: "rgba(255, 255, 255, 0.86)",
      pillText: "#7c2d12",
      overlayColor: "#1c1917",
      isDarkSurface: false,
    },
    dark: {
      background:
        "radial-gradient(circle at 18% 18%, rgba(234, 88, 12, 0.24), transparent 46%), radial-gradient(circle at 85% 82%, rgba(225, 29, 72, 0.22), transparent 50%), linear-gradient(135deg, #2b1410 0%, #1c1218 52%, #2d1120 100%)",
      outgoingBg: "linear-gradient(135deg, #ea580c 0%, #e11d48 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(251, 146, 60, 0.5)",
      incomingBg: "rgba(28, 25, 23, 0.84)",
      incomingText: "#fafaf9",
      incomingBorder: "rgba(214, 211, 209, 0.2)",
      pillBg: "rgba(28, 25, 23, 0.78)",
      pillText: "#fed7aa",
      overlayColor: "#0c0a09",
      isDarkSurface: true,
    },
  },
  {
    id: "forest-mist",
    labelKey: "chat.appearance.preset.forestMist",
    swatch: "linear-gradient(135deg, #dcfce7 0%, #d1fae5 55%, #ccfbf1 100%)",
    accentSwatch: "#047857",
    light: {
      background:
        "radial-gradient(circle at 15% 22%, rgba(16, 185, 129, 0.22), transparent 46%), radial-gradient(circle at 85% 80%, rgba(20, 184, 166, 0.2), transparent 48%), linear-gradient(135deg, #f0fdf4 0%, #dcfce7 50%, #ccfbf1 100%)",
      outgoingBg: "linear-gradient(135deg, #047857 0%, #0f766e 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(4, 120, 87, 0.45)",
      incomingBg: "rgba(255, 255, 255, 0.9)",
      incomingText: "#052e16",
      incomingBorder: "rgba(134, 239, 172, 0.45)",
      pillBg: "rgba(255, 255, 255, 0.86)",
      pillText: "#065f46",
      overlayColor: "#052e16",
      isDarkSurface: false,
    },
    dark: {
      background:
        "radial-gradient(circle at 15% 20%, rgba(16, 185, 129, 0.2), transparent 46%), radial-gradient(circle at 85% 80%, rgba(13, 148, 136, 0.22), transparent 50%), linear-gradient(135deg, #052e16 0%, #0b1f1a 55%, #042f2e 100%)",
      outgoingBg: "linear-gradient(135deg, #059669 0%, #0d9488 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(52, 211, 153, 0.48)",
      incomingBg: "rgba(6, 30, 24, 0.84)",
      incomingText: "#ecfdf5",
      incomingBorder: "rgba(110, 231, 183, 0.22)",
      pillBg: "rgba(6, 30, 24, 0.78)",
      pillText: "#a7f3d0",
      overlayColor: "#02120b",
      isDarkSurface: true,
    },
  },
  {
    id: "lavender-dusk",
    labelKey: "chat.appearance.preset.lavenderDusk",
    swatch: "linear-gradient(135deg, #ede9fe 0%, #e0e7ff 55%, #f3e8ff 100%)",
    accentSwatch: "#6d28d9",
    light: {
      background:
        "radial-gradient(circle at 20% 20%, rgba(139, 92, 246, 0.22), transparent 46%), radial-gradient(circle at 82% 82%, rgba(99, 102, 241, 0.22), transparent 48%), linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #e0e7ff 100%)",
      outgoingBg: "linear-gradient(135deg, #6d28d9 0%, #4338ca 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(109, 40, 217, 0.45)",
      incomingBg: "rgba(255, 255, 255, 0.9)",
      incomingText: "#1e1b4b",
      incomingBorder: "rgba(196, 181, 253, 0.45)",
      pillBg: "rgba(255, 255, 255, 0.86)",
      pillText: "#4c1d95",
      overlayColor: "#1e1b4b",
      isDarkSurface: false,
    },
    dark: {
      background:
        "radial-gradient(circle at 20% 18%, rgba(124, 58, 237, 0.24), transparent 46%), radial-gradient(circle at 82% 80%, rgba(79, 70, 229, 0.24), transparent 50%), linear-gradient(135deg, #1e1338 0%, #15142b 55%, #1e1b4b 100%)",
      outgoingBg: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(167, 139, 250, 0.48)",
      incomingBg: "rgba(24, 21, 48, 0.84)",
      incomingText: "#f5f3ff",
      incomingBorder: "rgba(167, 139, 250, 0.22)",
      pillBg: "rgba(24, 21, 48, 0.78)",
      pillText: "#ddd6fe",
      overlayColor: "#0c081a",
      isDarkSurface: true,
    },
  },
  {
    id: "sand-minimal",
    labelKey: "chat.appearance.preset.sandMinimal",
    swatch: "linear-gradient(135deg, #f5f5f4 0%, #e7e5e4 55%, #fef3c7 100%)",
    accentSwatch: "#44403c",
    light: {
      background:
        "radial-gradient(circle at 80% 15%, rgba(217, 119, 6, 0.12), transparent 45%), linear-gradient(135deg, #fafaf9 0%, #f5f5f4 55%, #efeae2 100%)",
      outgoingBg: "#292524",
      outgoingText: "#fafaf9",
      outgoingBorder: "rgba(41, 37, 36, 0.5)",
      incomingBg: "rgba(255, 255, 255, 0.92)",
      incomingText: "#1c1917",
      incomingBorder: "rgba(168, 162, 158, 0.4)",
      pillBg: "rgba(255, 255, 255, 0.86)",
      pillText: "#44403c",
      overlayColor: "#1c1917",
      isDarkSurface: false,
    },
    dark: {
      background:
        "radial-gradient(circle at 80% 15%, rgba(217, 119, 6, 0.12), transparent 46%), linear-gradient(135deg, #1c1917 0%, #24201d 55%, #292524 100%)",
      outgoingBg: "#d6d3d1",
      outgoingText: "#1c1917",
      outgoingBorder: "rgba(214, 211, 209, 0.55)",
      incomingBg: "rgba(28, 25, 23, 0.86)",
      incomingText: "#f5f5f4",
      incomingBorder: "rgba(168, 162, 158, 0.24)",
      pillBg: "rgba(28, 25, 23, 0.8)",
      pillText: "#e7e5e4",
      overlayColor: "#0c0a09",
      isDarkSurface: true,
    },
  },
  {
    id: "midnight-aurora",
    labelKey: "chat.appearance.preset.midnightAurora",
    swatch: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #064e3b 100%)",
    accentSwatch: "#0d9488",
    light: {
      background:
        "radial-gradient(circle at 18% 20%, rgba(45, 212, 191, 0.26), transparent 45%), radial-gradient(circle at 82% 28%, rgba(129, 140, 248, 0.28), transparent 48%), linear-gradient(145deg, #0f172a 0%, #1e1b4b 52%, #064e3b 100%)",
      outgoingBg: "linear-gradient(135deg, #0d9488 0%, #0284c7 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(45, 212, 191, 0.5)",
      incomingBg: "rgba(15, 23, 42, 0.82)",
      incomingText: "#f8fafc",
      incomingBorder: "rgba(148, 163, 184, 0.28)",
      pillBg: "rgba(15, 23, 42, 0.78)",
      pillText: "#e2e8f0",
      overlayColor: "#020617",
      isDarkSurface: true,
    },
    dark: {
      background:
        "radial-gradient(circle at 18% 20%, rgba(45, 212, 191, 0.24), transparent 45%), radial-gradient(circle at 82% 28%, rgba(129, 140, 248, 0.26), transparent 48%), linear-gradient(145deg, #090d1a 0%, #131130 52%, #042f2e 100%)",
      outgoingBg: "linear-gradient(135deg, #14b8a6 0%, #0ea5e9 100%)",
      outgoingText: "#042f2e",
      outgoingBorder: "rgba(94, 234, 212, 0.55)",
      incomingBg: "rgba(15, 23, 42, 0.84)",
      incomingText: "#f8fafc",
      incomingBorder: "rgba(148, 163, 184, 0.24)",
      pillBg: "rgba(15, 23, 42, 0.8)",
      pillText: "#cbd5e1",
      overlayColor: "#020617",
      isDarkSurface: true,
    },
  },
  {
    id: "dot-grid",
    labelKey: "chat.appearance.preset.dotGrid",
    swatch:
      "radial-gradient(#94a3b8 1px, transparent 1px), linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
    accentSwatch: "#334155",
    light: {
      background:
        "radial-gradient(rgba(100, 116, 139, 0.26) 1px, transparent 1px), linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)",
      backgroundSize: "18px 18px, 100% 100%",
      outgoingBg: "#1e293b",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(30, 41, 59, 0.5)",
      incomingBg: "rgba(255, 255, 255, 0.94)",
      incomingText: "#0f172a",
      incomingBorder: "rgba(148, 163, 184, 0.35)",
      pillBg: "rgba(255, 255, 255, 0.88)",
      pillText: "#334155",
      overlayColor: "#0f172a",
      isDarkSurface: false,
    },
    dark: {
      background:
        "radial-gradient(rgba(148, 163, 184, 0.2) 1px, transparent 1px), linear-gradient(180deg, #0f172a 0%, #111827 100%)",
      backgroundSize: "18px 18px, 100% 100%",
      outgoingBg: "#e2e8f0",
      outgoingText: "#0f172a",
      outgoingBorder: "rgba(226, 232, 240, 0.55)",
      incomingBg: "rgba(30, 41, 59, 0.88)",
      incomingText: "#f8fafc",
      incomingBorder: "rgba(148, 163, 184, 0.22)",
      pillBg: "rgba(30, 41, 59, 0.82)",
      pillText: "#e2e8f0",
      overlayColor: "#020617",
      isDarkSurface: true,
    },
  },
  {
    id: "rose-quartz",
    labelKey: "chat.appearance.preset.roseQuartz",
    swatch: "linear-gradient(135deg, #ffe4e6 0%, #fce7f3 55%, #fae8ff 100%)",
    accentSwatch: "#be185d",
    light: {
      background:
        "radial-gradient(circle at 16% 20%, rgba(244, 114, 182, 0.22), transparent 46%), radial-gradient(circle at 86% 80%, rgba(232, 121, 249, 0.2), transparent 48%), linear-gradient(135deg, #fff1f2 0%, #fce7f3 52%, #fae8ff 100%)",
      outgoingBg: "linear-gradient(135deg, #be185d 0%, #9d174d 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(190, 24, 93, 0.45)",
      incomingBg: "rgba(255, 255, 255, 0.9)",
      incomingText: "#4c0519",
      incomingBorder: "rgba(249, 168, 212, 0.5)",
      pillBg: "rgba(255, 255, 255, 0.86)",
      pillText: "#831843",
      overlayColor: "#4c0519",
      isDarkSurface: false,
    },
    dark: {
      background:
        "radial-gradient(circle at 16% 20%, rgba(219, 39, 119, 0.22), transparent 46%), radial-gradient(circle at 86% 80%, rgba(192, 38, 211, 0.2), transparent 48%), linear-gradient(135deg, #2b1020 0%, #1f1024 55%, #2d1233 100%)",
      outgoingBg: "linear-gradient(135deg, #db2777 0%, #a21caf 100%)",
      outgoingText: "#ffffff",
      outgoingBorder: "rgba(244, 114, 182, 0.5)",
      incomingBg: "rgba(38, 16, 30, 0.84)",
      incomingText: "#fdf2f8",
      incomingBorder: "rgba(244, 114, 182, 0.22)",
      pillBg: "rgba(38, 16, 30, 0.78)",
      pillText: "#fbcfe8",
      overlayColor: "#14060e",
      isDarkSurface: true,
    },
  },
];

export const CHAT_BUBBLE_STYLE_OPTIONS: readonly {
  value: ChatBubbleStyle;
  labelKey: ChatAppearanceLabelKey;
}[] = [
  { value: "SOLID", labelKey: "chat.appearance.bubbleStyle.solid" },
  { value: "GLASS", labelKey: "chat.appearance.bubbleStyle.glass" },
  { value: "OUTLINE", labelKey: "chat.appearance.bubbleStyle.outline" },
];

export const CHAT_BUBBLE_MOTION_OPTIONS: readonly {
  value: ChatBubbleMotion;
  labelKey: ChatAppearanceLabelKey;
}[] = [
  { value: "SLIDE", labelKey: "chat.appearance.bubbleMotion.slide" },
  { value: "BOUNCE", labelKey: "chat.appearance.bubbleMotion.bounce" },
  { value: "FADE", labelKey: "chat.appearance.bubbleMotion.fade" },
  { value: "NONE", labelKey: "chat.appearance.bubbleMotion.none" },
];

export const CHAT_WALLPAPER_MAX_BYTES = 5 * 1024 * 1024;
export const CHAT_WALLPAPER_ACCEPT =
  ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

const ALLOWED_WALLPAPER_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function createDefaultRoomAppearance(roomId: string): ChatRoomAppearance {
  return {
    roomId,
    wallpaperType: "NONE",
    wallpaperPresetId: null,
    wallpaperAttachmentId: null,
    wallpaperUrl: null,
    derivedAccentColor: null,
    wallpaperIsDark: false,
    wallpaperOverlayOpacity: 0,
    wallpaperBlurPx: 0,
    bubbleStyle: "SOLID",
    bubbleMotion: "SLIDE",
    updatedByAccountId: null,
    updatedAt: null,
  };
}

export function findWallpaperPreset(
  presetId: string | null | undefined,
): ChatWallpaperPreset | null {
  if (!presetId) return null;
  return (
    CHAT_WALLPAPER_PRESETS.find((preset) => preset.id === presetId) ?? null
  );
}

export function validateWallpaperFile(file: File): "type" | "size" | null {
  const lowerName = file.name.toLowerCase();
  const hasAllowedExtension =
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".webp");
  const mime = (file.type || "").split(";")[0].trim().toLowerCase();
  if (!hasAllowedExtension || (mime && !ALLOWED_WALLPAPER_MIMES.has(mime))) {
    return "type";
  }
  if (file.size > CHAT_WALLPAPER_MAX_BYTES) {
    return "size";
  }
  return null;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function rgbToHex(red: number, green: number, blue: number): string {
  const toHex = (channel: number) =>
    clampByte(channel).toString(16).padStart(2, "0");
  return `#${toHex(red)}${toHex(green)}${toHex(blue)}`.toUpperCase();
}

function parseHexColor(
  hex: string | null | undefined,
): [number, number, number] | null {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return null;
  }
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

function relativeLuminance(red: number, green: number, blue: number): number {
  const linearize = (channel: number) => {
    const normalized = channel / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * linearize(red) +
    0.7152 * linearize(green) +
    0.0722 * linearize(blue)
  );
}

function rgbToHsl(
  red: number,
  green: number,
  blue: number,
): [number, number, number] {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  if (max === min) {
    return [0, 0, lightness];
  }
  const delta = max - min;
  const saturation =
    lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue = 0;
  if (max === r) {
    hue = (g - b) / delta + (g < b ? 6 : 0);
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }
  return [hue / 6, saturation, lightness];
}

function hslToRgb(
  hue: number,
  saturation: number,
  lightness: number,
): [number, number, number] {
  if (saturation === 0) {
    const gray = clampByte(lightness * 255);
    return [gray, gray, gray];
  }
  const hueToChannel = (p: number, q: number, tInput: number) => {
    let t = tInput;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q =
    lightness < 0.5
      ? lightness * (1 + saturation)
      : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;
  return [
    clampByte(hueToChannel(p, q, hue + 1 / 3) * 255),
    clampByte(hueToChannel(p, q, hue) * 255),
    clampByte(hueToChannel(p, q, hue - 1 / 3) * 255),
  ];
}

/**
 * Extracts a contrasting accent color and overall brightness from a user-selected wallpaper file
 * right inside the browser (avoiding S3 CORS issues) so chat bubbles adapt automatically.
 */
export async function extractWallpaperColorsFromFile(file: File): Promise<{
  derivedAccentColor: string;
  wallpaperIsDark: boolean;
}> {
  if (typeof window === "undefined") {
    return { derivedAccentColor: "#2563EB", wallpaperIsDark: false };
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not decode image"));
      element.src = objectUrl;
    });

    const sampleSize = 32;
    const canvas = document.createElement("canvas");
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      return { derivedAccentColor: "#2563EB", wallpaperIsDark: false };
    }
    context.drawImage(image, 0, 0, sampleSize, sampleSize);
    const { data: pixels } = context.getImageData(0, 0, sampleSize, sampleSize);

    let luminanceSum = 0;
    let visiblePixelCount = 0;
    let weightedRed = 0;
    let weightedGreen = 0;
    let weightedBlue = 0;
    let weightSum = 0;

    for (let index = 0; index < pixels.length; index += 4) {
      const alpha = pixels[index + 3];
      if (alpha < 128) continue;
      const red = pixels[index];
      const green = pixels[index + 1];
      const blue = pixels[index + 2];
      luminanceSum += relativeLuminance(red, green, blue);
      visiblePixelCount += 1;

      const [, saturation, lightness] = rgbToHsl(red, green, blue);
      const midtoneBoost = 1 - Math.abs(lightness - 0.5) * 1.4;
      const weight = Math.max(0.08, saturation * saturation * Math.max(0.2, midtoneBoost));
      weightedRed += red * weight;
      weightedGreen += green * weight;
      weightedBlue += blue * weight;
      weightSum += weight;
    }

    if (visiblePixelCount === 0 || weightSum === 0) {
      return { derivedAccentColor: "#2563EB", wallpaperIsDark: false };
    }

    const averageLuminance = luminanceSum / visiblePixelCount;
    const wallpaperIsDark = averageLuminance < 0.36;

    const avgRed = weightedRed / weightSum;
    const avgGreen = weightedGreen / weightSum;
    const avgBlue = weightedBlue / weightSum;
    const [hue, rawSaturation] = rgbToHsl(avgRed, avgGreen, avgBlue);

    // Push lightness away from the wallpaper brightness so the outgoing bubble always stands out.
    const tunedSaturation =
      rawSaturation < 0.14 ? 0.12 : Math.min(0.76, Math.max(0.46, rawSaturation));
    const tunedLightness = wallpaperIsDark ? 0.54 : 0.34;
    const [finalRed, finalGreen, finalBlue] = hslToRgb(
      hue,
      tunedSaturation,
      tunedLightness,
    );

    return {
      derivedAccentColor: rgbToHex(finalRed, finalGreen, finalBlue),
      wallpaperIsDark,
    };
  } catch {
    return { derivedAccentColor: "#2563EB", wallpaperIsDark: false };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function resolveRoomAppearanceVars(
  appearance: ChatRoomAppearance | null | undefined,
  isDarkTheme: boolean,
): {
  hasCustomPalette: boolean;
  style: CSSProperties;
  isDarkSurface: boolean;
  overlayColor: string;
} {
  if (!appearance || appearance.wallpaperType === "NONE") {
    return {
      hasCustomPalette: false,
      style: {},
      isDarkSurface: isDarkTheme,
      overlayColor: isDarkTheme ? "#020617" : "#0f172a",
    };
  }

  let palette: WallpaperPaletteTokens | null = null;

  if (appearance.wallpaperType === "PRESET") {
    const preset = findWallpaperPreset(appearance.wallpaperPresetId);
    if (preset) {
      palette = isDarkTheme ? preset.dark : preset.light;
    }
  } else if (appearance.wallpaperType === "CUSTOM") {
    const isDarkSurface = appearance.wallpaperIsDark || isDarkTheme;
    const accentRgb = parseHexColor(appearance.derivedAccentColor) ??
      (isDarkSurface ? [14, 165, 233] : [29, 78, 216]);
    const accentHex = rgbToHex(accentRgb[0], accentRgb[1], accentRgb[2]);
    const accentLuminance = relativeLuminance(
      accentRgb[0],
      accentRgb[1],
      accentRgb[2],
    );
    const outgoingText = accentLuminance > 0.42 ? "#0f172a" : "#ffffff";
    palette = {
      background: "transparent",
      outgoingBg: accentHex,
      outgoingText,
      outgoingBorder: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.55)`,
      incomingBg: isDarkSurface
        ? "rgba(15, 23, 42, 0.84)"
        : "rgba(255, 255, 255, 0.92)",
      incomingText: isDarkSurface ? "#f8fafc" : "#0f172a",
      incomingBorder: isDarkSurface
        ? "rgba(148, 163, 184, 0.28)"
        : "rgba(148, 163, 184, 0.4)",
      pillBg: isDarkSurface
        ? "rgba(15, 23, 42, 0.78)"
        : "rgba(255, 255, 255, 0.88)",
      pillText: isDarkSurface ? "#f1f5f9" : "#1e293b",
      overlayColor: "#020617",
      isDarkSurface,
    };
  }

  if (!palette) {
    return {
      hasCustomPalette: false,
      style: {},
      isDarkSurface: isDarkTheme,
      overlayColor: isDarkTheme ? "#020617" : "#0f172a",
    };
  }

  return {
    hasCustomPalette: true,
    isDarkSurface: palette.isDarkSurface,
    overlayColor: palette.overlayColor,
    style: {
      "--chat-bubble-out-bg": palette.outgoingBg,
      "--chat-bubble-out-text": palette.outgoingText,
      "--chat-bubble-out-border": palette.outgoingBorder,
      "--chat-bubble-in-bg": palette.incomingBg,
      "--chat-bubble-in-text": palette.incomingText,
      "--chat-bubble-in-border": palette.incomingBorder,
      "--chat-pill-bg": palette.pillBg,
      "--chat-pill-text": palette.pillText,
    } as CSSProperties,
  };
}

export function getBubbleAppearanceClasses(
  appearance: ChatRoomAppearance | null | undefined,
  direction: "outgoing" | "incoming",
): string {
  const bubbleStyle: ChatBubbleStyle = appearance?.bubbleStyle ?? "SOLID";
  const bubbleMotion: ChatBubbleMotion = appearance?.bubbleMotion ?? "SLIDE";
  const wallpaperType: ChatWallpaperType = appearance?.wallpaperType ?? "NONE";
  const classes = [
    "chat-bubble-themed",
    direction === "outgoing"
      ? "chat-bubble-themed-out"
      : "chat-bubble-themed-in",
    `chat-bubble-style-${bubbleStyle.toLowerCase()}`,
    `chat-bubble-motion-${bubbleMotion.toLowerCase()}`,
  ];
  if (wallpaperType !== "NONE") {
    classes.push("chat-bubble-has-wallpaper");
  }
  return classes.join(" ");
}
