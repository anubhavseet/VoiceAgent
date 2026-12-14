export function getApiBase(): string {
  return localStorage.getItem("va_api_base") || "http://localhost:4000";
}

export function setApiBase(url: string) {
  localStorage.setItem("va_api_base", url.trim().replace(/\/$/, ""));
}

export function getToken(): string {
  return localStorage.getItem("va_token") || "";
}

export function setToken(token: string) {
  if (token) {
    localStorage.setItem("va_token", token);
  } else {
    localStorage.removeItem("va_token");
  }
}

export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const base = getApiBase();
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { message?: string }).message || `HTTP ${res.status}`);
  }
  return data as T;
}
