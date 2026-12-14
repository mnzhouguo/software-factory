export type Workspace = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

export type WorkspaceCreateInput = {
  name: string;
  slug?: string;
  description?: string | null;
};
