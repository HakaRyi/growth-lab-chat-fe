import { chatRequest } from "./chat-service";
import type {
  ChatRoomAppearance,
  UpdateChatRoomAppearancePayload,
} from "./types";

export const chatRoomAppearanceApi = {
  getRoomAppearance(roomId: string): Promise<ChatRoomAppearance> {
    return chatRequest<ChatRoomAppearance>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/appearance`,
    );
  },

  updateRoomAppearance(
    roomId: string,
    payload: UpdateChatRoomAppearancePayload,
  ): Promise<ChatRoomAppearance> {
    return chatRequest<ChatRoomAppearance>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/appearance`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
  },

  resetRoomAppearance(roomId: string): Promise<ChatRoomAppearance> {
    return chatRequest<ChatRoomAppearance>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/appearance`,
      {
        method: "DELETE",
      },
    );
  },
};
