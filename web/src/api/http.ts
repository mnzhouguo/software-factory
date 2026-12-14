/** Shared fetch that injects current workspace isolation header. */

let currentWorkspaceId: number | null = null;

export function setHttpWorkspaceId(id: number | null) {
  currentWorkspaceId = id;
}

export function getHttpWorkspaceId(): number | null {
  return currentWorkspaceId;
}

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (!headers.has("content-type") && init?.body) {
    headers.set("content-type", "application/json");
  }
  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (currentWorkspaceId != null && !headers.has("x-workspace-id")) {
    headers.set("x-workspace-id", String(currentWorkspaceId));
  }

  const res = await fetch(path, {
    ...init,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
  }
  return data as T;
}
