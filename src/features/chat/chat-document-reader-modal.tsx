"use client";

import {
  Check,
  Download,
  File as FileIcon,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  Search,
  Send,
  Share2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { cn } from "@/src/lib/utils";
import {
  getAttachmentDownloadUrl,
  invalidateAttachmentUrlCache,
  presignAttachmentUpload,
  uploadFileToPresignedUrl,
} from "./chat-attachment-service";
import { formatAttachmentFileSize } from "./chat-media-upload";
import {
  chatApi,
  generateClientMessageId,
  publishChatDmRoomsChanged,
} from "./chat-service";
import { groupChatApi } from "./group-chat-service";
import type { ChatRoomSummary } from "./group-types";
import type { DirectMessageRoom } from "./types";

export interface DocumentPreviewItem {
  attachmentId: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
}

type PreviewKind = "pdf" | "text" | "csv" | "docx" | "excel" | "unsupported";

interface ParsedSheetData {
  name: string;
  rows: string[][];
  truncated: boolean;
}

type PreviewContent =
  | { kind: "pdf"; pdfUrl: string }
  | { kind: "text"; text: string; truncated: boolean }
  | { kind: "csv"; rows: string[][]; truncated: boolean }
  | { kind: "docx"; sanitizedHtml: string }
  | { kind: "excel"; sheets: ParsedSheetData[] }
  | { kind: "unsupported" };

interface ForwardTargetRoom {
  roomId: string;
  label: string;
  subtitle: string;
  roomKind: "DM" | "GROUP";
}

const MAX_TEXT_PREVIEW_CHARS = 300_000;
const MAX_TABLE_PREVIEW_ROWS = 300;
const MAX_TABLE_PREVIEW_COLS = 40;
const MAX_FORWARD_NOTE_CHARS = 500;

function resolvePreviewKind(contentType: string, filename: string): PreviewKind {
  const mime = contentType.toLowerCase();
  const lowerFilename = filename.toLowerCase();
  if (mime === "application/pdf" || lowerFilename.endsWith(".pdf")) {
    return "pdf";
  }
  if (
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lowerFilename.endsWith(".docx")
  ) {
    return "docx";
  }
  if (
    mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mime === "application/vnd.ms-excel" ||
    lowerFilename.endsWith(".xlsx") ||
    lowerFilename.endsWith(".xls")
  ) {
    return "excel";
  }
  if (mime === "text/csv" || lowerFilename.endsWith(".csv")) {
    return "csv";
  }
  if (mime === "text/plain" || lowerFilename.endsWith(".txt")) {
    return "text";
  }
  return "unsupported";
}

function resolveFileBadge(contentType: string, filename: string): string {
  const mime = contentType.toLowerCase();
  const lowerFilename = filename.toLowerCase();
  if (mime === "application/pdf" || lowerFilename.endsWith(".pdf")) return "PDF";
  if (lowerFilename.endsWith(".docx")) return "DOCX";
  if (mime === "application/msword" || lowerFilename.endsWith(".doc")) return "DOC";
  if (lowerFilename.endsWith(".xlsx")) return "XLSX";
  if (lowerFilename.endsWith(".xls")) return "XLS";
  if (mime === "text/csv" || lowerFilename.endsWith(".csv")) return "CSV";
  if (mime === "text/plain" || lowerFilename.endsWith(".txt")) return "TXT";
  if (lowerFilename.endsWith(".pptx")) return "PPTX";
  if (lowerFilename.endsWith(".ppt")) return "PPT";
  if (mime.includes("zip") || lowerFilename.endsWith(".zip")) return "ZIP";
  return "FILE";
}

function parseCsvRows(rawCsv: string): { rows: string[][]; truncated: boolean } {
  const parsedRows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;
  let truncated = false;

  const normalizedInput = rawCsv.replace(/^\uFEFF/, "");
  for (let index = 0; index < normalizedInput.length; index++) {
    const char = normalizedInput[index];
    const nextChar = normalizedInput[index + 1];

    if (inQuotes) {
      if (char === "\"" && nextChar === "\"") {
        currentCell += "\"";
        index += 1;
      } else if (char === "\"") {
        inQuotes = false;
      } else {
        currentCell += char;
      }
      continue;
    }

    if (char === "\"") {
      inQuotes = true;
    } else if (char === ",") {
      if (currentRow.length < MAX_TABLE_PREVIEW_COLS) {
        currentRow.push(currentCell);
      } else {
        truncated = true;
      }
      currentCell = "";
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }
      if (currentRow.length < MAX_TABLE_PREVIEW_COLS) {
        currentRow.push(currentCell);
      } else {
        truncated = true;
      }
      parsedRows.push(currentRow);
      currentRow = [];
      currentCell = "";
      if (parsedRows.length >= MAX_TABLE_PREVIEW_ROWS) {
        truncated = index < normalizedInput.length - 1;
        break;
      }
    } else {
      currentCell += char;
    }
  }

  if (parsedRows.length < MAX_TABLE_PREVIEW_ROWS && (currentCell.length > 0 || currentRow.length > 0)) {
    if (currentRow.length < MAX_TABLE_PREVIEW_COLS) {
      currentRow.push(currentCell);
    } else {
      truncated = true;
    }
    parsedRows.push(currentRow);
  }

  return { rows: parsedRows, truncated };
}

