import { AuthShell, AuthIcon } from "@/src/features/auth/auth-ui";
import { OAuthCallbackClient } from "@/src/features/auth/oauth-callback-client";

export default async function OAuthCallbackPage({ searchParams }: { searchParams: Promise<{ accessToken?: string }> }) {
  const { accessToken } = await searchParams;
  return <AuthShell eyebrow="auth.oauth.eyebrow" title="auth.oauth.title" description="auth.oauth.description"><AuthIcon /><OAuthCallbackClient token={accessToken} /></AuthShell>;
}
