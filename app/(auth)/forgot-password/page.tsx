import { AuthIcon, AuthShell, ForgotPasswordForm } from "@/src/features/auth/auth-ui";
export default function ForgotPasswordPage() { return <AuthShell eyebrow="auth.forgot.eyebrow" title="auth.forgot.title" description="auth.forgot.description"><AuthIcon /><ForgotPasswordForm /></AuthShell>; }
