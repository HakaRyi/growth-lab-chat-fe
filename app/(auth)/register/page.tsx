import { AuthIcon, AuthShell, RegisterForm } from "@/src/features/auth/auth-ui";
export default function RegisterPage() { return <AuthShell eyebrow="auth.register.eyebrow" title="auth.register.title" description="auth.register.description"><AuthIcon /><RegisterForm /></AuthShell>; }