function triggerBrowserDownload(objectUrl: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function ChatDocumentReaderModal({
  roomId,
  item,
  onClose,
  mode = "modal",
}: {
  roomId: string;
  item: DocumentPreviewItem | null;
  onClose: () => void;
  mode?: "modal" | "page";
}) {
  if (!item) {
    return null;
  }

  return (
    <ChatDocumentReaderDialog
      key={`${roomId}:${item.attachmentId}`}
      roomId={roomId}
      activeItem={item}
      onClose={onClose}
      mode={mode}
    />
  );
}

function ChatDocumentReaderDialog({
  roomId,
  activeItem,
  onClose,
  mode,
}: {
  roomId: string;
  activeItem: DocumentPreviewItem;
  onClose: () => void;
  mode: "modal" | "page";
}) {
  const { t } = useI18n();
  const initialPreviewKind = resolvePreviewKind(
    activeItem.contentType,
    activeItem.filename,
  );
  const [previewState, setPreviewState] = useState<{
    status: "loading" | "ready" | "error";
    content: PreviewContent | null;
  }>(() =>
    initialPreviewKind === "unsupported"
      ? { status: "ready", content: { kind: "unsupported" } }
      : { status: "loading", content: null },
  );
  const [activeSheetIndex, setActiveSheetIndex] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const [shareOpen, setShareOpen] = useState(false);
  const [loadingTargets, setLoadingTargets] = useState(false);
  const [targetRooms, setTargetRooms] = useState<ForwardTargetRoom[]>([]);
  const [targetSearch, setTargetSearch] = useState("");
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>([]);
  const [forwardNote, setForwardNote] = useState("");
  const [forwarding, setForwarding] = useState(false);
  const [forwardStatus, setForwardStatus] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const cachedBlobRef = useRef<{ attachmentId: string; blob: Blob } | null>(
    null,
  );
  const pdfObjectUrlRef = useRef<string | null>(null);

  const revokePdfUrl = useCallback(() => {
    if (pdfObjectUrlRef.current) {
      URL.revokeObjectURL(pdfObjectUrlRef.current);
      pdfObjectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    const previewKind = resolvePreviewKind(
      activeItem.contentType,
      activeItem.filename,
    );
    if (previewKind === "unsupported") {
      return;
    }

    let cancelled = false;

    async function loadPreview() {
      try {
        const downloadUrl = await getAttachmentDownloadUrl(
          roomId,
          activeItem.attachmentId,
        );
        const fileResponse = await fetch(downloadUrl);
        if (!fileResponse.ok) {
          throw new Error(`HTTP ${fileResponse.status}`);
        }
        const arrayBuffer = await fileResponse.arrayBuffer();
        if (cancelled) return;

        cachedBlobRef.current = {
          attachmentId: activeItem.attachmentId,
          blob: new Blob([arrayBuffer], {
            type: activeItem.contentType || "application/octet-stream",
          }),
        };

        if (previewKind === "pdf") {
          const pdfBlob = new Blob([arrayBuffer], { type: "application/pdf" });
          const nextPdfUrl = URL.createObjectURL(pdfBlob);
          if (cancelled) {
            URL.revokeObjectURL(nextPdfUrl);
            return;
          }
          pdfObjectUrlRef.current = nextPdfUrl;
          setPreviewState({
            status: "ready",
            content: { kind: "pdf", pdfUrl: nextPdfUrl },
          });
        } else if (previewKind === "text") {
          const decodedText = new TextDecoder("utf-8", { fatal: false }).decode(
            arrayBuffer,
          );
          const truncated = decodedText.length > MAX_TEXT_PREVIEW_CHARS;
          setPreviewState({
            status: "ready",
            content: {
              kind: "text",
              text: truncated
                ? decodedText.slice(0, MAX_TEXT_PREVIEW_CHARS)
                : decodedText,
              truncated,
            },
          });
        } else if (previewKind === "csv") {
          const decodedCsv = new TextDecoder("utf-8", { fatal: false }).decode(
            arrayBuffer,
          );
          const { rows, truncated } = parseCsvRows(decodedCsv);
          setPreviewState({
            status: "ready",
            content: { kind: "csv", rows, truncated },
          });
        } else if (previewKind === "docx") {
          const mammothModule = await import("mammoth");
          const domPurifyModule = await import("dompurify");
          const conversionResult = await mammothModule.convertToHtml({
            arrayBuffer,
          });
          if (cancelled) return;
          const sanitizedHtml = domPurifyModule.default.sanitize(
            conversionResult.value,
            {
              FORBID_TAGS: [
                "script",
                "iframe",
                "object",
                "embed",
                "form",
                "style",
              ],
              FORBID_ATTR: ["onerror", "onload", "onclick", "style"],
            },
          );
          setPreviewState({
            status: "ready",
            content: { kind: "docx", sanitizedHtml },
          });
        } else if (previewKind === "excel") {
          const xlsxModule = await import("xlsx");
          const workbook = xlsxModule.read(arrayBuffer, { type: "array" });
          if (cancelled) return;
          const sheets: ParsedSheetData[] = workbook.SheetNames.map(
            (sheetName) => {
              const worksheet = workbook.Sheets[sheetName];
              const rawRows = xlsxModule.utils.sheet_to_json<unknown[]>(
                worksheet,
                { header: 1, defval: "" },
              );
              const rowsTruncated = rawRows.length > MAX_TABLE_PREVIEW_ROWS;
              let colsTruncated = false;
              const formattedRows = rawRows
                .slice(0, MAX_TABLE_PREVIEW_ROWS)
                .map((rawRow) => {
                  const rowArray = Array.isArray(rawRow) ? rawRow : [];
                  if (rowArray.length > MAX_TABLE_PREVIEW_COLS) {
                    colsTruncated = true;
                  }
                  return rowArray
                    .slice(0, MAX_TABLE_PREVIEW_COLS)
                    .map((cell) => (cell == null ? "" : String(cell)));
                });
              return {
                name: sheetName,
                rows: formattedRows,
                truncated: rowsTruncated || colsTruncated,
              };
            },
          );
          setPreviewState({
            status: "ready",
            content: { kind: "excel", sheets },
          });
        }
      } catch {
        if (!cancelled) {
          invalidateAttachmentUrlCache(roomId, activeItem.attachmentId);
          setPreviewState({ status: "error", content: null });
        }
      }
    }

    void loadPreview();

    return () => {
      cancelled = true;
      revokePdfUrl();
    };
  }, [roomId, activeItem, revokePdfUrl]);

  useEffect(() => {
    if (mode !== "page") return;
    document.title = activeItem.filename;
  }, [mode, activeItem.filename]);

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (shareOpen) {
          event.preventDefault();
          setShareOpen(false);
        } else if (mode === "modal") {
          event.preventDefault();
          onClose();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shareOpen, mode, onClose]);

  async function handleToggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Ignore browser fullscreen denial.
    }
  }

  async function loadForwardTargets() {
    setLoadingTargets(true);
    try {
      const [dmResult, groupResult] = await Promise.allSettled([
        chatApi.listDirectMessages(0, 50),
        groupChatApi.listGroups(null, { archived: false, page: 0, size: 50 }),
      ]);

      const combinedRooms: ForwardTargetRoom[] = [];
      const seenIds = new Set<string>();

      if (dmResult.status === "fulfilled") {
        for (const dmRoom of dmResult.value.items as DirectMessageRoom[]) {
          if (seenIds.has(dmRoom.roomId)) continue;
          if (dmRoom.peerAccount && !dmRoom.peerAccount.enabled) continue;
          seenIds.add(dmRoom.roomId);
          const roomLabel = dmRoom.isSelfChat
            ? t("chat.attachments.selfChatLabel")
            : dmRoom.peerAccount?.displayName ||
              dmRoom.peerAccount?.email ||
              t("chat.attachments.forwardDmLabel");
          const roomSubtitle = dmRoom.isSelfChat
            ? t("chat.attachments.forwardDmLabel")
            : dmRoom.peerAccount?.email || t("chat.attachments.forwardDmLabel");
          combinedRooms.push({
            roomId: dmRoom.roomId,
            label: roomLabel,
            subtitle: roomSubtitle,
            roomKind: "DM",
          });
        }
      }

      if (groupResult.status === "fulfilled") {
        for (const groupRoom of groupResult.value.items as ChatRoomSummary[]) {
          if (seenIds.has(groupRoom.roomId) || groupRoom.archived) continue;
          seenIds.add(groupRoom.roomId);
          combinedRooms.push({
            roomId: groupRoom.roomId,
            label: groupRoom.name || t("chat.attachments.forwardGroupLabel"),
            subtitle: t("chat.attachments.forwardGroupLabel"),
            roomKind: "GROUP",
          });
        }
      }

      setTargetRooms(combinedRooms);
    } finally {
      setLoadingTargets(false);
    }
  }

  function handleToggleShare() {
    const nextOpen = !shareOpen;
    setShareOpen(nextOpen);
    if (nextOpen && targetRooms.length === 0 && !loadingTargets) {
      void loadForwardTargets();
    }
  }

  const filteredTargetRooms = useMemo(() => {
    const query = targetSearch.trim().toLowerCase();
    if (!query) return targetRooms;
    return targetRooms.filter(
      (targetRoom) =>
        targetRoom.label.toLowerCase().includes(query) ||
        targetRoom.subtitle.toLowerCase().includes(query),
    );
  }, [targetRooms, targetSearch]);

  const loadingPreview = previewState.status === "loading";
  const previewError = previewState.status === "error";
  const previewContent = previewState.content;
  const fileBadge = resolveFileBadge(
    activeItem.contentType,
    activeItem.filename,
  );

  async function resolveCachedOrRemoteBlob(): Promise<Blob> {
    if (
      cachedBlobRef.current &&
      cachedBlobRef.current.attachmentId === activeItem.attachmentId
    ) {
      return cachedBlobRef.current.blob;
    }
    const downloadUrl = await getAttachmentDownloadUrl(
      roomId,
      activeItem.attachmentId,
    );
    const fileResponse = await fetch(downloadUrl);
    if (!fileResponse.ok) {
      throw new Error(`HTTP ${fileResponse.status}`);
    }
    const blob = await fileResponse.blob();
    cachedBlobRef.current = { attachmentId: activeItem.attachmentId, blob };
    return blob;
  }

  async function handleDownload() {
    if (downloading) return;
    setDownloading(true);
    try {
      const blob = await resolveCachedOrRemoteBlob();
      const objectUrl = URL.createObjectURL(blob);
      triggerBrowserDownload(objectUrl, activeItem.filename);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      invalidateAttachmentUrlCache(roomId, activeItem.attachmentId);
      setForwardStatus({
        tone: "error",
        message: t("chat.attachments.downloadFailed"),
      });
    } finally {
      setDownloading(false);
    }
  }

  function toggleTargetRoom(targetRoomId: string) {
    setSelectedRoomIds((prev) =>
      prev.includes(targetRoomId)
        ? prev.filter((id) => id !== targetRoomId)
        : [...prev, targetRoomId],
    );
    if (forwardStatus) {
      setForwardStatus(null);
    }
  }

  async function handleForwardSubmit() {
    if (forwarding || selectedRoomIds.length === 0) return;
    setForwarding(true);
    setForwardStatus(null);

    try {
      const sourceBlob = await resolveCachedOrRemoteBlob();
      const mimeType = activeItem.contentType || "application/octet-stream";
      const fileToForward = new File([sourceBlob], activeItem.filename, {
        type: mimeType,
      });
      const trimmedNote = forwardNote.trim() || null;

      let successCount = 0;
      let failureCount = 0;
      let dmSucceeded = false;

      for (const targetRoomId of selectedRoomIds) {
        try {
          const presignResponse = await presignAttachmentUpload(targetRoomId, {
            originalFilename: fileToForward.name,
            contentType: mimeType,
            sizeBytes: fileToForward.size,
          });
          await uploadFileToPresignedUrl(
            presignResponse.uploadUrl,
            fileToForward,
            mimeType,
          );
          await chatApi.sendRoomMessage(targetRoomId, {
            clientMessageId: generateClientMessageId(),
            content: trimmedNote,
            attachmentIds: [presignResponse.attachmentId],
          });
          successCount += 1;
          const targetRoom = targetRooms.find(
            (roomItem) => roomItem.roomId === targetRoomId,
          );
          if (targetRoom?.roomKind === "DM") {
            dmSucceeded = true;
          }
        } catch {
          failureCount += 1;
        }
      }

      if (dmSucceeded) {
        publishChatDmRoomsChanged();
      }

      if (failureCount === 0) {
        setSelectedRoomIds([]);
        setForwardNote("");
        setForwardStatus({
          tone: "success",
          message: t("chat.attachments.forwardSuccess"),
        });
      } else if (successCount > 0) {
        setForwardStatus({
          tone: "error",
          message: t("chat.attachments.forwardPartialError"),
        });
      } else {
        setForwardStatus({
          tone: "error",
          message: t("chat.attachments.forwardError"),
        });
      }
    } catch {
      setForwardStatus({
        tone: "error",
        message: t("chat.attachments.forwardError"),
      });
    } finally {
      setForwarding(false);
    }
  }

  function renderTableRows(rows: string[][], truncated: boolean) {
    if (rows.length === 0) {
      return (
        <div className="flex h-full items-center justify-center p-8 text-sm text-secondary">
          {t("chat.attachments.emptySheet")}
        </div>
      );
    }

    const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 0);
    const headerRow = rows[0] ?? [];
    const bodyRows = rows.slice(1);

    return (
      <div className="flex h-full flex-col gap-2">
        {truncated ? (
          <div className="rounded-control border border-default bg-subtle px-3 py-1.5 text-xs text-secondary">
            {t("chat.attachments.previewTruncated")}
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-auto rounded-control border border-default bg-surface">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-subtle text-primary">
              <tr>
                {Array.from({ length: maxCols }).map((_, colIndex) => (
                  <th
                    key={colIndex}
                    className="border-b border-r border-default px-3 py-2 font-semibold whitespace-nowrap last:border-r-0"
                  >
                    {headerRow[colIndex] ?? ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rowIndex) => (
                <tr
                  key={rowIndex}
                  className="odd:bg-surface even:bg-subtle/40 hover:bg-subtle/70"
                >
                  {Array.from({ length: maxCols }).map((_, colIndex) => (
                    <td
                      key={colIndex}
                      className="border-b border-r border-default px-3 py-1.5 text-primary whitespace-nowrap last:border-r-0"
                    >
                      {row[colIndex] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const activeExcelSheet =
    previewContent?.kind === "excel"
      ? previewContent.sheets[activeSheetIndex] ?? previewContent.sheets[0]
      : null;

  const readerContent = (
    <div
      ref={containerRef}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "flex flex-col overflow-hidden bg-surface",
        mode === "page"
          ? "h-screen w-screen"
          : "h-[88vh] w-full max-w-6xl rounded-modal border border-default shadow-elevated",
      )}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-default bg-surface px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-control bg-brand-soft px-2 py-1 text-[11px] font-semibold text-brand-strong">
            {fileBadge === "XLSX" || fileBadge === "XLS" || fileBadge === "CSV" ? (
              <FileSpreadsheet className="size-3.5" aria-hidden="true" />
            ) : fileBadge === "ZIP" ? (
              <FileArchive className="size-3.5" aria-hidden="true" />
            ) : fileBadge === "FILE" ? (
              <FileIcon className="size-3.5" aria-hidden="true" />
            ) : (
              <FileText className="size-3.5" aria-hidden="true" />
            )}
            <span>{fileBadge}</span>
          </span>
          <div className="min-w-0">
            <p
              className="truncate text-sm font-semibold text-primary"
              title={activeItem.filename}
            >
              {activeItem.filename}
            </p>
            <p className="text-xs text-secondary">
              {formatAttachmentFileSize(activeItem.sizeBytes)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleToggleShare}
            className={cn(
              "focus-ring inline-flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-xs font-medium transition-colors",
              shareOpen
                ? "border-brand bg-brand-soft text-brand-strong"
                : "border-default bg-subtle text-primary hover:bg-canvas",
            )}
          >
            <Share2 className="size-3.5" aria-hidden="true" />
            <span>{t("chat.attachments.share")}</span>
          </button>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload()}
            className="focus-ring inline-flex items-center gap-1.5 rounded-control border border-default bg-subtle px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-3.5" aria-hidden="true" />
            )}
            <span>{t("chat.attachments.download")}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            title={
              isFullscreen
                ? t("chat.attachments.exitFullscreen")
                : t("chat.attachments.enterFullscreen")
            }
            aria-label={
              isFullscreen
                ? t("chat.attachments.exitFullscreen")
                : t("chat.attachments.enterFullscreen")
            }
            className="focus-ring grid size-8 place-items-center rounded-full text-secondary transition-colors hover:bg-subtle hover:text-primary"
          >
            {isFullscreen ? (
              <Minimize2 className="size-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="size-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            title={t("chat.attachments.closeReader")}
            aria-label={t("chat.attachments.closeReader")}
            className="focus-ring grid size-8 place-items-center rounded-full text-secondary transition-colors hover:bg-subtle hover:text-primary"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="min-h-0 flex-1 overflow-auto bg-canvas p-4">
            {loadingPreview ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-secondary">
                <Loader2 className="size-6 animate-spin" aria-hidden="true" />
                <span>{t("chat.attachments.loadingDocument")}</span>
              </div>
            ) : previewError ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <FileIcon className="size-10 text-secondary" aria-hidden="true" />
                <p className="max-w-md text-sm text-secondary">
                  {t("chat.attachments.previewFailed")}
                </p>
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-control bg-brand px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  <span>{t("chat.attachments.download")}</span>
                </button>
              </div>
            ) : previewContent?.kind === "pdf" ? (
              <iframe
                src={previewContent.pdfUrl}
                title={activeItem.filename}
                className="h-full min-h-[60vh] w-full rounded-control border border-default bg-white"
              />
            ) : previewContent?.kind === "text" ? (
              <div className="space-y-2">
                {previewContent.truncated ? (
                  <div className="rounded-control border border-default bg-subtle px-3 py-1.5 text-xs text-secondary">
                    {t("chat.attachments.previewTruncated")}
                  </div>
                ) : null}
                <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-control border border-default bg-surface p-4 font-mono text-xs leading-relaxed text-primary">
                  {previewContent.text}
                </pre>
              </div>
            ) : previewContent?.kind === "csv" ? (
              renderTableRows(previewContent.rows, previewContent.truncated)
            ) : previewContent?.kind === "docx" ? (
              <div className="mx-auto max-w-3xl rounded-control border border-default bg-surface p-6 text-sm leading-relaxed text-primary shadow-card [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:mt-3 [&_h3]:text-base [&_h3]:font-semibold [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2.5 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-default [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:border [&_th]:border-default [&_th]:bg-subtle [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:font-semibold [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5">
                <div
                  dangerouslySetInnerHTML={{
                    __html: previewContent.sanitizedHtml,
                  }}
                />
              </div>
            ) : previewContent?.kind === "excel" ? (
              <div className="flex h-full flex-col gap-2">
                {previewContent.sheets.length > 1 ? (
                  <div className="flex shrink-0 gap-1.5 overflow-x-auto pb-1">
                    {previewContent.sheets.map((sheet, index) => (
                      <button
                        key={sheet.name}
                        type="button"
                        onClick={() => setActiveSheetIndex(index)}
                        className={cn(
                          "focus-ring shrink-0 rounded-control border px-3 py-1 text-xs font-medium transition-colors",
                          index === activeSheetIndex
                            ? "border-brand bg-brand-soft text-brand-strong"
                            : "border-default bg-surface text-secondary hover:bg-subtle hover:text-primary",
                        )}
                      >
                        {sheet.name}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="min-h-0 flex-1">
                  {activeExcelSheet
                    ? renderTableRows(
                        activeExcelSheet.rows,
                        activeExcelSheet.truncated,
                      )
                    : null}
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <div className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand-strong">
                  <FileText className="size-7" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-primary">
                  {activeItem.filename}
                </p>
                <p className="max-w-md text-xs text-secondary">
                  {t("chat.attachments.previewUnavailable")}
                </p>
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-control bg-brand px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  <span>{t("chat.attachments.download")}</span>
                </button>
              </div>
            )}
          </div>

          {shareOpen ? (
            <aside className="flex h-72 w-full shrink-0 flex-col border-t border-default bg-surface md:h-auto md:w-80 md:border-l md:border-t-0">
              <div className="flex items-center justify-between border-b border-default px-4 py-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary">
                  {t("chat.attachments.forwardTitle")}
                </h3>
                <button
                  type="button"
                  onClick={() => setShareOpen(false)}
                  aria-label={t("chat.attachments.closeReader")}
                  className="focus-ring grid size-6 place-items-center rounded-full text-secondary hover:bg-subtle hover:text-primary"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="border-b border-default p-3">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-secondary"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={targetSearch}
                    onChange={(event) => setTargetSearch(event.target.value)}
                    placeholder={t("chat.attachments.forwardSearchPlaceholder")}
                    className="focus-ring w-full rounded-control border border-default bg-subtle py-1.5 pl-8 pr-3 text-xs text-primary placeholder:text-secondary"
                  />
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {loadingTargets ? (
                  <div className="flex h-24 items-center justify-center text-secondary">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  </div>
                ) : filteredTargetRooms.length === 0 ? (
                  <p className="p-3 text-center text-xs text-secondary">
                    {t("chat.attachments.forwardNoRooms")}
                  </p>
                ) : (
                  <div className="space-y-1">
                    {filteredTargetRooms.map((targetRoom) => {
                      const isSelected = selectedRoomIds.includes(
                        targetRoom.roomId,
                      );
                      return (
                        <button
                          key={targetRoom.roomId}
                          type="button"
                          onClick={() => toggleTargetRoom(targetRoom.roomId)}
                          className={cn(
                            "focus-ring flex w-full items-center justify-between gap-2 rounded-control px-2.5 py-2 text-left transition-colors",
                            isSelected
                              ? "bg-brand-soft text-brand-strong"
                              : "hover:bg-subtle",
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-primary">
                              {targetRoom.label}
                            </p>
                            <p className="truncate text-[11px] text-secondary">
                              {targetRoom.subtitle}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "grid size-4 shrink-0 place-items-center rounded border",
                              isSelected
                                ? "border-brand bg-brand text-white"
                                : "border-default bg-surface",
                            )}
                          >
                            {isSelected ? (
                              <Check className="size-3" aria-hidden="true" />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-default p-3">
                <textarea
                  rows={2}
                  maxLength={MAX_FORWARD_NOTE_CHARS}
                  value={forwardNote}
                  onChange={(event) => setForwardNote(event.target.value)}
                  placeholder={t("chat.attachments.forwardNotePlaceholder")}
                  className="focus-ring w-full resize-none rounded-control border border-default bg-subtle px-2.5 py-1.5 text-xs text-primary placeholder:text-secondary"
                />

                {forwardStatus ? (
                  <p
                    className={cn(
                      "text-xs",
                      forwardStatus.tone === "success"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-danger",
                    )}
                  >
                    {forwardStatus.message}
                  </p>
                ) : null}

                <button
                  type="button"
                  disabled={forwarding || selectedRoomIds.length === 0}
                  onClick={() => void handleForwardSubmit()}
                  className="focus-ring inline-flex w-full items-center justify-center gap-1.5 rounded-control bg-brand px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {forwarding ? (
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Send className="size-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {forwarding
                      ? t("chat.attachments.forwarding")
                      : `${t("chat.attachments.forwardSubmit")}${selectedRoomIds.length > 0 ? ` (${selectedRoomIds.length})` : ""}`}
                  </span>
                </button>
              </div>
            </aside>
          ) : null}
        </div>
      </div>
  );

  if (mode === "page") {
    return readerContent;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeItem.filename}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs sm:p-6"
    >
      {readerContent}
    </div>
  );
}
