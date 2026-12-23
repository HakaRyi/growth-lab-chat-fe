import { chatAttachmentApi } from "./chat-attachment-service";
import { ChatRequestError } from "./chat-service";
import type {
  ChatAttachmentMediaKind,
  ChatAttachmentSummary,
  LocalPendingAttachment,
  LocalPendingImageAttachment,
} from "./types";

export const CHAT_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const CHAT_MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
export const CHAT_MAX_MESSAGE_ATTACHMENTS = 5;
export const CHAT_MAX_ATTACHMENTS_PER_MESSAGE = CHAT_MAX_MESSAGE_ATTACHMENTS;
export const CHAT_MAX_CHANNEL_POST_ATTACHMENTS = 10;

const IMAGE_COMPRESSION_THRESHOLD_BYTES = 200 * 1024;
const IMAGE_MAX_DIMENSION_PX = 1920;
const IMAGE_WEBP_QUALITY = 0.82;

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const COMPRESSIBLE_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const ALLOWED_DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "application/zip",
  "application/x-zip-compressed",
]);

const BLOCKED_EXTENSIONS = [".svg", ".html", ".htm", ".exe", ".bat", ".sh", ".js"];

export const CHAT_ATTACHMENT_INPUT_ACCEPT =
  ".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,image/jpeg,image/png,image/webp,image/gif,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/csv,application/zip,application/x-zip-compressed";

const EXTENSION_TO_MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".zip": "application/zip",
};

const ALLOWED_EXTENSIONS_BY_MIME: Record<string, string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
  "application/pdf": [".pdf"],
  "application/msword": [".doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.ms-excel": [".xls"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "application/vnd.ms-powerpoint": [".ppt"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
  "text/plain": [".txt"],
  "text/csv": [".csv"],
  "application/zip": [".zip"],
  "application/x-zip-compressed": [".zip"],
};

export type ImageValidationError = "type" | "size" | null;
export type AttachmentValidationError =
  | "type"
  | "image-size"
  | "document-size"
  | null;

function extractLowerExtension(filename: string): string | null {
  const lowerName = filename.trim().toLowerCase();
  const dotIdx = lowerName.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx >= lowerName.length - 1) {
    return null;
  }
  return lowerName.slice(dotIdx);
}

export function resolveAttachmentMimeType(file: File): string {
  const declaredMime = (file.type || "").split(";")[0].trim().toLowerCase();
  if (declaredMime) {
    return declaredMime;
  }
  const extension = extractLowerExtension(file.name);
  return extension ? (EXTENSION_TO_MIME_MAP[extension] ?? "") : "";
}

function hasAllowedExtensionForMime(filename: string, mime: string): boolean {
  const extension = extractLowerExtension(filename);
  const allowedExtensions = ALLOWED_EXTENSIONS_BY_MIME[mime];
  if (!extension || !allowedExtensions) {
    return false;
  }
  return allowedExtensions.includes(extension);
}

export function validateChatAttachmentFile(
  file: File,
): AttachmentValidationError {
  const lowerName = file.name.toLowerCase();
  if (BLOCKED_EXTENSIONS.some((extension) => lowerName.endsWith(extension))) {
    return "type";
  }
  const mime = resolveAttachmentMimeType(file);
  if (!hasAllowedExtensionForMime(file.name, mime)) {
    return "type";
  }
  if (ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    if (file.size <= 0 || file.size > CHAT_MAX_IMAGE_BYTES) {
      return "image-size";
    }
    return null;
  }
  if (ALLOWED_DOCUMENT_MIME_TYPES.has(mime)) {
    if (file.size <= 0 || file.size > CHAT_MAX_DOCUMENT_BYTES) {
      return "document-size";
    }
    return null;
  }
  return "type";
}

export function classifyChatAttachmentFile(file: File): ChatAttachmentMediaKind {
  const lowerName = file.name.toLowerCase();
  if (BLOCKED_EXTENSIONS.some((extension) => lowerName.endsWith(extension))) {
    throw new ChatRequestError(
      "Unsupported attachment file type.",
      400,
      "ATTACHMENT_TYPE_NOT_ALLOWED",
    );
  }
  const mime = resolveAttachmentMimeType(file);
  if (!hasAllowedExtensionForMime(file.name, mime)) {
    throw new ChatRequestError(
      "Unsupported attachment file type.",
      400,
      "ATTACHMENT_TYPE_NOT_ALLOWED",
    );
  }
  if (ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    if (file.size <= 0 || file.size > CHAT_MAX_IMAGE_BYTES) {
      throw new ChatRequestError(
        "Image size exceeds the 10MB limit.",
        400,
        "ATTACHMENT_SIZE_EXCEEDED",
      );
    }
    return "IMAGE";
  }
  if (ALLOWED_DOCUMENT_MIME_TYPES.has(mime)) {
    if (file.size <= 0 || file.size > CHAT_MAX_DOCUMENT_BYTES) {
      throw new ChatRequestError(
        "Document size exceeds the 25MB limit.",
        400,
        "ATTACHMENT_SIZE_EXCEEDED",
      );
    }
    return "DOCUMENT";
  }
  throw new ChatRequestError(
    "Unsupported attachment file type.",
    400,
    "ATTACHMENT_TYPE_NOT_ALLOWED",
  );
}

export function validateChatImageFile(file: File): ImageValidationError {
  const lowerName = file.name.toLowerCase();
  if (BLOCKED_EXTENSIONS.some((extension) => lowerName.endsWith(extension))) {
    return "type";
  }
  const normalizedMime = file.type.split(";")[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedMime)) {
    return "type";
  }
  if (file.size <= 0 || file.size > CHAT_MAX_IMAGE_BYTES) {
    return "size";
  }
  return null;
}

