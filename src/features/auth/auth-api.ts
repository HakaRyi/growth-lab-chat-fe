const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080").replace(/\/$/, "");
export function getAccessToken() { return typeof window === "undefined" ? null : sessionStorage.getItem("project-go-access-token"); }
export function bearerHeaders(): Record<string, string> { const token = getAccessToken(); return token ? { Authorization: `Bearer ${token}` } : {}; }

function isHeaderRecord(value: HeadersInit): value is Record<string, string> {
  return (
    !Array.isArray(value) &&
    (typeof Headers === "undefined" || !(value instanceof Headers))
  );
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_URL}/api/v1/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (response) => {
        if (!response.ok) return null;
        const result = await response.json() as AuthResponse;
        sessionStorage.setItem("project-go-access-token", result.accessToken);
        return result.accessToken;
      })
      .catch(() => null)
      .finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const isMultipart = typeof FormData !== "undefined" && init.body instanceof FormData;
  const inputHeaders = init.headers;
  let headers: Record<string, string> = {};
  if (Array.isArray(inputHeaders)) {
    headers = Object.fromEntries(inputHeaders);
  } else if (
    typeof Headers !== "undefined" &&
    inputHeaders instanceof Headers
  ) {
    headers = Object.fromEntries(inputHeaders.entries());
  } else if (inputHeaders && isHeaderRecord(inputHeaders)) {
    headers = { ...inputHeaders };
  }
  const contentTypeKey = Object.keys(headers).find(
    (key) => key.toLowerCase() === "content-type",
  );
  if (isMultipart) {
    if (contentTypeKey) delete headers[contentTypeKey];
  } else if (!contentTypeKey) {
    headers["Content-Type"] = "application/json";
  }
  const send = (token: string | null) => {
    const requestHeaders = { ...headers };
    const authorizationKey = Object.keys(requestHeaders).find(
      (key) => key.toLowerCase() === "authorization",
    ) ?? "Authorization";
    if (token) requestHeaders[authorizationKey] = `Bearer ${token}`;
    return fetch(`${API_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: requestHeaders,
    });
  };
  const first = await send(getAccessToken());
  const publicAuthPath = ["/register", "/login", "/refresh", "/logout", "/forgot-password", "/reset-password", "/verify-email", "/change-password"]
    .some((suffix) => path.includes(`/api/v1/auth${suffix}`));
  if (first.status !== 401 || publicAuthPath) return first;
  const token = await refreshAccessToken();
  if (!token) {
    window.dispatchEvent(new Event("project-go:session-expired"));
    return first;
  }
  const retried = await send(token);
  if (retried.status === 401) window.dispatchEvent(new Event("project-go:session-expired"));
  return retried;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  accessTokenExpiresAt: string;
  accountId: string;
  email: string;
  name: string;
}
export interface MfaChallengeResponse { mfaRequired: true; challengeToken: string; expiresAt: string; }
export type LoginResult = AuthResponse | MfaChallengeResponse;

export interface Profile {
  accountId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  enabled: boolean;
  emailVerified: boolean;
  provider: string;
  mfaEnabled: boolean;
}

export interface MfaSetupResponse { secret: string; otpauthUri: string; }
export interface MfaRecoveryCodesResponse { message: string; recoveryCodes: string[]; }

export interface RegistrationResponse {
  accountId: string;
  email: string;
  name: string;
  emailVerified: boolean;
  message: string;
}
export interface DeviceSession { id: string; deviceName: string; authProvider: "EMAIL" | "GOOGLE" | "GITHUB" | string; ipAddress: string | null; issuedAt: string; lastUsedAt: string | null; expiresAt: string; current: boolean; status: "ACTIVE" | "REVOKED" | "EXPIRED" | string; }

export class ApiError extends Error {
  status: number;
  details?: Record<string, string> | null;
  constructor(status: number, message: string, details?: Record<string, string> | null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, init);
  const text = await response.text();
  let payload = {} as T & { message?: string; details?: Record<string, string> | null };
  if (text) {
    try { payload = JSON.parse(text) as typeof payload; } catch { payload = {} as typeof payload; }
  }
  if (!response.ok) throw new ApiError(response.status, payload.message ?? "Request failed", payload.details);
  return payload;
}

export const authApi = {
  register: (body: { email: string; name: string; password: string; confirmPassword: string }) => request<RegistrationResponse>("/api/v1/auth/register", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) => request<LoginResult>("/api/v1/auth/login", { method: "POST", body: JSON.stringify(body) }),
  completeMfa: (challengeToken: string, code: string) => request<AuthResponse>("/api/v1/auth/mfa/challenge", { method: "POST", body: JSON.stringify({ challengeToken, code }) }),
  refresh: (refreshToken?: string) => request<AuthResponse>("/api/v1/auth/refresh", { method: "POST", body: refreshToken ? JSON.stringify({ refreshToken }) : undefined }),
  logout: (refreshToken?: string) => request<{ message: string }>("/api/v1/auth/logout", { method: "POST", body: refreshToken ? JSON.stringify({ refreshToken }) : undefined }),
  verifyEmail: (token: string) => request<{ message: string }>(`/api/v1/auth/verify-email?token=${encodeURIComponent(token)}`),
  forgotPassword: (email: string) => request<{ message: string }>("/api/v1/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (token: string, newPassword: string, confirmPassword: string) => request<{ message: string }>("/api/v1/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword, confirmPassword }) }),
  changePassword: (accessToken: string, currentPassword: string, newPassword: string) => request<void>("/api/v1/auth/change-password", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ currentPassword, newPassword }) }),
  getProfile: (accessToken: string) => request<Profile>("/api/v1/accounts/me", { headers: { Authorization: `Bearer ${accessToken}` } }),
  updateProfile: (accessToken: string, body: { displayName?: string; avatarUrl?: string }) => request<Profile>("/api/v1/accounts/me", { method: "PATCH", headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(body) }),
  listSessions: (accessToken: string) => request<DeviceSession[]>("/api/v1/auth/sessions", { headers: { Authorization: `Bearer ${accessToken}` } }),
  revokeSession: (accessToken: string, sessionId: string) => request<{ message: string }>(`/api/v1/auth/sessions/${sessionId}`, { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } }),
  logoutAllSessions: (accessToken: string) => request<{ message: string }>("/api/v1/auth/sessions/logout-all", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } }),
  setupMfa: (accessToken: string) => request<MfaSetupResponse>("/api/v1/auth/mfa/setup", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } }),
  verifyMfa: (accessToken: string, code: string) => request<MfaRecoveryCodesResponse>("/api/v1/auth/mfa/verify", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ code }) }),
  disableMfa: (accessToken: string, currentPassword: string) => request<{ message: string }>("/api/v1/auth/mfa/disable", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ currentPassword }) }),
  regenerateMfaRecoveryCodes: (accessToken: string, currentPassword: string) => request<MfaRecoveryCodesResponse>("/api/v1/auth/mfa/recovery-codes/regenerate", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ currentPassword }) }),
};
