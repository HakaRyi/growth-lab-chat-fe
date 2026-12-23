"use client";

import { Client, type IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatWsEventPayload } from "./types";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080"
).replace(/\/$/, "");

export function useChatWebSocket({
  accessToken,
  projectId,
  roomId,
  enabled,
  onRoomEvent,
  onUserNotification,
}: {
  accessToken: string | null;
  projectId: string | null;
  roomId: string;
  enabled: boolean;
  onRoomEvent: (payload: ChatWsEventPayload) => void;
  onUserNotification?: (payload: ChatWsEventPayload) => void;
}) {
  const [connected, setConnected] = useState(false);
  const clientRef = useRef<Client | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const onRoomEventRef = useRef(onRoomEvent);
  const onUserNotificationRef = useRef(onUserNotification);
  const accessTokenRef = useRef(accessToken);
  const hasConnectedOnceRef = useRef(false);

  useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  useEffect(() => {
    onRoomEventRef.current = onRoomEvent;
  }, [onRoomEvent]);

  useEffect(() => {
    onUserNotificationRef.current = onUserNotification;
  }, [onUserNotification]);

  useEffect(() => {
    if (!enabled || !accessToken || !roomId) {
      return;
    }

    let cancelled = false;
    const topic = projectId
      ? `/topic/projects.${projectId}.rooms.${roomId}`
      : `/topic/rooms.${roomId}`;

    const client = new Client({
      webSocketFactory: () => new SockJS(`${API_URL}/ws/chat`),
      connectHeaders: {
        Authorization: `Bearer ${accessTokenRef.current ?? accessToken}`,
        "x-reconnect": hasConnectedOnceRef.current ? "true" : "false",
      },
      beforeConnect: () => {
        client.connectHeaders = {
          Authorization: `Bearer ${accessTokenRef.current ?? accessToken}`,
          "x-reconnect": hasConnectedOnceRef.current ? "true" : "false",
        };
      },
      reconnectDelay: 4000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        if (cancelled) return;
        hasConnectedOnceRef.current = true;
        setConnected(true);

        const publishPresenceHeartbeat = () => {
          if (cancelled || !client.connected) return;
          client.publish({
            destination: "/app/chat.presence.heartbeat",
            body: "{}",
          });
        };

        publishPresenceHeartbeat();
        if (heartbeatTimerRef.current !== null) {
          window.clearInterval(heartbeatTimerRef.current);
        }
        heartbeatTimerRef.current = window.setInterval(
          publishPresenceHeartbeat,
          20000,
        );

        client.subscribe(topic, (frame: IMessage) => {
          try {
            const payload = JSON.parse(frame.body) as ChatWsEventPayload;
            onRoomEventRef.current(payload);
          } catch {
            // Ignore malformed STOMP frames
          }
        });

        client.subscribe("/user/queue/chat.notifications", (frame: IMessage) => {
          try {
            const payload = JSON.parse(frame.body) as ChatWsEventPayload;
            onUserNotificationRef.current?.(payload);
          } catch {
            // Ignore malformed user notifications
          }
        });
      },
      onDisconnect: () => {
        if (!cancelled) setConnected(false);
      },
      onStompError: () => {
        if (!cancelled) setConnected(false);
      },
      onWebSocketClose: () => {
        if (!cancelled) setConnected(false);
      },
    });

    clientRef.current = client;
    client.activate();

    return () => {
      cancelled = true;
      if (heartbeatTimerRef.current !== null) {
        window.clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      clientRef.current = null;
      setConnected(false);
      void client.deactivate();
    };
  }, [accessToken, projectId, roomId, enabled]);

  const sendTyping = useCallback(
    (typing: boolean) => {
      const activeClient = clientRef.current;
      if (!enabled || !roomId || !activeClient?.connected) {
        return;
      }
      activeClient.publish({
        destination: "/app/chat.typing",
        body: JSON.stringify({ roomId, typing }),
      });
    },
    [enabled, roomId],
  );

  return {
    connected: Boolean(enabled && accessToken && roomId && connected),
    sendTyping,
  };
}

export function useChatUserNotifications({
  accessToken,
  enabled,
  onNotification,
}: {
  accessToken: string | null;
  enabled: boolean;
  onNotification: (payload: ChatWsEventPayload) => void;
}) {
  const onNotificationRef = useRef(onNotification);
  const accessTokenRef = useRef(accessToken);

  useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  useEffect(() => {
    onNotificationRef.current = onNotification;
  }, [onNotification]);

  useEffect(() => {
    if (!enabled || !accessToken) {
      return;
    }

    let cancelled = false;
    const client = new Client({
      webSocketFactory: () => new SockJS(`${API_URL}/ws/chat`),
      connectHeaders: {
        Authorization: `Bearer ${accessTokenRef.current ?? accessToken}`,
        "x-reconnect": "false",
      },
      beforeConnect: () => {
        client.connectHeaders = {
          Authorization: `Bearer ${accessTokenRef.current ?? accessToken}`,
          "x-reconnect": "false",
        };
      },
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        if (cancelled) return;
        client.subscribe("/user/queue/chat.notifications", (frame: IMessage) => {
          try {
            const payload = JSON.parse(frame.body) as ChatWsEventPayload;
            onNotificationRef.current(payload);
          } catch {
            // Ignore malformed user notifications
          }
        });
      },
    });

    client.activate();

    return () => {
      cancelled = true;
      void client.deactivate();
    };
  }, [accessToken, enabled]);
}
