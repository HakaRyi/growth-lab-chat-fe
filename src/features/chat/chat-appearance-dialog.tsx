"use client";

import * as Dialog from "@radix-ui/react-dialog";
import {
  Check,
  ImagePlus,
  Loader2,
  Palette,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import {
  CHAT_BUBBLE_MOTION_OPTIONS,
  CHAT_BUBBLE_STYLE_OPTIONS,
  CHAT_WALLPAPER_ACCEPT,
  CHAT_WALLPAPER_PRESETS,
  createDefaultRoomAppearance,
  extractWallpaperColorsFromFile,
  getBubbleAppearanceClasses,
  resolveRoomAppearanceVars,
  validateWallpaperFile,
} from "./chat-appearance-presets";
import { chatRoomAppearanceApi } from "./chat-appearance-service";
import { uploadChatAttachment } from "./chat-media-upload";
import { ChatRoomWallpaperLayer } from "./chat-room-wallpaper-layer";
import type {
  ChatBubbleMotion,
  ChatBubbleStyle,
  ChatRoomAppearance,
  UpdateChatRoomAppearancePayload,
} from "./types";

export function ChatAppearanceDialog({
  open,
  roomId,
  currentAppearance,
  isDarkTheme,
  disabled = false,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  roomId: string;
  currentAppearance: ChatRoomAppearance | null;
  isDarkTheme: boolean;
  disabled?: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (nextAppearance: ChatRoomAppearance) => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {open ? (
        <ChatAppearanceDialogBody
          key={`${roomId}:${currentAppearance?.updatedAt ?? "default"}`}
          roomId={roomId}
          currentAppearance={currentAppearance}
          isDarkTheme={isDarkTheme}
          disabled={disabled}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog.Root>
  );
}

function ChatAppearanceDialogBody({
  roomId,
  currentAppearance,
  isDarkTheme,
  disabled = false,
  onOpenChange,
  onSaved,
}: {
  roomId: string;
  currentAppearance: ChatRoomAppearance | null;
  isDarkTheme: boolean;
  disabled?: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (nextAppearance: ChatRoomAppearance) => void;
}) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState<ChatRoomAppearance>(() =>
    currentAppearance ?? createDefaultRoomAppearance(roomId),
  );
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(
    null,
  );
  const [previewMotionKey, setPreviewMotionKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  const appearanceVars = useMemo(
    () => resolveRoomAppearanceVars(draft, isDarkTheme),
    [draft, isDarkTheme],
  );

  const hasCustomWallpaper = draft.wallpaperType !== "NONE";
  const isBusy = saving || resetting;

  function clearPendingFile() {
    setPendingFile(null);
    setPendingPreviewUrl((previousUrl) => {
      if (previousUrl) URL.revokeObjectURL(previousUrl);
      return null;
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleSelectDefault() {
    clearPendingFile();
    setErrorMessage(null);
    setDraft((previous) => ({
      ...previous,
      wallpaperType: "NONE",
      wallpaperPresetId: null,
      wallpaperAttachmentId: null,
      wallpaperUrl: null,
      derivedAccentColor: null,
      wallpaperIsDark: false,
      wallpaperOverlayOpacity: 0,
      wallpaperBlurPx: 0,
    }));
  }

  function handleSelectPreset(presetId: string) {
    clearPendingFile();
    setErrorMessage(null);
    setDraft((previous) => ({
      ...previous,
      wallpaperType: "PRESET",
      wallpaperPresetId: presetId,
      wallpaperAttachmentId: null,
      wallpaperUrl: null,
      derivedAccentColor: null,
      wallpaperIsDark: false,
      wallpaperOverlayOpacity: 0,
      wallpaperBlurPx: 0,
    }));
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) return;

    const validationError = validateWallpaperFile(selectedFile);
    if (validationError === "type") {
      setErrorMessage(t("chat.appearance.errorInvalidType"));
      event.target.value = "";
      return;
    }
    if (validationError === "size") {
      setErrorMessage(t("chat.appearance.errorFileTooLarge"));
      event.target.value = "";
      return;
    }

    setErrorMessage(null);
    const nextPreviewUrl = URL.createObjectURL(selectedFile);
    setPendingPreviewUrl((previousUrl) => {
      if (previousUrl) URL.revokeObjectURL(previousUrl);
      return nextPreviewUrl;
    });
    setPendingFile(selectedFile);

    const extracted = await extractWallpaperColorsFromFile(selectedFile);
    setDraft((previous) => ({
      ...previous,
      wallpaperType: "CUSTOM",
      wallpaperPresetId: null,
      derivedAccentColor: extracted.derivedAccentColor,
      wallpaperIsDark: extracted.wallpaperIsDark,
      wallpaperOverlayOpacity: 0,
      wallpaperBlurPx: 0,
    }));
  }

  async function handleSave() {
    if (disabled || isBusy) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      let attachmentId = draft.wallpaperAttachmentId;
      if (draft.wallpaperType === "CUSTOM" && pendingFile) {
        const uploaded = await uploadChatAttachment(roomId, pendingFile);
        attachmentId = uploaded.attachmentId;
      }

      if (draft.wallpaperType === "CUSTOM" && !attachmentId) {
        setErrorMessage(t("chat.appearance.errorMissingImage"));
        setSaving(false);
        return;
      }

      const payload: UpdateChatRoomAppearancePayload = {
        wallpaperType: draft.wallpaperType,
        wallpaperPresetId:
          draft.wallpaperType === "PRESET" ? draft.wallpaperPresetId : null,
        wallpaperAttachmentId:
          draft.wallpaperType === "CUSTOM" ? attachmentId : null,
        derivedAccentColor:
          draft.wallpaperType === "CUSTOM" ? draft.derivedAccentColor : null,
        wallpaperIsDark:
          draft.wallpaperType === "CUSTOM" ? draft.wallpaperIsDark : false,
        wallpaperOverlayOpacity: 0,
        wallpaperBlurPx: 0,
        bubbleStyle: draft.bubbleStyle,
        bubbleMotion: draft.bubbleMotion,
      };

      const savedAppearance = await chatRoomAppearanceApi.updateRoomAppearance(
        roomId,
        payload,
      );
      clearPendingFile();
      onSaved(savedAppearance);
      onOpenChange(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : t("chat.appearance.saveError"),
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    if (disabled || isBusy) return;
    setResetting(true);
    setErrorMessage(null);
    try {
      const resetAppearance =
        await chatRoomAppearanceApi.resetRoomAppearance(roomId);
      clearPendingFile();
      onSaved(resetAppearance);
      onOpenChange(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : t("chat.appearance.resetError"),
      );
    } finally {
      setResetting(false);
    }
  }

  const incomingPreviewClasses = cn(
    "max-w-[82%] rounded-2xl rounded-tl-sm border border-default bg-surface px-3.5 py-2 text-xs leading-relaxed text-primary shadow-card",
    getBubbleAppearanceClasses(draft, "incoming"),
  );
  const outgoingPreviewClasses = cn(
    "max-w-[82%] rounded-2xl rounded-tr-sm bg-brand px-3.5 py-2 text-xs leading-relaxed text-on-brand shadow-card",
    getBubbleAppearanceClasses(draft, "outgoing"),
  );

  return (
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[min(94vw,46rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-default bg-surface shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-3 border-b border-default px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="flex items-center gap-2 text-base font-semibold text-primary">
                <Palette className="size-4 text-brand" aria-hidden="true" />
                {t("chat.appearance.dialogTitle")}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs leading-relaxed text-secondary">
                {t("chat.appearance.dialogDescription")}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t("chat.drawer.close")}
                className="focus-ring rounded-control p-1.5 text-secondary transition-colors hover:bg-subtle hover:text-primary"
              >
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-[1.05fr_1fr]">
            {/* Live preview */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-primary">
                  {t("chat.appearance.previewLabel")}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewMotionKey((value) => value + 1)}
                  className="focus-ring inline-flex items-center gap-1 rounded-control px-2 py-1 text-[11px] font-medium text-brand-strong transition-colors hover:bg-brand-soft/60"
                >
                  <Play className="size-3" aria-hidden="true" />
                  {t("chat.appearance.replayMotion")}
                </button>
              </div>
              <div
                style={appearanceVars.style}
                className={cn(
                  "relative flex min-h-60 flex-1 flex-col justify-center overflow-hidden rounded-xl border border-default bg-canvas p-4",
                  hasCustomWallpaper && "chat-room-has-wallpaper",
                )}
              >
                <ChatRoomWallpaperLayer
                  appearance={draft}
                  isDarkTheme={isDarkTheme}
                  previewImageUrl={pendingPreviewUrl}
                />
                <div
                  key={previewMotionKey}
                  className="relative z-10 flex flex-col gap-2.5"
                >
                  <div className="flex justify-center">
                    <span className="chat-appearance-pill rounded-full border border-default bg-subtle px-2.5 py-0.5 text-[10px] font-medium text-secondary">
                      {t("chat.appearance.previewToday")}
                    </span>
                  </div>
                  <div className="flex justify-start">
                    <div className={incomingPreviewClasses}>
                      {t("chat.appearance.previewIncoming")}
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <div className={outgoingPreviewClasses}>
                      {t("chat.appearance.previewOutgoing")}
                    </div>
                  </div>
                </div>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-secondary">
                <Sparkles className="size-3 shrink-0 text-brand" aria-hidden="true" />
                {t("chat.appearance.autoContrastHint")}
              </p>
            </div>

            {/* Controls */}
            <div className="flex flex-col gap-4">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-primary">
                    {t("chat.appearance.wallpaperSection")}
                  </span>
                  <button
                    type="button"
                    disabled={disabled || isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-control border border-default bg-subtle px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-canvas disabled:opacity-50"
                  >
                    <ImagePlus className="size-3.5 text-brand" aria-hidden="true" />
                    {t("chat.appearance.uploadButton")}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={CHAT_WALLPAPER_ACCEPT}
                    onChange={(event) => void handleFileChange(event)}
                    className="hidden"
                  />
                </div>

                <div className="grid grid-cols-5 gap-2">
                  <button
                    type="button"
                    disabled={disabled || isBusy}
                    onClick={handleSelectDefault}
                    title={t("chat.appearance.preset.default")}
                    className={cn(
                      "focus-ring relative flex h-11 items-center justify-center rounded-lg border bg-canvas text-[10px] font-medium text-secondary transition-all",
                      draft.wallpaperType === "NONE"
                        ? "border-brand ring-2 ring-brand/40"
                        : "border-default hover:border-brand/50",
                    )}
                  >
                    <span>{t("chat.appearance.preset.default")}</span>
                  </button>

                  {CHAT_WALLPAPER_PRESETS.map((preset) => {
                    const isSelected =
                      draft.wallpaperType === "PRESET" &&
                      draft.wallpaperPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={disabled || isBusy}
                        onClick={() => handleSelectPreset(preset.id)}
                        title={t(preset.labelKey)}
                        aria-label={t(preset.labelKey)}
                        style={{
                          backgroundImage: preset.swatch,
                          backgroundSize:
                            preset.id === "dot-grid"
                              ? "8px 8px, 100% 100%"
                              : "cover",
                        }}
                        className={cn(
                          "focus-ring relative h-11 rounded-lg border transition-all",
                          isSelected
                            ? "border-brand ring-2 ring-brand/40"
                            : "border-default hover:scale-[1.03]",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: preset.accentSwatch }}
                          className="absolute right-1 bottom-1 size-2.5 rounded-full border border-white/80 shadow-xs"
                        />
                        {isSelected ? (
                          <span className="absolute inset-0 grid place-items-center rounded-lg bg-black/15">
                            <Check className="size-4 text-white drop-shadow" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}

                  {draft.wallpaperType === "CUSTOM" &&
                  (pendingPreviewUrl || draft.wallpaperUrl) ? (
                    <div
                      style={{
                        backgroundImage: `url("${(pendingPreviewUrl ?? draft.wallpaperUrl ?? "").replace(/"/g, '\\"')}")`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                      title={t("chat.appearance.customWallpaperLabel")}
                      className="relative h-11 rounded-lg border border-brand ring-2 ring-brand/40"
                    >
                      {draft.derivedAccentColor ? (
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: draft.derivedAccentColor }}
                          className="absolute right-1 bottom-1 size-2.5 rounded-full border border-white/85 shadow-xs"
                        />
                      ) : null}
                      <span className="absolute inset-0 grid place-items-center rounded-lg bg-black/20">
                        <Check className="size-4 text-white drop-shadow" />
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-primary">
                  {t("chat.appearance.bubbleStyleSection")}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {CHAT_BUBBLE_STYLE_OPTIONS.map((option) => {
                    const isSelected = draft.bubbleStyle === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={disabled || isBusy}
                        onClick={() =>
                          setDraft((previous) => ({
                            ...previous,
                            bubbleStyle: option.value as ChatBubbleStyle,
                          }))
                        }
                        className={cn(
                          "focus-ring rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors",
                          isSelected
                            ? "border-brand bg-brand-soft text-brand-strong"
                            : "border-default bg-canvas text-secondary hover:text-primary",
                        )}
                      >
                        {t(option.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-primary">
                  {t("chat.appearance.bubbleMotionSection")}
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {CHAT_BUBBLE_MOTION_OPTIONS.map((option) => {
                    const isSelected = draft.bubbleMotion === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={disabled || isBusy}
                        onClick={() => {
                          setDraft((previous) => ({
                            ...previous,
                            bubbleMotion: option.value as ChatBubbleMotion,
                          }));
                          setPreviewMotionKey((value) => value + 1);
                        }}
                        className={cn(
                          "focus-ring rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors",
                          isSelected
                            ? "border-brand bg-brand-soft text-brand-strong"
                            : "border-default bg-canvas text-secondary hover:text-primary",
                        )}
                      >
                        {t(option.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMessage ? (
                <p
                  role="alert"
                  className="rounded-lg border border-danger/40 bg-danger-soft/60 px-3 py-2 text-xs font-medium text-danger-strong"
                >
                  {errorMessage}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-default bg-canvas/50 px-5 py-3.5">
            <Button
              type="button"
              variant="subtle"
              size="sm"
              disabled={disabled || isBusy}
              onClick={() => void handleReset()}
              className="gap-1.5 text-secondary hover:text-primary"
            >
              {resetting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RotateCcw className="size-3.5" />
              )}
              {t("chat.appearance.resetButton")}
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => onOpenChange(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={disabled || isBusy}
                onClick={() => void handleSave()}
                className="gap-1.5"
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {t("chat.appearance.saveButton")}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
  );
}
