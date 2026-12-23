"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Eye, EyeOff, LockKeyhole, Sparkles } from "lucide-react";
import { FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/src/components/ui/dialog";
import { useToast } from "@/src/components/providers/toast-provider";
import { ApiError, authApi } from "./auth-api";
import { useAuth } from "./auth-provider";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { LanguageToggle } from "@/src/components/layout/language-toggle";
import type { TranslationKey } from "@/src/lib/i18n/messages";
import { authErrorKey, credentialError, newPasswordError } from "./auth-messages";

const NEXT_KEY = "project-go-next";

function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : null;
}
function readNext() {
  const fromQuery = safeNext(new URLSearchParams(window.location.search).get("next"));
  return fromQuery ?? safeNext(localStorage.getItem(NEXT_KEY));
}

export function AuthShell({ title, eyebrow, description, children }: { title: TranslationKey; eyebrow: TranslationKey; description: TranslationKey; children: React.ReactNode }) {
  const { t } = useI18n();
  return <main className="min-h-dvh bg-canvas px-4 py-8 sm:px-8"><div className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-6xl overflow-hidden rounded-card border border-default bg-surface shadow-elevated lg:grid-cols-[0.9fr_1.1fr]"><section className="relative hidden overflow-hidden bg-brand p-10 text-on-brand lg:flex lg:flex-col lg:justify-between"><div className="absolute -right-24 -top-24 size-72 rounded-full border-[32px] border-white/10" /><div className="absolute -bottom-32 -left-20 size-80 rounded-full bg-white/10 blur-2xl" /><div className="relative"><div className="mb-12 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-control bg-white/15 font-bold">{t("auth.monogram")}</span><span className="text-lg font-bold">{t("auth.brand")}</span></div><p className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.18em] text-white/70"><Sparkles className="size-4" /> {t(eyebrow)}</p><h1 className="max-w-md text-5xl font-black leading-[0.98] tracking-[-0.04em]">{t("auth.hero")}</h1><p className="mt-6 max-w-md text-base leading-7 text-white/75">{t("auth.heroDescription")}</p></div><p className="relative text-sm text-white/60">{t("auth.footer")}</p></section><section className="flex items-center p-6 sm:p-12"><div className="mx-auto w-full max-w-md"><div className="mb-4 flex justify-end"><LanguageToggle /></div><div className="mb-8 lg:hidden"><span className="grid size-10 place-items-center rounded-control bg-brand text-lg font-bold text-on-brand">{t("auth.monogram")}</span></div><p className="text-sm font-bold uppercase tracking-[0.16em] text-brand-strong">{t(eyebrow)}</p><h2 className="mt-3 text-3xl font-black tracking-tight text-primary">{t(title)}</h2><p className="mt-2 text-sm leading-6 text-secondary">{t(description)}</p>{children}</div></section></div></main>;
}

