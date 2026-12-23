import { DirectMessageRoomView } from "@/src/features/chat/direct-message-room-view";

export default async function ChatRoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  const decodedRoomId = decodeURIComponent(roomId);
  return <DirectMessageRoomView key={decodedRoomId} roomId={decodedRoomId} />;
}
