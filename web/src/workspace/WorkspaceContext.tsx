import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { currentSpace, enterSpace } from "@/api/http";
import { workspacesApi, type Workspace } from "@domains/workspace/api";

type WorkspaceContextValue = {
  platform: boolean;
  admin: boolean;
  workspaces: Workspace[];
  current: Workspace | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  switchWorkspace: (id: number) => void;
  createWorkspace: (input: {
    name: string;
    slug?: string;
    description?: string | null;
  }) => Promise<Workspace>;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  children,
  platform,
  admin,
}: {
  children: ReactNode;
  platform: boolean;
  admin: boolean;
}) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const currentId = currentSpace();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const current = useMemo(() => workspaces.find((w) => w.id === currentId) || null, [workspaces, currentId]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { items } = await workspacesApi.list();
      setWorkspaces(items);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const switchWorkspace = useCallback(
    (id: number) => {
      if (!platform || !workspaces.some((w) => w.id === id)) return;
      enterSpace(id);
    },
    [workspaces, platform],
  );

  const createWorkspace = useCallback(
    async (input: { name: string; slug?: string; description?: string | null }) => {
      const { item } = await workspacesApi.create(input);
      setWorkspaces((prev) => [...prev, item]);
      return item;
    },
    [],
  );

  const value = useMemo(
    () => ({
      platform,
      admin,
      workspaces,
      current,
      loading,
      error,
      refresh,
      switchWorkspace,
      createWorkspace,
    }),
    [platform, admin, workspaces, current, loading, error, refresh, switchWorkspace, createWorkspace],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within WorkspaceProvider");
  }
  return ctx;
}
