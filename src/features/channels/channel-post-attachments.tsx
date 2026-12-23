"use client";

import {
  Download,
  File,
  FileArchive,
  FileSpreadsheet,
  FileText,
  ImageOff,
  Loader2,
  Maximize2,
  RotateCcw,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import {
  getAttachmentDownloadUrl,
  invalidateAttachmentUrlCache,
} from "@/src/features/chat/chat-attachment-service";
import type { LightboxImageItem } from "@/src/features/chat/chat-image-attachments";
import { formatAttachmentFileSize } from "@/src/features/chat/chat-media-upload";
import type { ChatAttachmentSummary } from "@/src/features/chat/types";
import { cn } from "@/src/lib/utils";

interface ResolvedImageTile {
  id: string;
  filename: string;
  sizeBytes: number;
  url: string | null;
  loading: boolean;
  failed: boolean;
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
  if (mime.includes("zip") || lowerName.endsWith(".zip")) {
    return { Icon: FileArchive, badgeLabel: "ZIP" };
  }
  if (mime === "text/plain" || lowerName.endsWith(".txt")) {
    return { Icon: FileText, badgeLabel: "TXT" };
  }
  return { Icon: File, badgeLabel: "FILE" };
}

export function ChannelPostAttachments({
  roomId,
  attachments,
  onOpenLightbox,
}: {
  roomId: string;
  attachments: ChatAttachmentSummary[];
  onOpenLightbox: (items: LightboxImageItem[], initialIndex: number) => void;
}) {
  const { t } = useI18n();
  const [resolvedUrlsById, setResolvedUrlsById] = useState<Record<string, string>>({});
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [portraitById, setPortraitById] = useState<Record<string, boolean>>({});
  const [reloadNonce, setReloadNonce] = useState(0);
  const [downloadingDocIds, setDownloadingDocIds] = useState<Record<string, boolean>>({});
  const [failedDocIds, setFailedDocIds] = useState<Record<string, boolean>>({});

  const imageAttachments = useMemo(
    () => attachments.filter((attachment) => attachment.mediaKind === "IMAGE"),
    [attachments],
  );

  const documentAttachments = useMemo(
    () => attachments.filter((attachment) => attachment.mediaKind === "DOCUMENT"),
    [attachments],
  );

  useEffect(() => {
    if (imageAttachments.length === 0) return;

    let cancelled = false;
    for (const attachment of imageAttachments) {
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
  }, [roomId, imageAttachments, resolvedUrlsById, failedIds, reloadNonce]);

  const tiles: ResolvedImageTile[] = useMemo(
    () =>
      imageAttachments.map((attachment) => {
        const url = resolvedUrlsById[attachment.attachmentId] ?? null;
        const failed = Boolean(failedIds[attachment.attachmentId]);
        return {
          id: attachment.attachmentId,
          filename: attachment.originalFilename,
          sizeBytes: attachment.sizeBytes,
          url,
          loading: !url && !failed,
          failed,
        };
      }),
    [imageAttachments, resolvedUrlsById, failedIds],
  );

  if (tiles.length === 0 && documentAttachments.length === 0) {
    return null;
  }

  const readyLightboxItems: LightboxImageItem[] = tiles
    .filter((tile): tile is ResolvedImageTile & { url: string } => Boolean(tile.url))
    .map((tile) => ({
      id: tile.id,
      url: tile.url,
      filename: tile.filename,
      sizeBytes: tile.sizeBytes,
    }));

  function handleRetryLoad(attachmentId: string) {
    invalidateAttachmentUrlCache(roomId, attachmentId);
    setFailedIds((prev) => {
      const next = { ...prev };
      delete next[attachmentId];
      return next;
    });
    setReloadNonce((prev) => prev + 1);
  }

  async function handleDownloadDocument(attachmentId: string, filename: string) {
    if (downloadingDocIds[attachmentId]) return;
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

  const renderTile = (
    tile: ResolvedImageTile,
    options: {
      containerClassName: string;
      singleMode?: boolean;
      overflowCount?: number;
    },
  ) => {
    const lightboxIndex = readyLightboxItems.findIndex((item) => item.id === tile.id);
    const isPortrait = Boolean(portraitById[tile.id]);
    const hasOverflow = Boolean(options.overflowCount && options.overflowCount > 0);

    return (
      <div
        key={tile.id}
        className={cn(
          "group/img relative overflow-hidden bg-subtle/60",
          options.singleMode && isPortrait && "flex justify-center bg-canvas/70",
          options.containerClassName,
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
            aria-label={
              hasOverflow
                ? `${t("chat.attachments.viewImage")}: ${tile.filename} (+${options.overflowCount})`
                : `${t("chat.attachments.viewImage")}: ${tile.filename}`
            }
            className="focus-ring relative block h-full w-full cursor-zoom-in overflow-hidden"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={tile.url}
              alt={tile.filename}
              loading="lazy"
              onLoad={(event) => {
                if (!options.singleMode) return;
                const { naturalWidth, naturalHeight } = event.currentTarget;
                if (naturalWidth > 0 && naturalHeight > naturalWidth * 1.15) {
                  setPortraitById((prev) => (prev[tile.id] ? prev : { ...prev, [tile.id]: true }));
                }
              }}
              className={cn(
                "transition-transform duration-200 motion-reduce:transform-none group-hover/img:scale-[1.015]",
                options.singleMode
                  ? isPortrait
                    ? "mx-auto max-h-[540px] w-auto max-w-full object-contain"
                    : "max-h-[520px] w-full object-cover"
                  : "h-full w-full object-cover",
              )}
            />

            {hasOverflow ? (
              <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-xl font-bold text-white backdrop-blur-[1px]">
                +{options.overflowCount}
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-2.5 grid size-8 place-items-center rounded-full bg-black/55 text-white opacity-0 shadow-card transition-opacity group-hover/img:opacity-100 group-focus-within/img:opacity-100"
              >
                <Maximize2 className="size-3.5" />
              </span>
            )}
          </button>
        ) : tile.loading ? (
          <div
            aria-label={t("chat.attachments.loadingImage")}
            className={cn(
              "flex w-full animate-pulse items-center justify-center bg-subtle",
              options.singleMode ? "min-h-60" : "h-full min-h-36",
            )}
          >
            <Loader2 className="size-5 animate-spin text-secondary" aria-hidden="true" />
          </div>
        ) : (
          <div
            className={cn(
              "flex w-full flex-col items-center justify-center gap-1.5 bg-subtle p-4 text-center text-xs text-secondary",
              options.singleMode ? "min-h-52" : "h-full min-h-36",
            )}
          >
            <ImageOff className="size-5 text-secondary" aria-hidden="true" />
            <span>{t("chat.attachments.loadFailed")}</span>
            <button
              type="button"
              onClick={() => handleRetryLoad(tile.id)}
              className="focus-ring inline-flex items-center gap-1 rounded-control border border-default bg-surface px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-subtle"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>{t("chat.dm.retry")}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const count = tiles.length;
  const visibleMosaicTiles = count >= 5 ? tiles.slice(0, 5) : tiles;
  const hiddenOverflowCount = count > 5 ? count - 5 : 0;

  return (
    <div className="space-y-2.5">
      {count > 0 ? (
        <div className="w-full overflow-hidden rounded-xl border border-default/80 bg-subtle/40">
          {count === 1 ? (
            renderTile(tiles[0], {
              containerClassName: "w-full",
              singleMode: true,
            })
          ) : count === 2 ? (
            <div className="grid grid-cols-2 gap-1">
              {tiles.map((tile) =>
                renderTile(tile, {
                  containerClassName: "aspect-[4/3]",
                }),
              )}
            </div>
          ) : count === 3 ? (
            <div className="grid grid-cols-2 gap-1">
              {renderTile(tiles[0], {
                containerClassName: "col-span-2 aspect-[16/9]",
              })}
              {tiles.slice(1).map((tile) =>
                renderTile(tile, {
                  containerClassName: "aspect-[4/3]",
                }),
              )}
            </div>
          ) : count === 4 ? (
            <div className="grid grid-cols-2 gap-1">
              {tiles.map((tile) =>
                renderTile(tile, {
                  containerClassName: "aspect-[4/3]",
                }),
              )}
            </div>
          ) : (
            <div className="space-y-1">
              <div className="grid grid-cols-2 gap-1">
                {visibleMosaicTiles.slice(0, 2).map((tile) =>
                  renderTile(tile, {
                    containerClassName: "aspect-[4/3]",
                  }),
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {visibleMosaicTiles.slice(2, 5).map((tile, idx) =>
                  renderTile(tile, {
                    containerClassName: "aspect-[4/3]",
                    overflowCount: idx === 2 ? hiddenOverflowCount : 0,
                  }),
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {documentAttachments.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {documentAttachments.map((doc) => {
            const { Icon: DocumentIcon, badgeLabel } = resolveDocumentVisual(
              doc.contentType,
              doc.originalFilename,
            );
            const isDownloading = Boolean(downloadingDocIds[doc.attachmentId]);
            const isDownloadFailed = Boolean(failedDocIds[doc.attachmentId]);

            return (
              <div
                key={doc.attachmentId}
                className="flex items-center gap-2.5 rounded-control border border-default bg-surface px-3 py-2 shadow-card transition-colors hover:border-brand/40"
              >
                <a
                  href={`/chat-document-viewer?${new URLSearchParams({
                    roomId,
                    attachmentId: doc.attachmentId,
                    filename: doc.originalFilename,
                    contentType: doc.contentType,
                    sizeBytes: String(doc.sizeBytes),
                  }).toString()}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t("chat.attachments.previewDocument")}
                  aria-label={`${t("chat.attachments.previewDocument")}: ${doc.originalFilename}`}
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
                      title={doc.originalFilename}
                    >
                      {doc.originalFilename}
                    </p>
                    <p className="text-[11px] text-secondary">
                      {isDownloading
                        ? t("chat.attachments.downloading")
                        : isDownloadFailed
                          ? t("chat.attachments.downloadFailed")
                          : formatAttachmentFileSize(doc.sizeBytes)}
                    </p>
                  </div>
                </a>

                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => void handleDownloadDocument(doc.attachmentId, doc.originalFilename)}
                  title={t("chat.attachments.download")}
                  aria-label={`${t("chat.attachments.download")}: ${doc.originalFilename}`}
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
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
