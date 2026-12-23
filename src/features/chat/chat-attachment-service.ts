import { chatRequest, ChatRequestError } from "./chat-service";
import type {
  AttachmentPresignRequest,
  AttachmentPresignResponse,
  AttachmentUrlResponse,
  ChatAttachmentMediaKind,
  ChatRoomAttachmentItem,
  ChatRoomMuteResponse,
} from "./types";

interface CachedDownloadEntry {
  downloadUrl: string;
  expiresAtMs: number;
}

const EXPIRY_SAFETY_BUFFER_MS = 60_000;
const downloadUrlCache = new Map<string, CachedDownloadEntry>();
const pendingDownloadUrlRequests = new Map<string, Promise<string>>();

export const chatAttachmentApi = {
  presignUpload(
    roomId: string,
    payload: AttachmentPresignRequest,
  ): Promise<AttachmentPresignResponse> {
    return chatRequest<AttachmentPresignResponse>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/attachments/presign`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
  },

  getDownloadUrl(
    roomId: string,
    attachmentId: string,
  ): Promise<AttachmentUrlResponse> {
    return chatRequest<AttachmentUrlResponse>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/attachments/${encodeURIComponent(attachmentId)}/url`,
    );
  },

  listRoomAttachments(
    roomId: string,
    mediaKind?: ChatAttachmentMediaKind,
    limit = 20,
    beforeAttachedAt?: string,
  ): Promise<ChatRoomAttachmentItem[]> {
    const queryParams = new URLSearchParams();
    if (mediaKind) {
      queryParams.set("mediaKind", mediaKind);
    }
    if (limit > 0) {
      queryParams.set("limit", String(limit));
    }
    if (beforeAttachedAt) {
      queryParams.set("beforeAttachedAt", beforeAttachedAt);
    }
    const queryString = queryParams.toString();
    return chatRequest<ChatRoomAttachmentItem[]>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/attachments${queryString ? `?${queryString}` : ""}`,
    );
  },

  deletePendingAttachment(roomId: string, attachmentId: string): Promise<void> {
    return chatRequest<void>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/attachments/${encodeURIComponent(attachmentId)}`,
      { method: "DELETE" },
    );
  },

  setRoomMute(roomId: string, muted: boolean): Promise<ChatRoomMuteResponse> {
    return chatRequest<ChatRoomMuteResponse>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/mute`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ muted }),
      },
    );
  },
};

export function presignAttachmentUpload(
  roomId: string,
  payload: AttachmentPresignRequest,
): Promise<AttachmentPresignResponse> {
  return chatAttachmentApi.presignUpload(roomId, payload);
}

export function deletePendingAttachment(
  roomId: string,
  attachmentId: string,
): Promise<void> {
  return chatAttachmentApi.deletePendingAttachment(roomId, attachmentId);
}

export async function uploadFileToPresignedUrl(
  uploadUrl: string,
  file: File,
  contentType: string,
): Promise<void> {
  let uploadResponse: Response;
  try {
    uploadResponse = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": contentType,
      },
      body: file,
    });
  } catch {
    throw new ChatRequestError(
      "Could not upload file to storage.",
      0,
      "STORAGE_UPLOAD_FAILED",
    );
  }

  if (!uploadResponse.ok) {
    throw new ChatRequestError(
      `Storage upload failed (${uploadResponse.status}).`,
      uploadResponse.status,
      "STORAGE_UPLOAD_FAILED",
    );
  }
}

export async function getAttachmentDownloadUrl(
  roomId: string,
  attachmentId: string,
): Promise<string> {
  const cacheKey = `${roomId}:${attachmentId}`;
  const cached = downloadUrlCache.get(cacheKey);
  if (cached && cached.expiresAtMs - EXPIRY_SAFETY_BUFFER_MS > Date.now()) {
    return cached.downloadUrl;
  }

  const inflight = pendingDownloadUrlRequests.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const requestPromise = chatAttachmentApi
    .getDownloadUrl(roomId, attachmentId)
    .then((urlResponse) => {
      const parsedExpiryMs = Date.parse(urlResponse.expiresAt);
      const expiresAtMs = Number.isFinite(parsedExpiryMs)
        ? parsedExpiryMs
        : Date.now() + 10 * 60_000;
      downloadUrlCache.set(cacheKey, {
        downloadUrl: urlResponse.downloadUrl,
        expiresAtMs,
      });
      return urlResponse.downloadUrl;
    })
    .finally(() => {
      pendingDownloadUrlRequests.delete(cacheKey);
    });

  pendingDownloadUrlRequests.set(cacheKey, requestPromise);
  return requestPromise;
}

export function invalidateAttachmentUrlCache(
  roomId: string,
  attachmentId: string,
) {
  downloadUrlCache.delete(`${roomId}:${attachmentId}`);
}
