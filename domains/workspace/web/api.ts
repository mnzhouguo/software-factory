import { apiRequest } from "@/api/http";

export type Workspace = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

export const workspacesApi = {
  list: () => apiRequest<{ items: Workspace[] }>("/api/workspaces"),
  get: (id: number) =>
    apiRequest<{ item: Workspace }>(`/api/workspaces/${id}`),
  create: (body: {
    name: string;
    slug?: string;
    description?: string | null;
  }) =>
    apiRequest<{ item: Workspace }>("/api/workspaces", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  update: (
    id: number,
    body: { name?: string; description?: string | null },
  ) =>
    apiRequest<{ item: Workspace }>(`/api/workspaces/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
};
