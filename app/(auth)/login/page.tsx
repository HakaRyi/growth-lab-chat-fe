import { AuthIcon, AuthShell, LoginForm } from "@/src/features/auth/auth-ui";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ oauth?: string; message?: string; challengeToken?: string }> }) {
  const params = await searchParams;
  const oauthLockMessage = params.oauth === "locked" ? params.message ?? "Account temporarily locked. Try again later." : undefined;
  return <AuthShell eyebrow="auth.login.eyebrow" title="auth.login.title" description="auth.login.description"><AuthIcon /><LoginForm oauthLockMessage={oauthLockMessage} oauthChallengeToken={params.oauth === "mfa" ? params.challengeToken : undefined} /></AuthShell>;
}