function ErrorText({ error }: { error: string | null }) { return error ? <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-strong">{error}</p> : null; }
function Field({ label, type = "text", value, onChange, placeholder, autoComplete }: { label: string; type?: string; value: string; onChange: (value: string) => void; placeholder?: string; autoComplete?: string }) { return <label className="block space-y-2"><span className="text-sm font-semibold text-primary">{label}</span><Input type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} autoComplete={autoComplete} required className="h-11 text-base sm:text-sm" /></label>; }
function PasswordField({ label, value, onChange, placeholder, autoComplete }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; autoComplete?: string }) { const { t } = useI18n(); const [visible, setVisible] = useState(false); return <label className="block space-y-2"><span className="text-sm font-semibold text-primary">{label}</span><span className="relative block"><Input type={visible ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} autoComplete={autoComplete} required className="h-11 pr-12 text-base sm:text-sm" /><button type="button" onClick={() => setVisible((current) => !current)} className="focus-ring absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-control text-secondary hover:bg-subtle hover:text-primary" aria-label={visible ? t("auth.hidePassword") : t("auth.showPassword")}>{visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></span></label>; }

const subscribeNoop = () => () => {};
// Server and hydration render use "", the client then reads the real query string without a mismatch.
function useLocationSearch() {
  return useSyncExternalStore(subscribeNoop, () => window.location.search, () => "");
}

function InvitationWelcomeDialog() {
  const { t } = useI18n();
  const search = useLocationSearch();
  const [dismissed, setDismissed] = useState(false);
  const next = new URLSearchParams(search).get("next");
  let isInviteNew = false;
  if (next) {
    try {
      const url = new URL(next, "http://localhost");
      isInviteNew = url.pathname.startsWith("/invitations/") && url.searchParams.get("new") === "1";
    } catch {
      isInviteNew = false;
    }
  }
  const open = isInviteNew && !dismissed;
  const setOpen = (value: boolean) => { if (!value) setDismissed(true); };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="flex items-center gap-2 text-lg font-bold text-primary">
          <Sparkles className="size-5 text-brand" />
          {t("auth.inviteWelcome.title")}
        </DialogTitle>
        <DialogDescription className="text-sm text-secondary">
          {t("auth.inviteWelcome.description")}
        </DialogDescription>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-secondary">
          <li>{t("auth.inviteWelcome.step1")}</li>
          <li>{t("auth.inviteWelcome.step2")}</li>
          <li>{t("auth.inviteWelcome.step3")}</li>
        </ol>
        <div className="mt-6 flex justify-end">
          <Button onClick={() => setOpen(false)}>{t("auth.inviteWelcome.action")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MfaLoginChallenge({ challengeToken }: { challengeToken: string }) {
  const { t } = useI18n(); const { completeMfa } = useAuth(); const router = useRouter(); const [code, setCode] = useState(""); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); if (!/^\d{6}$|^[A-Z0-9]{5}-?[A-Z0-9]{5}$/i.test(code)) { setError(t("mfa.invalidCode")); return; } setBusy(true); setError(null); try { await completeMfa(challengeToken, code); router.replace("/overview"); } catch (caught) { setError(caught instanceof ApiError ? caught.message : t(authErrorKey(caught))); } finally { setBusy(false); } }
  return <form noValidate onSubmit={submit} className="mt-8 space-y-5"><div className="rounded-card border border-brand/30 bg-brand-soft/40 p-4 text-sm text-secondary">{t("mfa.loginDescription")}</div><Field label={t("mfa.codeOrRecovery")} value={code} onChange={(value) => setCode(value.replace(/[^a-zA-Z0-9-]/g, "").toUpperCase())} placeholder={t("mfa.codePlaceholder")} autoComplete="one-time-code" /><ErrorText error={error} /><Button type="submit" className="w-full" size="lg" loading={busy}>{t("mfa.verifyLogin")}</Button><Link href="/login" className="block text-center text-sm font-semibold text-brand-strong hover:underline">{t("auth.backToSignIn")}</Link></form>;
}

export function LoginForm({ oauthLockMessage, oauthChallengeToken }: { oauthLockMessage?: string; oauthChallengeToken?: string }) {
  const { t } = useI18n();
  const search = useLocationSearch();
  const { login } = useAuth(); const router = useRouter(); const { toast } = useToast(); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [challengeToken, setChallengeToken] = useState(oauthChallengeToken ?? null); const [error, setError] = useState<TranslationKey | string | null>(oauthLockMessage ?? null); const [busy, setBusy] = useState(false);
  if (challengeToken) return <MfaLoginChallenge challengeToken={challengeToken} />;
  async function submit(event: FormEvent) {
    event.preventDefault(); const validation = credentialError(email, password); if (validation) { setError(validation); return; } setBusy(true); setError(null); try {
      const result = await login(email, password); if ("mfaRequired" in result) { setChallengeToken(result.challengeToken); return; } toast({ title: t("auth.signedIn"), description: t("auth.welcome") });
      const next = readNext();
      localStorage.removeItem(NEXT_KEY);
      router.push(next ?? "/overview");
    } catch (caught) { setError(caught instanceof ApiError && caught.status === 429 ? caught.message : authErrorKey(caught)); } finally { setBusy(false); }
  }
  return <form noValidate onSubmit={submit} className="mt-8 space-y-5"><InvitationWelcomeDialog /><Field label={t("auth.email")} value={email} onChange={setEmail} type="email" autoComplete="email" placeholder={t("auth.emailPlaceholder")} /><PasswordField label={t("auth.password")} value={password} onChange={setPassword} autoComplete="current-password" placeholder={t("auth.passwordPlaceholder")} /><div className="flex justify-end"><Link href="/forgot-password" className="text-sm font-semibold text-brand-strong hover:underline">{t("auth.forgotPassword")}</Link></div><ErrorText error={error ? (typeof error === "string" && error.startsWith("Account temporarily") ? error : t(error as TranslationKey)) : null} /><Button type="submit" className="w-full" size="lg" loading={busy}>{t("auth.signIn")}<ArrowRight className="size-4" /></Button><a href={`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080"}/oauth2/authorization/google`} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-control border border-default bg-surface text-sm font-semibold text-primary hover:bg-subtle">{t("auth.google")}</a><p className="text-center text-sm text-secondary">{t("auth.newAccount")}{" "}<Link href={`/register${search}`} className="font-bold text-brand-strong hover:underline">{t("auth.createAccount")}</Link></p></form>;
}

export function RegisterForm() {
  const { t } = useI18n();
  const router = useRouter(); const { toast } = useToast(); const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [confirmPassword, setConfirmPassword] = useState(""); const [error, setError] = useState<TranslationKey | null>(null); const [busy, setBusy] = useState(false);
  const passwordMismatch = confirmPassword.length > 0 && password !== confirmPassword;
  async function submit(event: FormEvent) {
    event.preventDefault(); const validation = newPasswordError(password, confirmPassword); if (validation) { setError(validation); return; } setError(null); setBusy(true); try {
      const invalid = credentialError(email) ?? (!name.trim() || name.trim().length > 120 ? "auth.validation.name" : null); if (invalid) { setError(invalid); return; }
      const next = readNext();
      if (next) localStorage.setItem(NEXT_KEY, next);
      await authApi.register({ name, email, password, confirmPassword }); toast({ title: t("auth.checkInbox"), description: t("auth.verificationSent") }); router.push(`/check-email?email=${encodeURIComponent(email)}`);
    } catch (caught) { setError(authErrorKey(caught)); } finally { setBusy(false); }
  }
  return <form noValidate onSubmit={submit} className="mt-8 space-y-5"><Field label={t("auth.name")} value={name} onChange={setName} autoComplete="name" placeholder={t("auth.namePlaceholder")} /><Field label={t("auth.email")} value={email} onChange={setEmail} type="email" autoComplete="email" placeholder={t("auth.emailPlaceholder")} /><PasswordField label={t("auth.password")} value={password} onChange={setPassword} autoComplete="new-password" placeholder={t("auth.passwordLengthPlaceholder")} /><PasswordField label={t("auth.confirmPassword")} value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" placeholder={t("auth.repeatPassword")} />{passwordMismatch ? <p role="alert" className="-mt-3 text-sm font-medium text-danger-strong">{t("auth.validation.passwordMismatch")}</p> : null}<p className="text-xs text-secondary">{t("auth.passwordHint")}</p><ErrorText error={error ? t(error) : null} /><Button type="submit" className="w-full" size="lg" loading={busy}>{t("auth.createAccount")}<ArrowRight className="size-4" /></Button><p className="text-center text-sm text-secondary">{t("auth.existingAccount")}{" "}<Link href="/login" className="font-bold text-brand-strong hover:underline">{t("auth.signIn")}</Link></p></form>;
}

export function ForgotPasswordForm() {
  const { t } = useI18n();
  const { toast } = useToast(); const [email, setEmail] = useState(""); const [sent, setSent] = useState(false); const [error, setError] = useState<TranslationKey | null>(null); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); const invalid = credentialError(email); if (invalid) { setError(invalid); return; } setBusy(true); setError(null); try { await authApi.forgotPassword(email); setSent(true); toast({ title: t("auth.resetRequested"), description: t("auth.resetRequestedDescription") }); } catch (caught) { setError(authErrorKey(caught)); } finally { setBusy(false); } }
  return <form noValidate onSubmit={submit} className="mt-8 space-y-5">{sent ? <div className="flex gap-3 rounded-card border border-success bg-success-soft p-4 text-sm text-success-strong"><CheckCircle2 className="size-5 shrink-0" /><p>{t("auth.resetSent")}</p></div> : null}<Field label={t("auth.email")} value={email} onChange={setEmail} type="email" autoComplete="email" placeholder={t("auth.emailPlaceholder")} /><ErrorText error={error ? t(error) : null} /><Button type="submit" className="w-full" size="lg" loading={busy}>{t("auth.sendReset")}</Button><p className="text-center text-sm text-secondary"><Link href="/login" className="font-bold text-brand-strong hover:underline">{t("auth.backToSignIn")}</Link></p></form>;
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { t } = useI18n();
  const router = useRouter(); const { toast } = useToast(); const [password, setPassword] = useState(""); const [confirmPassword, setConfirmPassword] = useState(""); const [error, setError] = useState<TranslationKey | null>(null); const [busy, setBusy] = useState(false); const passwordMismatch = confirmPassword.length > 0 && password !== confirmPassword;
  async function submit(event: FormEvent) { event.preventDefault(); const validation = newPasswordError(password, confirmPassword); if (validation) { setError(validation); return; } setError(null); setBusy(true); try { await authApi.resetPassword(token, password, confirmPassword); toast({ title: t("auth.passwordUpdated"), description: t("auth.signInNewPassword") }); router.push("/login"); } catch (caught) { setError(authErrorKey(caught)); } finally { setBusy(false); } }
  return <form noValidate onSubmit={submit} className="mt-8 space-y-5"><PasswordField label={t("auth.newPassword")} value={password} onChange={setPassword} autoComplete="new-password" placeholder={t("auth.passwordLengthPlaceholder")} /><PasswordField label={t("auth.confirmPassword")} value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" placeholder={t("auth.repeatPassword")} />{passwordMismatch ? <p role="alert" className="-mt-3 text-sm font-medium text-danger-strong">{t("auth.validation.passwordMismatch")}</p> : null}<ErrorText error={error ? t(error) : null} /><Button type="submit" className="w-full" size="lg" loading={busy}>{t("auth.resetPassword")}</Button></form>;
}

