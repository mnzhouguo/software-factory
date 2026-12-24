import { randomUUID } from 'node:crypto'
import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import { z } from 'zod'

export const assetSchema = `CREATE TABLE IF NOT EXISTS project_assets (
  space BIGINT NOT NULL, project VARCHAR(38) NOT NULL, id CHAR(36) NOT NULL,
  parent VARCHAR(36) NOT NULL, name VARCHAR(120) NOT NULL, kind VARCHAR(8) NOT NULL,
  version INT NOT NULL, updatedAt BIGINT NOT NULL, content MEDIUMBLOB, sortIndex INT NULL,
  PRIMARY KEY(space,project,id), INDEX(space,project,parent)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`

type Legacy = { id: string; name: string; mime: string; kind: string }
export class AssetError extends Error {}
function check(value: unknown, reason: string): asserts value {
  if (!value) throw new AssetError(reason)
}

export async function assetIndex(db: PoolConnection, space: number, project: string, legacy: Legacy[] = []) {
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT id,parent,name,kind,version,updatedAt,sortIndex,OCTET_LENGTH(content) AS size FROM project_assets WHERE space=? AND project=? ORDER BY updatedAt DESC',
    [space, project],
  )
  const ids = new Set(rows.map((a) => a.id))
  return [...rows, ...legacy.filter((a) => !ids.has(a.id))]
}

const uuid = z.string().uuid()
const parentId = z.union([uuid, z.literal('')])
const command = z.discriminatedUnion('op', [
  z.object({ op: z.literal('asset_read'), id: uuid }),
  z.object({ op: z.literal('asset_move'), id: uuid, from: parentId, parent: parentId, ids: z.array(uuid).min(1) }),
  z.object({ op: z.literal('asset_reorder'), parent: parentId, ids: z.array(uuid).min(2) }),
  z.object({
    op: z.literal('asset_delete'),
    id: uuid,
    confirm: z.literal(true),
    versions: z.record(uuid, z.number().int().positive()),
  }),
  z.object({
    op: z.literal('asset_create'),
    id: uuid.optional(),
    parent: parentId,
    kind: z.enum(['folder', 'file']),
    name: z.string().trim().min(1).max(120),
    data: z.string().optional(),
    confirm: z.boolean().optional(),
  }),
  z.object({
    op: z.literal('asset_save'),
    id: uuid,
    version: z.number().int().nonnegative(),
    text: z.string(),
    confirm: z.boolean().optional(),
  }),
])
const limit = 10 * 1024 * 1024

