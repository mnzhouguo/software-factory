import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { setHttpWorkspaceId } from "@/api/http";
import {
  workspacesApi,
  type Workspace,
} from "@domains/workspace/api";

const STORAGE_KEY = "oh.workspaceId";

type WorkspaceContextValue = {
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

function readStoredId(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function persistId(id: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(id));
  } catch {
    /* ignore */
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentId, setCurrentId] = useState<number | null>(readStoredId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const current = useMemo(
    () => workspaces.find((w) => w.id === currentId) || workspaces[0] || null,
    [workspaces, currentId],
  );

  // Page effects must see the selected workspace on their first request.
  useLayoutEffect(() => {
    setHttpWorkspaceId(current?.id ?? null);
  }, [current?.id]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { items } = await workspacesApi.list();
      setWorkspaces(items);
      setCurrentId((prev) => {
        if (prev && items.some((w) => w.id === prev)) return prev;
        const stored = readStoredId();
        if (stored && items.some((w) => w.id === stored)) return stored;
        return items[0]?.id ?? null;
      });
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
      if (!workspaces.some((w) => w.id === id)) return;
      setCurrentId(id);
      persistId(id);
      setHttpWorkspaceId(id);
    },
    [workspaces],
  );

  const createWorkspace = useCallback(
    async (input: {
      name: string;
      slug?: string;
      description?: string | null;
    }) => {
      const { item } = await workspacesApi.create(input);
      setWorkspaces((prev) => [...prev, item]);
      setCurrentId(item.id);
      persistId(item.id);
      setHttpWorkspaceId(item.id);
      return item;
    },
    [],
  );

  const value = useMemo(
    () => ({
      workspaces,
      current,
      loading,
      error,
      refresh,
      switchWorkspace,
      createWorkspace,
    }),
    [
      workspaces,
      current,
      loading,
      error,
      refresh,
      switchWorkspace,
      createWorkspace,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within WorkspaceProvider");
  }
  return ctx;
}
