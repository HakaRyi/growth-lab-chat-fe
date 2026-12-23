"use client";

import {
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Skeleton } from "@/src/components/ui/skeleton";
import { cn } from "@/src/lib/utils";
import {
  chatAttachmentApi,
  getAttachmentDownloadUrl,
} from "./chat-attachment-service";
import type { LightboxImageItem } from "./chat-image-attachments";
import { formatAttachmentFileSize } from "./chat-media-upload";
import { chatApi } from "./chat-service";
import type { ChatRoomAttachmentItem, ChatSharedLink } from "./types";

type SharedMediaTabKey = "media" | "files" | "links";

const SHARED_MEDIA_PAGE_SIZE = 20;

function formatSharedItemDate(iso: string | null, locale: "en" | "vi"): string {
  if (!iso) return "";
  const parsedDate = new Date(iso);
  if (Number.isNaN(parsedDate.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsedDate);
}

function formatTabCount(count: number, hasMore: boolean): string {
  return `${count}${hasMore ? "+" : ""}`;
}

function mergeAttachmentsWithoutDuplicates(
  existingItems: ChatRoomAttachmentItem[],
  incomingItems: ChatRoomAttachmentItem[],
): { mergedItems: ChatRoomAttachmentItem[]; addedCount: number } {
  const seenIds = new Set(existingItems.map((entry) => entry.attachmentId));
  const newItems = incomingItems.filter(
    (entry) => !seenIds.has(entry.attachmentId),
  );
  return {
    mergedItems:
      newItems.length > 0 ? [...existingItems, ...newItems] : existingItems,
    addedCount: newItems.length,
  };
}

function mergeLinksWithoutDuplicates(
  existingLinks: ChatSharedLink[],
  incomingLinks: ChatSharedLink[],
): { mergedLinks: ChatSharedLink[]; addedCount: number } {
  const seenKeys = new Set(
    existingLinks.map((entry) => `${entry.messageId}:${entry.url}`),
  );
  const newLinks = incomingLinks.filter(
    (entry) => !seenKeys.has(`${entry.messageId}:${entry.url}`),
  );
  return {
    mergedLinks:
      newLinks.length > 0 ? [...existingLinks, ...newLinks] : existingLinks,
    addedCount: newLinks.length,
  };
}

function renderImageSkeletons(count: number) {
  return Array.from({ length: count }, (_, skeletonIndex) => (
    <Skeleton
      key={`image-skeleton-${skeletonIndex}`}
      className="aspect-square w-full rounded-control"
    />
  ));
}

function renderDocumentSkeletons(count: number) {
  return Array.from({ length: count }, (_, skeletonIndex) => (
    <div
      key={`document-skeleton-${skeletonIndex}`}
      className="flex items-center gap-2 rounded-control border border-default bg-canvas px-2.5 py-2"
      aria-hidden="true"
    >
      <Skeleton className="size-7 shrink-0 rounded-control" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-2.5 w-1/2" />
      </div>
      <Skeleton className="size-7 shrink-0 rounded-control" />
    </div>
  ));
}

function renderLinkSkeletons(count: number) {
  return Array.from({ length: count }, (_, skeletonIndex) => (
    <div
      key={`link-skeleton-${skeletonIndex}`}
      className="flex items-start gap-2 rounded-control border border-default bg-canvas px-2.5 py-2"
      aria-hidden="true"
    >
      <Skeleton className="mt-0.5 size-3.5 shrink-0 rounded-control" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-2.5 w-5/6" />
        <Skeleton className="h-2.5 w-2/5" />
      </div>
    </div>
  ));
}

export function ChatSharedMediaSection({
  roomId,
  open,
  refreshKey = 0,
  defaultExpanded = true,
  onOpenLightbox,
}: {
  roomId: string | null;
  open: boolean;
  refreshKey?: string | number;
  defaultExpanded?: boolean;
  onOpenLightbox?: (items: LightboxImageItem[], activeIndex: number) => void;
}) {
  const { locale, t } = useI18n();
  const [sectionExpanded, setSectionExpanded] = useState(defaultExpanded);
  const [activeTab, setActiveTab] = useState<SharedMediaTabKey>("media");

  const [sharedImages, setSharedImages] = useState<ChatRoomAttachmentItem[]>(
    [],
  );
  const [imagesLoading, setImagesLoading] = useState(false);
  const [loadingMoreImages, setLoadingMoreImages] = useState(false);
  const [hasMoreImages, setHasMoreImages] = useState(false);
  const [imagesError, setImagesError] = useState(false);
  const [fallbackImageUrls, setFallbackImageUrls] = useState<
    Record<string, string>
  >({});

  const [sharedDocuments, setSharedDocuments] = useState<
    ChatRoomAttachmentItem[]
  >([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [loadingMoreDocuments, setLoadingMoreDocuments] = useState(false);
  const [hasMoreDocuments, setHasMoreDocuments] = useState(false);
  const [documentsError, setDocumentsError] = useState(false);

  const [sharedLinks, setSharedLinks] = useState<ChatSharedLink[]>([]);
  const [linksLoading, setLinksLoading] = useState(false);
  const [loadingMoreLinks, setLoadingMoreLinks] = useState(false);
  const [hasMoreLinks, setHasMoreLinks] = useState(false);
  const [linksError, setLinksError] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const sharedImagesRef = useRef<ChatRoomAttachmentItem[]>([]);
  const sharedDocumentsRef = useRef<ChatRoomAttachmentItem[]>([]);
  const sharedLinksRef = useRef<ChatSharedLink[]>([]);
  const loadMoreInFlightRef = useRef<Record<SharedMediaTabKey, boolean>>({
    media: false,
    files: false,
    links: false,
  });

  useEffect(() => {
    sharedImagesRef.current = sharedImages;
  }, [sharedImages]);

  useEffect(() => {
    sharedDocumentsRef.current = sharedDocuments;
  }, [sharedDocuments]);

  useEffect(() => {
    sharedLinksRef.current = sharedLinks;
  }, [sharedLinks]);

  useEffect(() => {
    if (!open || !roomId) return;
    let cancelled = false;
    loadMoreInFlightRef.current = { media: false, files: false, links: false };

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      setImagesLoading(true);
      setImagesError(false);
      setLoadingMoreImages(false);
      setDocumentsLoading(true);
      setDocumentsError(false);
      setLoadingMoreDocuments(false);
      setLinksLoading(true);
      setLinksError(false);
      setLoadingMoreLinks(false);

      void chatAttachmentApi
        .listRoomAttachments(roomId, "IMAGE", SHARED_MEDIA_PAGE_SIZE)
        .then((items) => {
          if (cancelled) return;
          const fetchedItems = Array.isArray(items) ? items : [];
          setSharedImages(fetchedItems);
          setHasMoreImages(fetchedItems.length >= SHARED_MEDIA_PAGE_SIZE);
        })
        .catch(() => {
          if (cancelled) return;
          setSharedImages([]);
          setHasMoreImages(false);
          setImagesError(true);
        })
        .finally(() => {
          if (!cancelled) {
            setImagesLoading(false);
          }
        });

      void chatAttachmentApi
        .listRoomAttachments(roomId, "DOCUMENT", SHARED_MEDIA_PAGE_SIZE)
        .then((items) => {
          if (cancelled) return;
          const fetchedItems = Array.isArray(items) ? items : [];
          setSharedDocuments(fetchedItems);
          setHasMoreDocuments(fetchedItems.length >= SHARED_MEDIA_PAGE_SIZE);
        })
        .catch(() => {
          if (cancelled) return;
          setSharedDocuments([]);
          setHasMoreDocuments(false);
          setDocumentsError(true);
        })
        .finally(() => {
          if (!cancelled) {
            setDocumentsLoading(false);
          }
        });

      void chatApi
        .listSharedLinks(roomId, SHARED_MEDIA_PAGE_SIZE)
        .then((items) => {
          if (cancelled) return;
          const fetchedItems = Array.isArray(items) ? items : [];
          setSharedLinks(fetchedItems);
          setHasMoreLinks(fetchedItems.length >= SHARED_MEDIA_PAGE_SIZE);
        })
        .catch(() => {
          if (cancelled) return;
          setSharedLinks([]);
          setHasMoreLinks(false);
          setLinksError(true);
        })
        .finally(() => {
          if (!cancelled) {
            setLinksLoading(false);
          }
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [open, roomId, refreshKey]);

  const loadMoreImages = useCallback(() => {
    if (
      !roomId ||
      !hasMoreImages ||
      imagesLoading ||
      loadMoreInFlightRef.current.media
    ) {
      return;
    }
    const lastImage = sharedImages[sharedImages.length - 1];
    if (!lastImage?.createdAt) return;

    loadMoreInFlightRef.current.media = true;
    setLoadingMoreImages(true);
    void chatAttachmentApi
      .listRoomAttachments(
        roomId,
        "IMAGE",
        SHARED_MEDIA_PAGE_SIZE,
        lastImage.createdAt,
      )
      .then((items) => {
        const fetchedItems = Array.isArray(items) ? items : [];
        const { mergedItems, addedCount } = mergeAttachmentsWithoutDuplicates(
          sharedImagesRef.current,
          fetchedItems,
        );
        sharedImagesRef.current = mergedItems;
        setSharedImages(mergedItems);
        setHasMoreImages(
          fetchedItems.length >= SHARED_MEDIA_PAGE_SIZE && addedCount > 0,
        );
      })
      .catch(() => {
        setHasMoreImages(false);
      })
      .finally(() => {
        loadMoreInFlightRef.current.media = false;
        setLoadingMoreImages(false);
      });
  }, [roomId, hasMoreImages, imagesLoading, sharedImages]);

  const loadMoreDocuments = useCallback(() => {
    if (
      !roomId ||
      !hasMoreDocuments ||
      documentsLoading ||
      loadMoreInFlightRef.current.files
    ) {
      return;
    }
    const lastDocument = sharedDocuments[sharedDocuments.length - 1];
    if (!lastDocument?.createdAt) return;

    loadMoreInFlightRef.current.files = true;
    setLoadingMoreDocuments(true);
    void chatAttachmentApi
      .listRoomAttachments(
        roomId,
        "DOCUMENT",
        SHARED_MEDIA_PAGE_SIZE,
        lastDocument.createdAt,
      )
      .then((items) => {
        const fetchedItems = Array.isArray(items) ? items : [];
        const { mergedItems, addedCount } = mergeAttachmentsWithoutDuplicates(
          sharedDocumentsRef.current,
          fetchedItems,
        );
        sharedDocumentsRef.current = mergedItems;
        setSharedDocuments(mergedItems);
        setHasMoreDocuments(
          fetchedItems.length >= SHARED_MEDIA_PAGE_SIZE && addedCount > 0,
        );
      })
      .catch(() => {
        setHasMoreDocuments(false);
      })
      .finally(() => {
        loadMoreInFlightRef.current.files = false;
        setLoadingMoreDocuments(false);
      });
  }, [roomId, hasMoreDocuments, documentsLoading, sharedDocuments]);

  const loadMoreLinks = useCallback(() => {
    if (
      !roomId ||
      !hasMoreLinks ||
      linksLoading ||
      loadMoreInFlightRef.current.links
    ) {
      return;
    }
    const lastLink = sharedLinks[sharedLinks.length - 1];
    if (!lastLink || lastLink.seq <= 0) return;

    loadMoreInFlightRef.current.links = true;
    setLoadingMoreLinks(true);
    void chatApi
      .listSharedLinks(roomId, SHARED_MEDIA_PAGE_SIZE, lastLink.seq)
      .then((items) => {
        const fetchedItems = Array.isArray(items) ? items : [];
        const { mergedLinks, addedCount } = mergeLinksWithoutDuplicates(
          sharedLinksRef.current,
          fetchedItems,
        );
        sharedLinksRef.current = mergedLinks;
        setSharedLinks(mergedLinks);
        setHasMoreLinks(
          fetchedItems.length >= SHARED_MEDIA_PAGE_SIZE && addedCount > 0,
        );
      })
      .catch(() => {
        setHasMoreLinks(false);
      })
      .finally(() => {
        loadMoreInFlightRef.current.links = false;
        setLoadingMoreLinks(false);
      });
  }, [roomId, hasMoreLinks, linksLoading, sharedLinks]);

  useEffect(() => {
    if (!open || !sectionExpanded || !roomId) return;
    const scrollContainer = scrollContainerRef.current;
    const sentinelElement = loadMoreSentinelRef.current;
    if (!scrollContainer || !sentinelElement) return;

    const canLoadMoreActiveTab =
      (activeTab === "media" && hasMoreImages && !loadingMoreImages) ||
      (activeTab === "files" && hasMoreDocuments && !loadingMoreDocuments) ||
      (activeTab === "links" && hasMoreLinks && !loadingMoreLinks);
    if (!canLoadMoreActiveTab) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (activeTab === "media") {
          loadMoreImages();
        } else if (activeTab === "files") {
          loadMoreDocuments();
        } else {
          loadMoreLinks();
        }
      },
      {
        root: scrollContainer,
        rootMargin: "80px",
        threshold: 0.1,
      },
    );

    observer.observe(sentinelElement);
    return () => {
      observer.disconnect();
    };
  }, [
    open,
    sectionExpanded,
    roomId,
    activeTab,
    hasMoreImages,
    loadingMoreImages,
    hasMoreDocuments,
    loadingMoreDocuments,
    hasMoreLinks,
    loadingMoreLinks,
    loadMoreImages,
    loadMoreDocuments,
    loadMoreLinks,
  ]);

  useEffect(() => {
    if (!open || !sectionExpanded || activeTab !== "media" || !roomId) return;
    const imagesNeedingUrl = sharedImages.filter(
      (imageItem) =>
        !imageItem.downloadUrl && !fallbackImageUrls[imageItem.attachmentId],
    );
    if (imagesNeedingUrl.length === 0) return;

    let cancelled = false;
    for (const imageItem of imagesNeedingUrl.slice(0, SHARED_MEDIA_PAGE_SIZE)) {
      const attachmentId = imageItem.attachmentId;
      void getAttachmentDownloadUrl(roomId, attachmentId)
        .then((url) => {
          if (cancelled) return;
          setFallbackImageUrls((previousUrls) =>
            previousUrls[attachmentId] === url
              ? previousUrls
              : { ...previousUrls, [attachmentId]: url },
          );
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
    };
  }, [
    open,
    sectionExpanded,
    activeTab,
    roomId,
    sharedImages,
    fallbackImageUrls,
  ]);

  async function handleDownloadDocument(
    attachmentId: string,
    originalFilename: string,
  ) {
    if (!roomId) return;
    try {
      const url = await getAttachmentDownloadUrl(roomId, attachmentId);
      const downloadAnchor = document.createElement("a");
      downloadAnchor.href = url;
      downloadAnchor.download = originalFilename;
      downloadAnchor.target = "_blank";
      downloadAnchor.rel = "noopener noreferrer";
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      document.body.removeChild(downloadAnchor);
    } catch {
      // Ignore transient download failure
    }
  }

  function resolveImageUrl(imageItem: ChatRoomAttachmentItem): string | null {
    return (
      imageItem.downloadUrl ?? fallbackImageUrls[imageItem.attachmentId] ?? null
    );
  }

  const totalLoadedCount =
    sharedImages.length + sharedDocuments.length + sharedLinks.length;
  const anyTabHasMore = hasMoreImages || hasMoreDocuments || hasMoreLinks;

  return (
    <div className="rounded-card border border-default bg-surface p-3">
      <button
        type="button"
        onClick={() => setSectionExpanded((expanded) => !expanded)}
        aria-expanded={sectionExpanded}
        className="focus-ring flex w-full items-center justify-between rounded-control text-left"
      >
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-secondary">
          <ImageIcon className="size-3.5 text-brand" aria-hidden="true" />
          <span>
            {t("chat.ops.sharedMediaTitle")} (
            {formatTabCount(totalLoadedCount, anyTabHasMore)})
          </span>
        </span>
        {sectionExpanded ? (
          <ChevronDown
            className="size-4 text-secondary"
            aria-hidden="true"
          />
        ) : (
          <ChevronRight
            className="size-4 text-secondary"
            aria-hidden="true"
          />
        )}
      </button>

      {sectionExpanded ? (
        <div className="mt-2.5 space-y-2.5">
          <div
            role="tablist"
            aria-label={t("chat.ops.sharedMediaTitle")}
            className="grid grid-cols-3 gap-1 rounded-control bg-subtle p-1"
          >
            {(
              [
                {
                  key: "media",
                  label: `${t("chat.ops.mediaTab")} (${formatTabCount(sharedImages.length, hasMoreImages)})`,
                },
                {
                  key: "files",
                  label: `${t("chat.ops.filesTab")} (${formatTabCount(sharedDocuments.length, hasMoreDocuments)})`,
                },
                {
                  key: "links",
                  label: `${t("chat.ops.linksTab")} (${formatTabCount(sharedLinks.length, hasMoreLinks)})`,
                },
              ] as const
            ).map((tabOption) => {
              const isSelected = activeTab === tabOption.key;
              return (
                <button
                  key={tabOption.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tabOption.key)}
                  className={cn(
                    "focus-ring truncate rounded-control px-1.5 py-1 text-[11px] font-semibold transition-colors",
                    isSelected
                      ? "bg-surface text-brand-strong shadow-xs"
                      : "text-secondary hover:text-primary",
                  )}
                >
                  {tabOption.label}
                </button>
              );
            })}
          </div>

          {activeTab === "media" ? (
            imagesLoading && sharedImages.length === 0 ? (
              <div
                aria-label={t("chat.ops.mediaLoading")}
                className="grid grid-cols-3 gap-1.5"
              >
                {renderImageSkeletons(6)}
              </div>
            ) : imagesError ? (
              <p className="py-1 text-[11px] text-danger-strong">
                {t("chat.ops.mediaError")}
              </p>
            ) : sharedImages.length === 0 ? (
              <p className="py-1 text-[11px] text-secondary">
                {t("chat.ops.mediaEmpty")}
              </p>
            ) : (
              <div
                ref={scrollContainerRef}
                className="max-h-56 overflow-y-auto pr-0.5"
              >
                <div className="grid grid-cols-3 gap-1.5">
                  {sharedImages.map((imageItem) => {
                    const imageUrl = resolveImageUrl(imageItem);
                    return (
                      <button
                        key={imageItem.attachmentId}
                        type="button"
                        disabled={!imageUrl}
                        onClick={() => {
                          if (!imageUrl || !onOpenLightbox) return;
                          const lightboxItems: LightboxImageItem[] =
                            sharedImages
                              .map((entry) => {
                                const entryUrl = resolveImageUrl(entry);
                                if (!entryUrl) return null;
                                return {
                                  id: entry.attachmentId,
                                  url: entryUrl,
                                  filename: entry.originalFilename,
                                  sizeBytes: entry.sizeBytes,
                                };
                              })
                              .filter((entry): entry is LightboxImageItem =>
                                Boolean(entry),
                              );
                          const activeLightboxIndex = lightboxItems.findIndex(
                            (entry) => entry.id === imageItem.attachmentId,
                          );
                          if (activeLightboxIndex >= 0) {
                            onOpenLightbox(lightboxItems, activeLightboxIndex);
                          }
                        }}
                        title={imageItem.originalFilename}
                        className="focus-ring relative aspect-square overflow-hidden rounded-control border border-default bg-canvas transition-opacity hover:opacity-90"
                      >
                        {imageUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={imageUrl}
                            alt={imageItem.originalFilename}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="grid h-full w-full place-items-center text-secondary">
                            <ImageIcon
                              className="size-4 opacity-50"
                              aria-hidden="true"
                            />
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {loadingMoreImages ? renderImageSkeletons(3) : null}
                </div>
                {hasMoreImages ? (
                  <div
                    ref={loadMoreSentinelRef}
                    className="h-2 w-full"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            )
          ) : activeTab === "files" ? (
            documentsLoading && sharedDocuments.length === 0 ? (
              <div
                aria-label={t("chat.ops.filesLoading")}
                className="space-y-1.5"
              >
                {renderDocumentSkeletons(4)}
              </div>
            ) : documentsError ? (
              <p className="py-1 text-[11px] text-danger-strong">
                {t("chat.ops.filesError")}
              </p>
            ) : sharedDocuments.length === 0 ? (
              <p className="py-1 text-[11px] text-secondary">
                {t("chat.ops.filesEmpty")}
              </p>
            ) : (
              <div
                ref={scrollContainerRef}
                className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5"
              >
                {sharedDocuments.map((documentItem) => {
                  const viewerHref = roomId
                    ? `/chat-document-viewer?roomId=${encodeURIComponent(roomId)}&attachmentId=${encodeURIComponent(documentItem.attachmentId)}&filename=${encodeURIComponent(documentItem.originalFilename)}&contentType=${encodeURIComponent(documentItem.contentType)}&sizeBytes=${documentItem.sizeBytes}`
                    : "#";
                  return (
                    <div
                      key={documentItem.attachmentId}
                      className="flex items-center gap-2 rounded-control border border-default bg-canvas px-2.5 py-2"
                    >
                      <a
                        href={viewerHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="focus-ring flex min-w-0 flex-1 items-center gap-2 rounded-control hover:opacity-90"
                      >
                        <span className="grid size-7 shrink-0 place-items-center rounded-control bg-brand-soft text-brand-strong">
                          <FileText className="size-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-primary">
                            {documentItem.originalFilename}
                          </p>
                          <p className="truncate text-[10px] text-secondary">
                            {formatAttachmentFileSize(documentItem.sizeBytes)} ·{" "}
                            {formatSharedItemDate(
                              documentItem.createdAt,
                              locale,
                            )}
                          </p>
                        </div>
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          void handleDownloadDocument(
                            documentItem.attachmentId,
                            documentItem.originalFilename,
                          )
                        }
                        title={t("chat.attachments.download")}
                        aria-label={`${t("chat.attachments.download")}: ${documentItem.originalFilename}`}
                        className="focus-ring grid size-7 shrink-0 place-items-center rounded-control text-secondary hover:bg-subtle hover:text-primary"
                      >
                        <Download className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
                {loadingMoreDocuments ? renderDocumentSkeletons(2) : null}
                {hasMoreDocuments ? (
                  <div
                    ref={loadMoreSentinelRef}
                    className="h-2 w-full"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            )
          ) : linksLoading && sharedLinks.length === 0 ? (
            <div
              aria-label={t("chat.group.sharedLinksLoading")}
              className="space-y-1.5"
            >
              {renderLinkSkeletons(4)}
            </div>
          ) : linksError ? (
            <p className="py-1 text-[11px] text-danger-strong">
              {t("chat.group.sharedLinksError")}
            </p>
          ) : sharedLinks.length === 0 ? (
            <p className="py-1 text-[11px] text-secondary">
              {t("chat.group.sharedLinksEmpty")}
            </p>
          ) : (
            <div
              ref={scrollContainerRef}
              className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5"
            >
              {sharedLinks.map((linkItem, linkIndex) => (
                <a
                  key={`${linkItem.messageId}-${linkIndex}`}
                  href={linkItem.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t("chat.group.openExternalLink")}
                  className="focus-ring group/link flex items-start gap-2 rounded-control border border-default bg-canvas px-2.5 py-2 transition-colors hover:border-brand hover:bg-subtle"
                >
                  <Link2
                    className="mt-0.5 size-3.5 shrink-0 text-brand"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-primary group-hover/link:text-brand-strong">
                      {linkItem.domain}
                    </p>
                    <p className="truncate text-[11px] text-brand-strong">
                      {linkItem.url}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-secondary">
                      {(linkItem.senderDisplayName ||
                        t("chat.group.memberFallback")) +
                        " · " +
                        formatSharedItemDate(linkItem.createdAt, locale)}
                    </p>
                  </div>
                  <ExternalLink
                    className="mt-0.5 size-3 shrink-0 text-secondary group-hover/link:text-brand-strong"
                    aria-hidden="true"
                  />
                </a>
              ))}
              {loadingMoreLinks ? renderLinkSkeletons(2) : null}
              {hasMoreLinks ? (
                <div
                  ref={loadMoreSentinelRef}
                  className="h-2 w-full"
                  aria-hidden="true"
                />
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
