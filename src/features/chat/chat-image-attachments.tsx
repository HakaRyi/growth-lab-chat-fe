"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  File,
  FileArchive,
  FileSpreadsheet,
  FileText,
  ImageOff,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { cn } from "@/src/lib/utils";
import {
  getAttachmentDownloadUrl,
  invalidateAttachmentUrlCache,
} from "./chat-attachment-service";
import { formatAttachmentFileSize } from "./chat-media-upload";
import type {
  ChatAttachmentSummary,
  LocalPendingImageAttachment,
  MessageDeliveryStatus,
} from "./types";

export interface LightboxImageItem {
  id: string;
  url: string;
  filename: string;
  sizeBytes: number;
}

interface ResolvedImageTile {
  id: string;
  filename: string;
  sizeBytes: number;
  url: string | null;
  loading: boolean;
  failed: boolean;
  isUploading: boolean;
}

interface DocumentCardItem {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  isUploading: boolean;
  isUploadFailed: boolean;
}

function resolveDocumentVisual(contentType: string, filename: string) {
  const mime = contentType.toLowerCase();
  const lowerName = filename.toLowerCase();
  if (mime === "application/pdf" || lowerName.endsWith(".pdf")) {
    return { Icon: FileText, badgeLabel: "PDF" };
  }
  if (
    mime.includes("wordprocessingml") ||
    mime === "application/msword" ||
    lowerName.endsWith(".doc") ||
    lowerName.endsWith(".docx")
  ) {
    return { Icon: FileText, badgeLabel: "DOC" };
  }
  if (
    mime.includes("spreadsheetml") ||
    mime === "application/vnd.ms-excel" ||
    mime === "text/csv" ||
    lowerName.endsWith(".xls") ||
    lowerName.endsWith(".xlsx") ||
    lowerName.endsWith(".csv")
  ) {
    return { Icon: FileSpreadsheet, badgeLabel: lowerName.endsWith(".csv") ? "CSV" : "XLS" };
  }
  if (
    mime.includes("presentationml") ||
    mime === "application/vnd.ms-powerpoint" ||
    lowerName.endsWith(".ppt") ||
    lowerName.endsWith(".pptx")
  ) {
    return { Icon: FileText, badgeLabel: "PPT" };
  }
  if (
    mime.includes("zip") ||
    lowerName.endsWith(".zip")
  ) {
    return { Icon: FileArchive, badgeLabel: "ZIP" };
  }
  if (mime === "text/plain" || lowerName.endsWith(".txt")) {
    return { Icon: FileText, badgeLabel: "TXT" };
  }
  return { Icon: File, badgeLabel: "FILE" };
}

