import { GroupInviteRedeemView } from "@/src/features/chat/group-invite-redeem-view";

export default async function GroupInviteRedeemPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <GroupInviteRedeemView token={decodeURIComponent(token)} />;
}
