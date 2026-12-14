import type { NextFunction, Request, Response } from "express";
import { ensureDefaultWorkspace, getWorkspace } from "./store.js";
import type { Workspace } from "./types.js";

export type WorkspaceRequest = Request & {
  workspace: Workspace;
  workspaceId: number;
};

declare global {
  namespace Express {
    interface Request {
      workspace?: Workspace;
      workspaceId?: number;
    }
  }
}

function parseWorkspaceId(raw: unknown): number | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

/** Resolve X-Workspace-Id (or ?workspaceId=) and attach to request. */
export async function requireWorkspace(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const headerId = parseWorkspaceId(req.header("x-workspace-id"));
    const queryId = parseWorkspaceId(req.query.workspaceId);
    const id = headerId ?? queryId;

    if (id != null) {
      const workspace = await getWorkspace(id);
      if (!workspace) {
        res.status(404).json({ error: "工作空间不存在" });
        return;
      }
      req.workspace = workspace;
      req.workspaceId = workspace.id;
      next();
      return;
    }

    const fallback = await ensureDefaultWorkspace();
    req.workspace = fallback;
    req.workspaceId = fallback.id;
    next();
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
}