function replaceExtensionWithWebp(filename: string): string {
  const dotIdx = filename.lastIndexOf(".");
  if (dotIdx <= 0) return `${filename || "image"}.webp`;
  return `${filename.slice(0, dotIdx)}.webp`;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image"));
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses JPG/PNG/WEBP images >= 200KB to WebP (q=0.82, max 1920px) via Canvas.
 * Animated GIFs, small images (< 200KB), and documents are returned unchanged.
 */
export async function compressChatImageIfNeeded(file: File): Promise<File> {
  const mime = (file.type || "").split(";")[0].trim().toLowerCase();
  if (
    typeof document === "undefined" ||
    !COMPRESSIBLE_IMAGE_MIME_TYPES.has(mime) ||
    file.size < IMAGE_COMPRESSION_THRESHOLD_BYTES
  ) {
    return file;
  }

  try {
    const img = await loadImageElement(file);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (width <= 0 || height <= 0) return file;

    const longestSide = Math.max(width, height);
    const scale =
      longestSide > IMAGE_MAX_DIMENSION_PX
        ? IMAGE_MAX_DIMENSION_PX / longestSide
        : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), "image/webp", IMAGE_WEBP_QUALITY);
    });
    if (!blob || blob.size === 0 || blob.size >= file.size) {
      return file;
    }

    return new File([blob], replaceExtensionWithWebp(file.name), {
      type: "image/webp",
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  }
}

export const prepareChatImageForUpload = compressChatImageIfNeeded;

export async function uploadChatAttachment(
  roomId: string,
  rawFile: File,
): Promise<ChatAttachmentSummary> {
  const preparedFile = await compressChatImageIfNeeded(rawFile);
  const mediaKind = classifyChatAttachmentFile(preparedFile);
  const resolvedMimeType = resolveAttachmentMimeType(preparedFile);

  const presigned = await chatAttachmentApi.presignUpload(roomId, {
    originalFilename: preparedFile.name,
    contentType: resolvedMimeType,
    sizeBytes: preparedFile.size,
  });

  const putResponse = await fetch(presigned.uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": resolvedMimeType,
    },
    body: preparedFile,
  });

  if (!putResponse.ok) {
    await chatAttachmentApi
      .deletePendingAttachment(roomId, presigned.attachmentId)
      .catch(() => undefined);
    throw new ChatRequestError(
      `Failed to upload attachment to storage (${putResponse.status}).`,
      putResponse.status,
      "ATTACHMENT_UPLOAD_INCOMPLETE",
    );
  }

  return {
    attachmentId: presigned.attachmentId,
    originalFilename: preparedFile.name,
    contentType: resolvedMimeType,
    mediaKind,
    sizeBytes: preparedFile.size,
  };
}

function generateLocalAttachmentId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function createPendingAttachment(
  rawFile: File,
): Promise<LocalPendingAttachment> {
  const mediaKind = classifyChatAttachmentFile(rawFile);
  const localId = generateLocalAttachmentId();

  if (mediaKind === "DOCUMENT") {
    return {
      localId,
      file: rawFile,
      mediaKind: "DOCUMENT",
      previewUrl: "",
      originalFilename: rawFile.name,
      contentType: resolveAttachmentMimeType(rawFile),
      sizeBytes: rawFile.size,
    };
  }

  const preparedFile = await compressChatImageIfNeeded(rawFile);
  return {
    localId,
    file: preparedFile,
    mediaKind: "IMAGE",
    previewUrl: URL.createObjectURL(preparedFile),
    originalFilename: preparedFile.name || "image.webp",
    contentType: resolveAttachmentMimeType(preparedFile) || "image/webp",
    sizeBytes: preparedFile.size,
  };
}

export async function createPendingImageAttachment(
  rawFile: File,
): Promise<LocalPendingImageAttachment> {
  return createPendingAttachment(rawFile);
}

export function revokePendingImagePreview(
  attachment: Pick<LocalPendingImageAttachment, "previewUrl">,
) {
  if (attachment.previewUrl.startsWith("blob:")) {
    URL.revokeObjectURL(attachment.previewUrl);
  }
}

export function formatAttachmentFileSize(sizeBytes: number): string {
  if (sizeBytes < 1024) {
    return `${sizeBytes} B`;
  }
  const sizeKb = sizeBytes / 1024;
  if (sizeKb < 1024) {
    return `${sizeKb.toFixed(sizeKb >= 100 ? 0 : 1)} KB`;
  }
  return `${(sizeKb / 1024).toFixed(1)} MB`;
}
