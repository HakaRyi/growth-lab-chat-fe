import { AuthIcon, AuthShell, CheckEmailState } from "@/src/features/auth/auth-ui";

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return <AuthShell eyebrow="auth.check.eyebrow" title="auth.check.title" description="auth.check.description"><AuthIcon /><CheckEmailState email={email} /></AuthShell>;
}
