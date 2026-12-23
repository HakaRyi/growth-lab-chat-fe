import { ChannelWorkspace } from "@/src/features/channels/channel-workspace";

export default async function GlobalChannelRoomPage({
  params,
}: {
  params: Promise<{ channelId: string }>;
}) {
  const { channelId } = await params;
  const decodedId = decodeURIComponent(channelId);
  return <ChannelWorkspace key={`global:${decodedId}`} mode="global" channelId={decodedId} />;
}
