import { redirect } from "next/navigation";

export default function GlobalChannelsPage() {
  redirect("/chat?tab=channel");
}
