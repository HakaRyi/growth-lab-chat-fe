import { GroupChatRoomView } from "@/src/features/chat/group-chat-room-view";

export default async function GlobalGroupChatPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  return (
    <GroupChatRoomView
      key={`global:${groupId}`}
      projectId={null}
      groupId={decodeURIComponent(groupId)}
    />
  );
}
