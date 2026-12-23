const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080").replace(/\/$/, "");
const ACCESS_TOKEN_STORAGE_KEY = "project-go-access-token";

export function getAccessToken(): string | null {
  return typeof window === "undefined" ? null : sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
}

export function setAccessTokenStorage(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) {
    sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
  } else {
    sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  }
}

export function bearerHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function isHeaderRecord(value: HeadersInit): value is Record<string, string> {
  return (
    !Array.isArray(value) &&
    (typeof Headers === "undefined" || !(value instanceof Headers))
  );
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const isMultipart = typeof FormData !== "undefined" && init.body instanceof FormData;
  const inputHeaders = init.headers;
  let headers: Record<string, string> = {};

  if (Array.isArray(inputHeaders)) {
    headers = Object.fromEntries(inputHeaders);
  } else if (typeof Headers !== "undefined" && inputHeaders instanceof Headers) {
    headers = Object.fromEntries(inputHeaders.entries());
  } else if (inputHeaders && isHeaderRecord(inputHeaders)) {
    headers = { ...inputHeaders };
  }

  const contentTypeKey = Object.keys(headers).find((key) => key.toLowerCase() === "content-type");
  if (isMultipart) {
    if (contentTypeKey) delete headers[contentTypeKey];
  } else if (!contentTypeKey) {
    headers["Content-Type"] = "application/json";
  }

  const token = getAccessToken();
  if (token) {
    const authKey = Object.keys(headers).find((key) => key.toLowerCase() === "authorization") ?? "Authorization";
    headers[authKey] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers,
  });

  const isPublicAuthPath = ["/login", "/demo-accounts"].some((suffix) => path.includes(`/api/v1/auth${suffix}`));
  if (response.status === 401 && !isPublicAuthPath && typeof window !== "undefined") {
    window.dispatchEvent(new Event("project-go:session-expired"));
  }
  return response;
}

export interface Profile {
  accountId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  enabled?: boolean;
}

export interface DemoLoginResponse {
  accessToken: string;
  account: Profile;
}

interface ApiEnvelope<T> {
  data?: T;
  message?: string;
}

export const authApi = {
  async listDemoAccounts(): Promise<Profile[]> {
    const response = await apiFetch("/api/v1/auth/demo-accounts");
    if (!response.ok) throw new Error("Failed to load demo accounts");
    const body = (await response.json()) as ApiEnvelope<Profile[]>;
    return body.data ?? [];
  },

  async login(emailOrAccountId: { email?: string; accountId?: string }): Promise<DemoLoginResponse> {
    const response = await apiFetch("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(emailOrAccountId),
    });
    if (!response.ok) throw new Error("Sign in failed");
    const body = (await response.json()) as ApiEnvelope<DemoLoginResponse>;
    if (!body.data) throw new Error("Invalid login response");
    return body.data;
  },

  async getProfile(token?: string): Promise<Profile> {
    const response = await apiFetch("/api/v1/auth/me", {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!response.ok) throw new Error("Unauthorized");
    const body = (await response.json()) as ApiEnvelope<Profile>;
    if (!body.data) throw new Error("Profile missing");
    return body.data;
  },
};
