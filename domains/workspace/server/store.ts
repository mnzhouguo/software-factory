import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "../../../server/src/db/pool.js";
import type { Workspace, WorkspaceCreateInput } from "./types.js";

type WorkspaceRow = Workspace & RowDataPacket;

const DEFAULT_SLUG = "openharmony";
const DEFAULT_NAME = "产品研发空间";

function slugify(input: string): string {
  const base = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  if (!base) return `ws-${Date.now().toString(36)}`;
  // Keep Chinese-friendly slugs readable in DB; ASCII fallback for empty after strip.
  const ascii = base.replace(/[^\w-]+/g, "");
  return ascii || `ws-${Date.now().toString(36)}`;
}

export async function ensureDefaultWorkspace(): Promise<Workspace> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO workspaces (slug, name, description)
     VALUES (:slug, :name, :description)
     ON DUPLICATE KEY UPDATE slug = VALUES(slug)`,
    {
      slug: DEFAULT_SLUG,
      name: DEFAULT_NAME,
      description: "产品研发与项目协作",
    },
  );
  const [rows] = await pool.query<WorkspaceRow[]>("SELECT * FROM workspaces WHERE slug = :slug LIMIT 1", {
    slug: DEFAULT_SLUG,
  });
  if (!rows[0]) throw new Error("failed to ensure default workspace");
  return rows[0];
}

export async function listWorkspaces(space?: number): Promise<Workspace[]> {
  const pool = getPool();
  const [rows] = await pool.query<WorkspaceRow[]>(
    "SELECT * FROM workspaces WHERE (:space IS NULL OR id=:space) ORDER BY id ASC",
    { space: space ?? null },
  );
  return rows;
}

export async function getWorkspace(id: number): Promise<Workspace | null> {
  const pool = getPool();
  const [rows] = await pool.query<WorkspaceRow[]>("SELECT * FROM workspaces WHERE id = :id", { id });
  return rows[0] || null;
}

export async function getWorkspaceBySlug(slug: string): Promise<Workspace | null> {
  const pool = getPool();
  const [rows] = await pool.query<WorkspaceRow[]>("SELECT * FROM workspaces WHERE slug = :slug", { slug });
  return rows[0] || null;
}

export async function createWorkspace(input: WorkspaceCreateInput): Promise<Workspace> {
  const pool = getPool();
  const name = input.name.trim();
  if (!name) throw new Error("工作空间名称不能为空");

  let slug = (input.slug || slugify(name)).trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{0,62}$/.test(slug)) {
    slug = slugify(name);
  }

  const taken = await getWorkspaceBySlug(slug);
  if (taken) {
    slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  }

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO workspaces (slug, name, description)
     VALUES (:slug, :name, :description)`,
    {
      slug,
      name,
      description: input.description?.trim() || null,
    },
  );
  const created = await getWorkspace(result.insertId);
  if (!created) throw new Error("创建工作空间失败");
  return created;
}

export async function updateWorkspace(
  id: number,
  patch: { name?: string; description?: string | null },
): Promise<Workspace> {
  const current = await getWorkspace(id);
  if (!current) throw new Error("工作空间不存在");

  const name = patch.name?.trim() || current.name;
  const description =
    patch.description === undefined ? current.description : patch.description?.trim() || null;

  await getPool().query(
    `UPDATE workspaces
     SET name = :name, description = :description
     WHERE id = :id`,
    { id, name, description },
  );
  const updated = await getWorkspace(id);
  if (!updated) throw new Error("更新工作空间失败");
  return updated;
}
