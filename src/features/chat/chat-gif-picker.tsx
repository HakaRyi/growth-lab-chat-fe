"use client";

import { AlertCircle, Loader2, Search, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
  type UIEvent,
} from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Skeleton } from "@/src/components/ui/skeleton";
import { chatApi, ChatRequestError } from "./chat-service";
import type { ChatGifItem } from "./types";

const GIF_PAGE_SIZE = 24;
const SEARCH_DEBOUNCE_MS = 300;

export function ChatGifPicker({
  open,
  triggerRef,
  onSelect,
  onClose,
}: {
  open: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onSelect: (gifItem: ChatGifItem) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [gifItems, setGifItems] = useState<ChatGifItem[]>([]);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!open) return;

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onClose();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose, triggerRef]);

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [searchInput]);

  const fetchGifPage = useCallback(
    async (queryText: string, offset: number, append: boolean) => {
      const currentSeq = ++requestSeqRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);

      try {
        const gifPage = queryText
          ? await chatApi.searchGifs(queryText, GIF_PAGE_SIZE, offset)
          : await chatApi.getTrendingGifs(GIF_PAGE_SIZE, offset);

        if (currentSeq !== requestSeqRef.current) {
          return;
        }

        const incomingItems = Array.isArray(gifPage.items) ? gifPage.items : [];
        setGifItems((previousItems) => {
          if (!append) {
            return incomingItems;
          }
          const seenIds = new Set(previousItems.map((existing) => existing.gifId));
          const merged = [...previousItems];
          for (const candidate of incomingItems) {
            if (!seenIds.has(candidate.gifId)) {
              seenIds.add(candidate.gifId);
              merged.push(candidate);
            }
          }
          return merged;
        });
        setNextOffset(offset + incomingItems.length);
        setHasMore(Boolean(gifPage.hasMore));
      } catch (err) {
        if (currentSeq !== requestSeqRef.current) {
          return;
        }
        const message =
          err instanceof ChatRequestError && err.errorCode === "GIF_NOT_CONFIGURED"
            ? t("chat.gif.notConfigured")
            : t("chat.gif.loadError");
        setErrorMessage(message);
      } finally {
        if (currentSeq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [t],
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      void fetchGifPage(debouncedQuery, 0, false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, debouncedQuery, reloadNonce, fetchGifPage]);

  function handleLoadMore() {
    if (!hasMore || loading || loadingMore) return;
    void fetchGifPage(debouncedQuery, nextOffset, true);
  }

  function handleGridScroll(event: UIEvent<HTMLDivElement>) {
    if (!hasMore || loading || loadingMore) return;
    const container = event.currentTarget;
    if (container.scrollHeight - container.scrollTop - container.clientHeight < 80) {
      handleLoadMore();
    }
  }

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={t("chat.gif.openPicker")}
      className="absolute bottom-full left-0 z-30 mb-2 flex w-[min(360px,calc(100vw-2rem))] flex-col overflow-hidden rounded-modal border border-default bg-surface shadow-elevated"
    >
      <div className="border-b border-default p-2.5">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-2.5 size-4 text-muted"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={t("chat.gif.searchPlaceholder")}
            aria-label={t("chat.gif.searchPlaceholder")}
            className="h-9 w-full rounded-input border border-default bg-canvas pl-8 pr-8 text-sm text-primary placeholder:text-muted focus:border-brand focus:outline-none"
          />
          {searchInput ? (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setDebouncedQuery("");
              }}
              aria-label={t("chat.search.clear")}
              className="focus-ring absolute right-1.5 inline-flex size-6 items-center justify-center rounded text-secondary hover:bg-surface hover:text-primary"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {!debouncedQuery ? (
          <p className="mt-1.5 text-[11px] font-medium text-muted">
            {t("chat.gif.trending")}
          </p>
        ) : null}
      </div>

      <div
        onScroll={handleGridScroll}
        className="h-[300px] overflow-y-auto p-2"
      >
        {loading && gifItems.length === 0 ? (
          <div className="grid grid-cols-2 gap-1.5" aria-label={t("chat.gif.loading")}>
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="aspect-[4/3] w-full rounded-card" />
            ))}
          </div>
        ) : errorMessage && gifItems.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
            <AlertCircle className="size-6 text-danger" aria-hidden="true" />
            <p className="text-xs text-secondary">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((prev) => prev + 1)}
              className="focus-ring rounded-button border border-default bg-canvas px-3 py-1.5 text-xs font-medium text-primary hover:bg-surface"
            >
              {t("chat.gif.retry")}
            </button>
          </div>
        ) : gifItems.length === 0 ? (
          <div className="flex h-full items-center justify-center px-4 text-center">
            <p className="text-xs text-muted">{t("chat.gif.empty")}</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              {gifItems.map((gifItem) => (
                <button
                  key={gifItem.gifId}
                  type="button"
                  onClick={() => onSelect(gifItem)}
                  title={gifItem.title ?? t("chat.gif.fallbackLabel")}
                  aria-label={gifItem.title ?? t("chat.gif.fallbackLabel")}
                  className="focus-ring group relative aspect-[4/3] w-full overflow-hidden rounded-card border border-default bg-canvas text-left transition hover:border-brand"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={gifItem.previewUrl}
                    alt={gifItem.title ?? "GIF"}
                    loading="lazy"
                    className="size-full object-cover transition-transform duration-150 group-hover:scale-[1.03]"
                  />
                </button>
              ))}
            </div>

            {errorMessage ? (
              <p className="mt-2 text-center text-xs text-danger">
                {errorMessage}
              </p>
            ) : null}

            {hasMore ? (
              <div className="mt-2 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={handleLoadMore}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-button border border-default bg-canvas px-3 py-1 text-xs font-medium text-secondary hover:text-primary disabled:opacity-60"
                >
                  {loadingMore ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : null}
                  <span>{t("chat.gif.loadMore")}</span>
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="flex items-center justify-end border-t border-default bg-canvas px-2.5 py-1.5">
        <span className="text-[10px] font-medium tracking-wide text-muted">
          {t("chat.gif.poweredBy")}
        </span>
      </div>
    </div>
  );
}