export function VerifyState({ token, email }: { token?: string; email?: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<"loading" | "success" | "error">(token ? "loading" : "error");
  const [message, setMessage] = useState<TranslationKey>("auth.verificationSent");
  const requestedToken = useRef<string | null>(null);
  useEffect(() => {
    if (!token || requestedToken.current === token) return;
    requestedToken.current = token;
    void authApi.verifyEmail(token)
      .then(() => setState("success"))
      .catch((error) => { setMessage(authErrorKey(error)); setState("error"); });
  }, [token]);
  return <div className="mt-8 space-y-5 text-center">{state === "loading" ? <p className="text-secondary">{t("auth.verifying")}</p> : state === "success" ? <><CheckCircle2 className="mx-auto size-12 text-success" /><p className="font-semibold text-success-strong">{t("auth.verified")}</p><Link href="/login" className="inline-flex font-bold text-brand-strong hover:underline">{t("auth.continueSignIn")}</Link></> : !token ? <><CheckCircle2 className="mx-auto size-12 text-success" /><p className="font-semibold text-primary">{t("auth.checkEmail")}</p><p className="text-sm text-secondary">{t("auth.activationInstructions")}{email ? <span className="mt-1 block break-all">{email}</span> : null}</p><Link href="/login" className="inline-flex font-bold text-brand-strong hover:underline">{t("auth.backToSignIn")}</Link></> : <><p className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-strong">{t(message)}</p><p className="text-xs text-secondary">{t("auth.activationInstructions")}</p></>}</div>;
}

export function CheckEmailState({ email }: { email?: string }) {
  const { t } = useI18n();
  return <div className="mt-8 space-y-5 text-center"><div className="mx-auto grid size-14 place-items-center rounded-full bg-success-soft text-success"><CheckCircle2 className="size-7" /></div><h3 className="text-xl font-bold text-primary">{t("auth.checkEmail")}</h3><p className="text-sm leading-6 text-secondary">{t("auth.activationInstructions")}{email ? <span className="mt-1 block break-all">{email}</span> : null}</p><div className="rounded-card border border-default bg-subtle p-4 text-left text-sm text-secondary"><p className="font-semibold text-primary">{t("auth.nextSteps")}</p><ol className="mt-2 list-decimal space-y-1 pl-5"><li>{t("auth.stepOpen")}</li><li>{t("auth.stepActivate")}</li><li>{t("auth.stepReturn")}</li></ol></div><Link href="/login" className="inline-flex font-bold text-brand-strong hover:underline">{t("auth.backToSignIn")}</Link></div>;
}

export function AuthIcon() { return <div className="mb-6 grid size-12 place-items-center rounded-card bg-brand-soft text-brand-strong"><LockKeyhole className="size-6" /></div>; }

export function AuthMessage({ message }: { message: TranslationKey }) { const { t } = useI18n(); return <p role="alert" className="mt-8 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-strong">{t(message)}</p>; }
