"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { QRCodeSVG } from "qrcode.react";
import type { TranslationKey } from "@/src/lib/i18n/messages";
import type { Profile } from "./auth-api";
import { authApi } from "./auth-api";
import { authErrorKey, newPasswordError } from "./auth-messages";

interface ProfileSettingsProps {
  profile: Profile;
  accessToken: string;
  logout: () => Promise<void>;
  updateProfile: (body: { displayName?: string; avatarUrl?: string }) => Promise<Profile>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

type Feedback = { key: TranslationKey; error: boolean } | null;

function FormFeedback({ value }: { value: Feedback }) {
  const { t } = useI18n();
  return value ? <p role={value.error ? "alert" : "status"} className={`mt-4 text-sm ${value.error ? "text-danger-strong" : "text-success-strong"}`}>{t(value.key)}</p> : null;
}

function PasswordInput({ label, value, onChange, autoComplete }: { label: string; value: string; onChange: (value: string) => void; autoComplete: string }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return <label className="block space-y-2"><span className="text-sm font-semibold text-primary">{label}</span><span className="relative block"><Input type={visible ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} className="h-11 pr-12 text-base sm:text-sm" required /><button type="button" onClick={() => setVisible((current) => !current)} className="focus-ring absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-control text-secondary hover:bg-subtle hover:text-primary" aria-label={visible ? t("auth.hidePassword") : t("auth.showPassword")}>{visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></span></label>;
}

function MfaSettings({ profile, accessToken, logout }: { profile: Profile; accessToken: string; logout: () => Promise<void> }) {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(profile.mfaEnabled);
  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  async function startSetup() {
    setBusy(true); setError(null); setFeedback(null);
    try { setSetup(await authApi.setupMfa(accessToken)); setFeedback(t("mfa.setupStarted")); }
    catch (caught) { setError(caught instanceof Error ? caught.message : t(authErrorKey(caught))); }
    finally { setBusy(false); }
  }

  async function verify() {
    if (!/^\d{6}$/.test(code)) { setError(t("mfa.invalidCode")); return; }
    setBusy(true); setError(null); setFeedback(null);
    try { const result = await authApi.verifyMfa(accessToken, code); setEnabled(true); setSetup(null); setCode(""); setRecoveryCodes(result.recoveryCodes); setFeedback(t("mfa.enabledSuccess")); }
    catch (caught) { setError(caught instanceof Error ? caught.message : t(authErrorKey(caught))); }
    finally { setBusy(false); }
  }

  async function disable() {
    if (!password) { setError(t("auth.validation.passwordRequired")); return; }
    setBusy(true); setError(null); setFeedback(null);
    try { await authApi.disableMfa(accessToken, password); setEnabled(false); setPassword(""); setFeedback(t("mfa.disabledSuccess")); await logout(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : t(authErrorKey(caught))); }
    finally { setBusy(false); }
  }

  async function regenerateRecoveryCodes() {
    if (!password) { setError(t("auth.validation.passwordRequired")); return; }
    setBusy(true); setError(null); setFeedback(null);
    try { const result = await authApi.regenerateMfaRecoveryCodes(accessToken, password); setRecoveryCodes(result.recoveryCodes); setFeedback(t("mfa.regenerated")); }
    catch (caught) { setError(caught instanceof Error ? caught.message : t(authErrorKey(caught))); }
    finally { setBusy(false); }
  }

  async function copy(value: string) { await navigator.clipboard.writeText(value); setFeedback(t("mfa.copied")); }

  return <section className="rounded-card border border-default bg-surface p-6" aria-label={t("mfa.title")}>
    <div className="flex items-start gap-3"><div className="grid size-10 place-items-center rounded-control bg-brand text-on-brand"><ShieldCheck className="size-5" /></div><div><h2 className="text-lg font-bold text-primary">{t("mfa.title")}</h2><p className="mt-1 text-sm text-secondary">{t("mfa.description")}</p></div></div>
    <div className="mt-5 flex items-center justify-between rounded-control bg-subtle p-3"><span className="text-sm font-semibold text-primary">{enabled ? t("mfa.enabled") : t("mfa.disabled")}</span>{enabled ? <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-bold text-success-strong">{t("mfa.on")}</span> : <Button type="button" size="sm" onClick={() => void startSetup()} loading={busy}>{t("mfa.setup")}</Button>}</div>
    {!enabled && setup ? <div className="mt-4 space-y-4 rounded-card border border-default bg-subtle/40 p-4"><p className="text-sm text-secondary">{t("mfa.setupDescription")}</p><div className="flex justify-center rounded-card border border-default bg-white p-5"><QRCodeSVG value={setup.otpauthUri} size={192} level="M" includeMargin /></div><label className="block space-y-2"><span className="text-sm font-semibold text-primary">{t("mfa.setupKey")}</span><div className="flex gap-2"><Input readOnly value={setup.secret} className="font-mono" /><Button type="button" variant="secondary" onClick={() => void copy(setup.secret)}>{t("mfa.copy")}</Button></div></label><label className="block space-y-2"><span className="text-sm font-semibold text-primary">{t("mfa.uri")}</span><Input readOnly value={setup.otpauthUri} className="font-mono text-xs" /></label><label className="block space-y-2"><span className="text-sm font-semibold text-primary">{t("mfa.code")}</span><Input inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder={t("mfa.codePlaceholder")} /></label><Button type="button" onClick={() => void verify()} loading={busy}>{t("mfa.enable")}</Button></div> : null}
    {enabled ? <div className="mt-4 space-y-4 rounded-card border border-danger/30 bg-danger-soft/40 p-4"><div><p className="text-sm text-secondary">{t("mfa.disableDescription")}</p><div className="mt-3 flex flex-col gap-2 sm:flex-row"><Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t("mfa.currentPassword")} autoComplete="current-password" /><Button type="button" variant="danger" onClick={() => void disable()} loading={busy}>{t("mfa.disable")}</Button></div></div><Button type="button" variant="secondary" onClick={() => void regenerateRecoveryCodes()} loading={busy}>{t("mfa.regenerate")}</Button></div> : null}
    {recoveryCodes.length ? <div className="mt-4 rounded-card border border-success/30 bg-success-soft/40 p-4"><h3 className="font-bold text-primary">{t("mfa.recoveryTitle")}</h3><p className="mt-1 text-sm text-secondary">{t("mfa.recoveryDescription")}</p><div className="mt-3 grid grid-cols-2 gap-2 rounded-control bg-surface p-3 font-mono text-sm text-primary sm:grid-cols-5">{recoveryCodes.map((recoveryCode) => <span key={recoveryCode}>{recoveryCode}</span>)}</div><Button type="button" variant="secondary" className="mt-3" onClick={() => void copy(recoveryCodes.join("\n"))}>{t("mfa.copy")}</Button></div> : null}
    {feedback ? <p role="status" className="mt-4 text-sm text-success-strong">{feedback}</p> : null}{error ? <p role="alert" className="mt-4 text-sm text-danger-strong">{error}</p> : null}
  </section>;
}

export function ProfileSettings({ profile, accessToken, logout, updateProfile, changePassword }: ProfileSettingsProps) {
  const { t } = useI18n();
  const [name, setName] = useState(profile.displayName);
  const [avatar, setAvatar] = useState(profile.avatarUrl ?? "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<Feedback>(null);
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback>(null);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim() || name.trim().length > 120) { setProfileFeedback({ key: "auth.validation.name", error: true }); return; }
    if (avatar.length > 2048) { setProfileFeedback({ key: "profile.avatarLength", error: true }); return; }
    setBusy(true);
    setProfileFeedback(null);
    try {
      const saved = await updateProfile({ displayName: name.trim(), avatarUrl: avatar.trim() });
      setName(saved.displayName);
      setAvatar(saved.avatarUrl ?? "");
      setProfileFeedback({ key: "profile.updated", error: false });
    } catch (error) { setProfileFeedback({ key: authErrorKey(error), error: true }); }
    finally { setBusy(false); }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const validation = !current.trim() ? "auth.validation.passwordRequired" : newPasswordError(next, confirmation);
    if (validation) { setPasswordFeedback({ key: validation, error: true }); return; }
    setBusy(true);
    setPasswordFeedback(null);
    try {
      await changePassword(current, next);
      setCurrent(""); setNext(""); setConfirmation("");
      setPasswordFeedback({ key: "profile.passwordChanged", error: false });
    } catch (error) { setPasswordFeedback({ key: authErrorKey(error), error: true }); }
    finally { setBusy(false); }
  }

  return <div className="mx-auto max-w-3xl space-y-6">
    <div><p className="text-sm font-bold uppercase tracking-[0.14em] text-brand-strong">{t("profile.account")}</p><h1 className="mt-2 text-3xl font-black text-primary">{t("profile.title")}</h1><p className="mt-2 text-secondary">{t("profile.description")}</p></div>
    <form noValidate onSubmit={saveProfile} className="rounded-card border border-default bg-surface p-6" aria-label={t("profile.section")}>
      <h2 className="text-lg font-bold text-primary">{t("profile.section")}</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="space-y-2"><span className="text-sm font-semibold">{t("auth.email")}</span><Input value={profile.email} disabled className="h-11 text-base sm:text-sm" /></label>
        <label className="space-y-2"><span className="text-sm font-semibold">{t("auth.name")}</span><Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className="h-11 text-base sm:text-sm" /></label>
        <label className="space-y-2 sm:col-span-2"><span className="text-sm font-semibold">{t("profile.avatar")}</span><Input value={avatar} onChange={(event) => setAvatar(event.target.value)} placeholder={t("profile.avatarPlaceholder")} className="h-11 text-base sm:text-sm" /></label>
      </div>
      <FormFeedback value={profileFeedback} />
      <Button type="submit" className="mt-5 min-h-11" disabled={busy}>{t("profile.save")}</Button>
    </form>
    <MfaSettings profile={profile} accessToken={accessToken} logout={logout} />
    <form noValidate onSubmit={savePassword} className="overflow-hidden rounded-card border border-default bg-surface" aria-label={t("profile.changePassword")}>
      <div className="border-b border-default bg-brand-soft/40 p-6"><div className="flex items-start gap-3"><div className="grid size-10 place-items-center rounded-control bg-brand text-on-brand"><KeyRound className="size-5" /></div><div><h2 className="text-lg font-bold text-primary">{t("profile.changePassword")}</h2><p className="mt-1 text-sm text-secondary">{t("auth.passwordHint")}</p></div></div></div>
      <div className="p-6"><div className="grid gap-4 sm:grid-cols-2"><PasswordInput label={t("auth.currentPassword")} value={current} onChange={setCurrent} autoComplete="current-password" /><PasswordInput label={t("auth.newPassword")} value={next} onChange={setNext} autoComplete="new-password" /><div className="sm:col-span-2"><PasswordInput label={t("auth.confirmPassword")} value={confirmation} onChange={setConfirmation} autoComplete="new-password" /></div></div><p className="mt-4 flex items-center gap-2 text-xs text-secondary"><ShieldCheck className="size-4 text-success-strong" /> {t("auth.passwordHint")}</p>{confirmation && next !== confirmation ? <p role="alert" className="mt-2 text-sm font-medium text-danger-strong">{t("auth.validation.passwordMismatch")}</p> : null}
      <FormFeedback value={passwordFeedback} />
      <Button type="submit" className="mt-5 min-h-11" disabled={busy || !current || !next || !confirmation || next !== confirmation}>{t("profile.changePassword")}</Button></div>
    </form>
  </div>;
}
