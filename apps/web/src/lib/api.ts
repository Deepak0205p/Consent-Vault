import { auth } from "@/src/lib/firebase";

const PUBLIC_API_PREFIXES = [
  "/health",
  "/api/v/",
  "/api/audit/verify",
  "/api/firewall/check",
];

function isPublicApiPath(path: string): boolean {
  return PUBLIC_API_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(prefix) || path.startsWith(`${prefix}?`)
  );
}

export function getApiBaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!url) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }
  return url.replace(/\/+$/, "");
}

export function getWsBaseUrl(): string {
  return getApiBaseUrl().replace(/^http/, "ws");
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 12000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const authHeaders: Record<string, string> = {};
  if (!isPublicApiPath(path)) {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      clearTimeout(timer);
      throw new Error("Authentication required. Please sign in again.");
    }
    const idToken = await currentUser.getIdToken();
    authHeaders.Authorization = `Bearer ${idToken}`;
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
        ...(options.headers ?? {}),
      },
    });

    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      throw new Error("Session expired or unauthorized. Please sign in again.");
    }
    if (!res.ok) {
      const errMsg =
        typeof (data as { error?: unknown }).error === "string"
          ? (data as { error: string }).error
          : `Request failed (${res.status})`;
      throw new Error(errMsg);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}