// Callers check membership and lock the parent project before any write.
export async function projectAsset(
  db: PoolConnection,
  space: number,
  project: string,
  owner: boolean,
  input: unknown,
  legacy: Legacy[] = [],
) {
  const b = command.parse(input)
  const scope = [space, project]
  if (b.op === 'asset_read') {
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT version,content FROM project_assets WHERE space=? AND project=? AND id=? AND kind='file'",
      [...scope, b.id],
    )
    if (!rows.length) {
      check(
        legacy.some((a) => a.id === b.id && a.kind === 'file'),
        '文件不存在或已移除',
      )
      return { version: 0 }
    }
    return { version: rows[0].version, data: rows[0].content.toString('base64') }
  }
  check(owner, '仅项目负责人或有管理权限的账号可修改项目资产')
  if (b.op === 'asset_reorder' || b.op === 'asset_move') {
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id,parent,kind,name FROM project_assets WHERE space=? AND project=? FOR UPDATE', scope,
    )
    const siblings = rows.filter((a) => a.parent === b.parent)
    if (b.op === 'asset_move') {
      const index = new Map(rows.map((a) => [a.id, a]))
      const item = index.get(b.id)
      check(item && item.parent === b.from && b.parent !== b.from, '文件位置已变化，请刷新后重试')
      const seen = new Set([item.id])
      let parent = b.parent
      while (parent) {
        check(!seen.has(parent), '不能移入自身或下级目录')
        seen.add(parent)
        const folder = index.get(parent)
        check(folder?.kind === 'folder', '目标文件夹不存在')
        parent = folder.parent
      }
      check(!siblings.some((a) => a.name.toLowerCase() === item.name.toLowerCase()), '目标目录已有同名文件或文件夹')
      siblings.push(item)
    }
    const ids = new Set(b.ids)
    check(
      ids.size === b.ids.length && siblings.length === ids.size && siblings.every((row) => ids.has(row.id)),
      '目录内容已变化，请刷新后重新排序',
    )
    if (b.op === 'asset_move') {
      await db.execute('UPDATE project_assets SET parent=? WHERE space=? AND project=? AND id=?', [b.parent, ...scope, b.id])
    }
    await db.query(
      'UPDATE project_assets SET sortIndex=FIELD(id, ?) WHERE space=? AND project=? AND parent=?',
      [b.ids, ...scope, b.parent],
    )
    return { ok: true }
  }
  if (b.op === 'asset_delete') {
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id,parent,version FROM project_assets WHERE space=? AND project=? FOR UPDATE', scope,
    )
    const children = new Map<string, string[]>()
    const versions = new Map<string, number>()
    for (const row of rows) {
      versions.set(row.id, row.version)
      if (!children.has(row.parent)) children.set(row.parent, [])
      children.get(row.parent)!.push(row.id)
    }
    const ids = new Set([b.id])
    for (const id of ids) {
      check(versions.has(id) && versions.get(id) === b.versions[id], '文件或目录已变化，请刷新后重新确认')
      for (const child of children.get(id) ?? []) ids.add(child)
    }
    check(ids.size === Object.keys(b.versions).length, '目录内容已变化，请刷新后重新确认')
    await db.query('DELETE FROM project_assets WHERE space=? AND project=? AND id IN (?)', [...scope, [...ids]])
    return { ok: true }
  }
  const now = Date.now()
  if (b.op === 'asset_create') {
    const { parent, kind, name } = b
    check(!/[<>:"/\\|?*\x00-\x1f]|\.$/.test(name), '名称包含无效字符')
    const index = await assetIndex(db, space, project, legacy)
    check(!parent || index.some((a) => a.id === parent && a.kind === 'folder'), '目标文件夹不存在')
    check(
      !index.some(
        (a) => (('parent' in a && a.parent) || '') === parent && a.name.toLowerCase() === name.toLowerCase(),
      ),
      '此目录已有同名文件或文件夹',
    )
    let content: Buffer | null = null
    if (kind === 'file') {
      check(/\.(md|markdown|pdf|docx?|xlsx?|pptx?)$/i.test(name), '不支持此文件格式')
      check(b.data === undefined ? /\.(md|markdown)$/i.test(name) : b.confirm, '请确认共享文件')
      content = Buffer.from(b.data ?? '', 'base64')
      check(content.length <= limit && content.toString('base64') === (b.data ?? ''), '文件过大或内容无效')
      if (/\.(md|markdown)$/i.test(name)) {
        try {
          new TextDecoder('utf-8', { fatal: true }).decode(content)
        } catch {
          throw new AssetError('请使用 UTF-8 编码的 Markdown 文件')
        }
      } else check(content.length, '不能上传空文档')
    }
    const id = b.id ?? randomUUID()
    check(!index.some((a) => a.id === id), '文件编号已存在')
    await db.execute(
      'INSERT INTO project_assets (space,project,id,parent,name,kind,version,updatedAt,content) VALUES (?,?,?,?,?,?,1,?,?)',
      [...scope, id, parent, name, kind, now, content],
    )
    return { id, version: 1 }
  }
  const content = Buffer.from(b.text)
  check(content.length <= limit, 'Markdown 不能超过 10 MB')
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT name,kind,version FROM project_assets WHERE space=? AND project=? AND id=? FOR UPDATE',
    [...scope, b.id],
  )
  const old = legacy.find((a) => a.id === b.id)
  if (!rows.length && old && !b.version) {
    check(b.confirm && old.kind === 'file' && old.mime === 'text/markdown', '请确认共享 Markdown')
    const name = /\.(md|markdown)$/i.test(old.name) ? old.name : old.name.slice(0, 117) + '.md'
    await db.execute(
      "INSERT INTO project_assets (space,project,id,parent,name,kind,version,updatedAt,content) VALUES (?,?,?,'',?,'file',1,?,?)",
      [...scope, b.id, name, now, content],
    )
  } else {
    check(rows[0]?.version === b.version, '文件已更新，请先复制草稿，再重新载入最新版本')
    check(rows[0].kind === 'file' && /\.(md|markdown)$/i.test(rows[0].name), '只允许编辑 Markdown')
    await db.execute(
      'UPDATE project_assets SET content=?,version=version+1,updatedAt=? WHERE space=? AND project=? AND id=?',
      [content, now, ...scope, b.id],
    )
  }
  return { id: b.id, version: b.version + 1 }
}
