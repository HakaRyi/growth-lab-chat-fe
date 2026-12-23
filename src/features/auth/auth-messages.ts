import type { TranslationKey } from "@/src/lib/i18n/messages";
import { ApiError } from "./auth-api";

/** Translate known backend failures; never expose untranslated server text. */
export function authErrorKey(error: unknown): TranslationKey {
  if (!(error instanceof ApiError)) return "auth.error.generic";
  const known: Record<string, TranslationKey> = {
    "Invalid email or password": "auth.error.credentials",
    "Account is disabled or email is not verified": "auth.error.accountUnavailable",
    "Email is already registered": "auth.error.emailRegistered",
    "Passwords do not match": "auth.validation.passwordMismatch",
    "Current password is incorrect": "auth.error.currentPassword",
    "Verification token is invalid, expired, or already used": "auth.error.token",
    "Reset token is invalid, expired, or already used": "auth.error.token",
    "Token is invalid or expired": "auth.error.token",
  };
  if (Object.hasOwn(known, error.message)) return known[error.message];
  if (error.status === 401) return "auth.error.session";
  if (error.status === 403) return "auth.error.forbidden";
  if (error.status === 429) return "auth.error.rateLimit";
  if (error.status === 400 || error.status === 422) return "auth.error.validation";
  return "auth.error.generic";
}

export function credentialError(email: string, password?: string): TranslationKey | null {
  if (!/^[^\s@]+@[^\s@]+$/.test(email.trim())) return "auth.validation.email";
  if (password !== undefined && !password.trim()) return "auth.validation.passwordRequired";
  return null;
}

export function newPasswordError(password: string, confirmation?: string): TranslationKey | null {
  if (!password.trim() || password.length < 8 || password.length > 50) return "auth.validation.passwordLength";
  if (confirmation !== undefined && password !== confirmation) return "auth.validation.passwordMismatch";
  return null;
}
