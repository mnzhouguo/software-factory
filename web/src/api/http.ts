const tokenKey = "oh.console.token";
const spaceKey = "oh.console.space";

export function currentSpace() {
  return Number(sessionStorage.getItem(spaceKey));
}

export function enterSpace(id: number) {
  sessionStorage.setItem(spaceKey, String(id));
  location.replace("/work");
}

export function hasSession() {
  return Boolean(sessionStorage.getItem(tokenKey) && currentSpace());
}

export function loginPath() {
  const { pathname, search, hash } = location;
  return "/login?returnTo=" + encodeURIComponent(pathname + search + hash);
}

export function endSession(space = currentSpace()) {
  sessionStorage.removeItem(tokenKey);
  sessionStorage.setItem(spaceKey, String(space));
  location.replace(loginPath());
}

export async function apiFetch(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (currentSpace() && !headers.has("x-workspace-id")) headers.set("x-workspace-id", String(currentSpace()));
  const token = sessionStorage.getItem(tokenKey);
  if (token) headers.set("authorization", "Bearer " + token);

  const res = await fetch(path, { ...init, headers });
  if (
    (res.status === 401 || (res.status === 403 && path === "/api/console/session")) &&
    token &&
    token === sessionStorage.getItem(tokenKey)
  )
    endSession();
  return res;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as T;
}

export async function login(space: number, name: string, password: string) {
  const result = await apiRequest<{ token: string }>("/api/work/team", {
    method: "POST",
    headers: { "x-workspace-id": String(space) },
    body: JSON.stringify({ op: "login", scope: "console", name, password }),
  });
  sessionStorage.setItem(spaceKey, String(space));
  sessionStorage.setItem(tokenKey, result.token);
}

export async function logout(space = currentSpace()) {
  try {
    await apiRequest("/api/work/team", {
      method: "POST",
      body: JSON.stringify({ op: "logout" }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Always remove the local credential, including when offline.
  } finally {
    endSession(space);
  }
}