export function ChatImageAttachments({
  roomId,
  attachments,
  localAttachments,
  deliveryStatus,
  align = "left",
  onOpenLightbox,
}: {
  roomId: string;
  attachments?: ChatAttachmentSummary[];
  localAttachments?: LocalPendingImageAttachment[];
  deliveryStatus?: MessageDeliveryStatus;
  align?: "left" | "right";
  onOpenLightbox: (items: LightboxImageItem[], initialIndex: number) => void;
}) {
  const { t } = useI18n();
  const [resolvedUrlsById, setResolvedUrlsById] = useState<
    Record<string, string>
  >({});
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [reloadNonce, setReloadNonce] = useState(0);
  const [downloadingDocIds, setDownloadingDocIds] = useState<
    Record<string, boolean>
  >({});
  const [failedDocIds, setFailedDocIds] = useState<Record<string, boolean>>({});

  const serverImages = useMemo(
    () =>
      (attachments ?? []).filter(
        (attachment) => attachment.mediaKind === "IMAGE",
      ),
    [attachments],
  );

  const serverDocuments = useMemo(
    () =>
      (attachments ?? []).filter(
        (attachment) => attachment.mediaKind === "DOCUMENT",
      ),
    [attachments],
  );

  const localImages = useMemo(
    () =>
      (localAttachments ?? []).filter(
        (pendingItem) => pendingItem.mediaKind === "IMAGE",
      ),
    [localAttachments],
  );

  const localDocuments = useMemo(
    () =>
      (localAttachments ?? []).filter(
        (pendingItem) => pendingItem.mediaKind === "DOCUMENT",
      ),
    [localAttachments],
  );

  const usingLocal = Boolean(localAttachments && localAttachments.length > 0);

  useEffect(() => {
    if (usingLocal || serverImages.length === 0) return;

    let cancelled = false;
    for (const attachment of serverImages) {
      if (resolvedUrlsById[attachment.attachmentId] || failedIds[attachment.attachmentId]) {
        continue;
      }
      void getAttachmentDownloadUrl(roomId, attachment.attachmentId)
        .then((downloadUrl) => {
          if (cancelled) return;
          setResolvedUrlsById((prev) =>
            prev[attachment.attachmentId] === downloadUrl
              ? prev
              : { ...prev, [attachment.attachmentId]: downloadUrl },
          );
        })
        .catch(() => {
          if (cancelled) return;
          setFailedIds((prev) =>
            prev[attachment.attachmentId]
              ? prev
              : { ...prev, [attachment.attachmentId]: true },
          );
        });
    }

    return () => {
      cancelled = true;
    };
  }, [roomId, serverImages, usingLocal, resolvedUrlsById, failedIds, reloadNonce]);

  const tiles: ResolvedImageTile[] = useMemo(() => {
    if (usingLocal) {
      return localImages.map((pendingImage) => ({
        id: pendingImage.localId,
        filename: pendingImage.originalFilename,
        sizeBytes: pendingImage.sizeBytes,
        url: pendingImage.previewUrl,
        loading: false,
        failed: deliveryStatus === "failed",
        isUploading: deliveryStatus === "sending",
      }));
    }
    return serverImages.map((attachment) => {
      const url = resolvedUrlsById[attachment.attachmentId] ?? null;
      const failed = Boolean(failedIds[attachment.attachmentId]);
      return {
        id: attachment.attachmentId,
        filename: attachment.originalFilename,
        sizeBytes: attachment.sizeBytes,
        url,
        loading: !url && !failed,
        failed,
        isUploading: false,
      };
    });
  }, [
    usingLocal,
    localImages,
    deliveryStatus,
    serverImages,
    resolvedUrlsById,
    failedIds,
  ]);

  const documentItems: DocumentCardItem[] = useMemo(() => {
    if (usingLocal) {
      return localDocuments.map((pendingDoc) => ({
        id: pendingDoc.localId,
        filename: pendingDoc.originalFilename,
        contentType: pendingDoc.contentType,
        sizeBytes: pendingDoc.sizeBytes,
        isUploading: deliveryStatus === "sending",
        isUploadFailed: deliveryStatus === "failed",
      }));
    }
    return serverDocuments.map((attachment) => ({
      id: attachment.attachmentId,
      filename: attachment.originalFilename,
      contentType: attachment.contentType,
      sizeBytes: attachment.sizeBytes,
      isUploading: false,
      isUploadFailed: false,
    }));
  }, [usingLocal, localDocuments, deliveryStatus, serverDocuments]);

  if (tiles.length === 0 && documentItems.length === 0) {
    return null;
  }

  async function handleDownloadDocument(attachmentId: string, filename: string) {
    if (usingLocal || downloadingDocIds[attachmentId]) return;
    setDownloadingDocIds((prev) => ({ ...prev, [attachmentId]: true }));
    setFailedDocIds((prev) => {
      if (!prev[attachmentId]) return prev;
      const next = { ...prev };
      delete next[attachmentId];
      return next;
    });
    try {
      const downloadUrl = await getAttachmentDownloadUrl(roomId, attachmentId);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = filename;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch {
      invalidateAttachmentUrlCache(roomId, attachmentId);
      setFailedDocIds((prev) => ({ ...prev, [attachmentId]: true }));
    } finally {
      setDownloadingDocIds((prev) => {
        const next = { ...prev };
        delete next[attachmentId];
        return next;
      });
    }
  }

  const readyLightboxItems: LightboxImageItem[] = tiles
    .filter((tile): tile is ResolvedImageTile & { url: string } =>
      Boolean(tile.url),
    )
    .map((tile) => ({
      id: tile.id,
      url: tile.url,
      filename: tile.filename,
      sizeBytes: tile.sizeBytes,
    }));

  const isSingle = tiles.length === 1;
  const shouldSpanFirst = tiles.length === 3 || tiles.length === 5;

  function handleRetryLoad(attachmentId: string) {
    invalidateAttachmentUrlCache(roomId, attachmentId);
    setFailedIds((prev) => {
      const next = { ...prev };
      delete next[attachmentId];
      return next;
    });
    setReloadNonce((prev) => prev + 1);
  }

  return (
    <div
      className={cn(
        "space-y-1.5",
        align === "right" ? "ml-auto" : "mr-auto",
      )}
    >
      {tiles.length > 0 ? (
        <div
          className={cn(
            "grid gap-1.5",
            isSingle ? "max-w-[280px] sm:max-w-[320px] grid-cols-1" : "max-w-[340px] grid-cols-2",
            align === "right" ? "ml-auto" : "mr-auto",
          )}
        >
          {tiles.map((tile, index) => {
            const spanTwoCols = shouldSpanFirst && index === 0;
            const lightboxIndex = readyLightboxItems.findIndex(
              (item) => item.id === tile.id,
            );

            return (
              <div
                key={tile.id}
                className={cn(
                  "group/img relative overflow-hidden rounded-2xl border border-default bg-subtle shadow-card",
                  isSingle ? "max-h-80 min-h-36" : "aspect-square",
                  spanTwoCols && "col-span-2 aspect-[16/9]",
                )}
              >
                {tile.url ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (lightboxIndex >= 0) {
                        onOpenLightbox(readyLightboxItems, lightboxIndex);
                      }
                    }}
                    aria-label={`${t("chat.attachments.viewImage")}: ${tile.filename}`}
                    className="focus-ring block h-full w-full cursor-zoom-in overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={tile.url}
                      alt={tile.filename}
                      loading="lazy"
                      className={cn(
                        "h-full w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.02]",
                        isSingle && "max-h-80 object-contain bg-surface/60",
                        tile.isUploading && "opacity-75",
                      )}
                    />
                  </button>
                ) : tile.loading ? (
                  <div
                    aria-label={t("chat.attachments.loadingImage")}
                    className="flex h-full min-h-36 w-full items-center justify-center bg-subtle"
                  >
                    <Loader2
                      className="size-5 animate-spin text-secondary"
                      aria-hidden="true"
                    />
                  </div>
                ) : (
                  <div className="flex h-full min-h-36 w-full flex-col items-center justify-center gap-1.5 bg-subtle p-3 text-center text-xs text-secondary">
                    <ImageOff className="size-5 text-secondary" aria-hidden="true" />
                    <span>{t("chat.attachments.loadFailed")}</span>
                    {!usingLocal ? (
                      <button
                        type="button"
                        onClick={() => handleRetryLoad(tile.id)}
                        className="focus-ring inline-flex items-center gap-1 rounded-control border border-default bg-surface px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-subtle"
                      >
                        <RotateCcw className="size-3" aria-hidden="true" />
                        <span>{t("chat.dm.retry")}</span>
                      </button>
                    ) : null}
                  </div>
                )}

                {tile.isUploading ? (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-medium text-primary shadow-card">
                      <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                      <span>{t("chat.message.sending")}</span>
                    </span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {documentItems.length > 0 ? (
        <div
          className={cn(
            "flex w-full max-w-[300px] flex-col gap-1.5 sm:max-w-[340px]",
            align === "right" ? "ml-auto" : "mr-auto",
          )}
        >
          {documentItems.map((documentItem) => {
            const { Icon: DocumentIcon, badgeLabel } = resolveDocumentVisual(
              documentItem.contentType,
              documentItem.filename,
            );
            const isDownloading = Boolean(downloadingDocIds[documentItem.id]);
            const isDownloadFailed = Boolean(failedDocIds[documentItem.id]);

            return (
              <div
                key={documentItem.id}
                className="flex items-center gap-2.5 rounded-control border border-default bg-surface px-3 py-2 shadow-card"
              >
                {!usingLocal ? (
                  <a
                    href={`/chat-document-viewer?${new URLSearchParams({
                      roomId,
                      attachmentId: documentItem.id,
                      filename: documentItem.filename,
                      contentType: documentItem.contentType,
                      sizeBytes: String(documentItem.sizeBytes),
                    }).toString()}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t("chat.attachments.previewDocument")}
                    aria-label={`${t("chat.attachments.previewDocument")}: ${documentItem.filename}`}
                    className="focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-control text-left transition-opacity hover:opacity-80"
                  >
                    <div className="flex size-9 shrink-0 flex-col items-center justify-center rounded-control bg-brand-soft text-brand-strong">
                      <DocumentIcon className="size-4" aria-hidden="true" />
                      <span className="text-[8px] font-semibold leading-none tracking-tight">
                        {badgeLabel}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-xs font-medium text-primary"
                        title={documentItem.filename}
                      >
                        {documentItem.filename}
                      </p>
                      <p className="text-[11px] text-secondary">
                        {isDownloading
                          ? t("chat.attachments.downloading")
                          : isDownloadFailed
                            ? t("chat.attachments.downloadFailed")
                            : formatAttachmentFileSize(documentItem.sizeBytes)}
                      </p>
                    </div>
                  </a>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="flex size-9 shrink-0 flex-col items-center justify-center rounded-control bg-brand-soft text-brand-strong">
                      <DocumentIcon className="size-4" aria-hidden="true" />
                      <span className="text-[8px] font-semibold leading-none tracking-tight">
                        {badgeLabel}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-xs font-medium text-primary"
                        title={documentItem.filename}
                      >
                        {documentItem.filename}
                      </p>
                      <p className="text-[11px] text-secondary">
                        {documentItem.isUploading
                          ? t("chat.message.sending")
                          : formatAttachmentFileSize(documentItem.sizeBytes)}
                      </p>
                    </div>
                  </div>
                )}

                {!usingLocal ? (
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() =>
                      void handleDownloadDocument(
                        documentItem.id,
                        documentItem.filename,
                      )
                    }
                    title={t("chat.attachments.download")}
                    aria-label={`${t("chat.attachments.download")}: ${documentItem.filename}`}
                    className="focus-ring grid size-8 shrink-0 place-items-center rounded-full border border-default bg-subtle text-secondary transition-colors hover:bg-surface hover:text-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isDownloading ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : isDownloadFailed ? (
                      <RotateCcw className="size-4" aria-hidden="true" />
                    ) : (
                      <Download className="size-4" aria-hidden="true" />
                    )}
                  </button>
                ) : documentItem.isUploading ? (
                  <Loader2
                    className="size-4 shrink-0 animate-spin text-secondary"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function ChatImageLightbox({
  items,
  activeIndex,
  onIndexChange,
  onClose,
}: {
  items: LightboxImageItem[];
  activeIndex: number;
  onIndexChange: (nextIndex: number) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [downloading, setDownloading] = useState(false);

  const safeIndex =
    items.length === 0 ? -1 : Math.max(0, Math.min(activeIndex, items.length - 1));
  const currentItem = safeIndex >= 0 ? items[safeIndex] : null;

  const handlePrev = useCallback(() => {
    if (items.length <= 1) return;
    onIndexChange((safeIndex - 1 + items.length) % items.length);
  }, [items.length, safeIndex, onIndexChange]);

  const handleNext = useCallback(() => {
    if (items.length <= 1) return;
    onIndexChange((safeIndex + 1) % items.length);
  }, [items.length, safeIndex, onIndexChange]);

  useEffect(() => {
    if (!currentItem) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        handlePrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentItem, onClose, handlePrev, handleNext]);

  if (!currentItem) {
    return null;
  }

  async function handleDownload() {
    if (!currentItem || downloading) return;
    setDownloading(true);
    try {
      const response = await fetch(currentItem.url);
      if (!response.ok) {
        throw new Error("Download failed");
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = currentItem.filename || "image";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(currentItem.url, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={currentItem.filename}
      className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between gap-3 px-4 py-3 text-white sm:px-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{currentItem.filename}</p>
          <p className="text-xs text-white/75">
            {formatAttachmentFileSize(currentItem.sizeBytes)}
            {items.length > 1 ? ` · ${safeIndex + 1} / ${items.length}` : ""}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload()}
            aria-label={t("chat.attachments.download")}
            title={t("chat.attachments.download")}
            className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-control bg-white/15 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/25 disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
            <span>{t("chat.attachments.download")}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("chat.attachments.closeLightbox")}
            title={t("chat.attachments.closeLightbox")}
            className="focus-ring grid size-9 place-items-center rounded-control bg-white/15 text-white transition-colors hover:bg-white/25"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden p-4 sm:p-8"
        onClick={onClose}
      >
        {items.length > 1 ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              handlePrev();
            }}
            aria-label={t("chat.attachments.previousImage")}
            className="focus-ring absolute left-3 z-10 grid size-10 place-items-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/80 sm:left-6"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
        ) : null}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={currentItem.url}
          alt={currentItem.filename}
          onClick={(event) => event.stopPropagation()}
          className="max-h-full max-w-full rounded-xl object-contain shadow-elevated select-none"
        />

        {items.length > 1 ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              handleNext();
            }}
            aria-label={t("chat.attachments.nextImage")}
            className="focus-ring absolute right-3 z-10 grid size-10 place-items-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/80 sm:right-6"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
