import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { z } from 'zod'
import { getPool } from '../../../server/src/db/pool.js'
import { requireWorkspace } from '../../workspace/server/middleware.js'
import { listEmployees } from './employees.js'

const nameSchema = z.string().trim().min(1).max(120)
const descSchema = z.string().trim().min(1).max(500)
const categorySchema = z.string().trim().max(60).default('')
const contentSchema = z.string().trim().max(100000).default('')

const skillBody = z.object({
  name: nameSchema,
  description: descSchema,
  category: categorySchema,
  content: contentSchema,
  enabled: z.boolean().default(true),
})

const connectorBody = z.object({
  name: nameSchema,
  description: descSchema,
  kind: z.string().trim().max(60).default('harmony'),
  endpoint: z
    .union([
      z.literal(''),
      z
        .string()
        .trim()
        .url()
        .max(2048)
        .regex(/^https?:\/\//),
    ])
    .default(''),
  enabled: z.boolean().default(true),
})

export async function ensureCollabCatalogSchema(): Promise<void> {
  const pool = getPool()
  await pool.query(`CREATE TABLE IF NOT EXISTS collab_skills (
    workspace_id BIGINT NOT NULL,
    id CHAR(36) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(500) NOT NULL,
    category VARCHAR(60) NOT NULL DEFAULT '',
    content LONGTEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    PRIMARY KEY (workspace_id, id),
    KEY idx_collab_skills_name (workspace_id, name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
  await pool.query(`CREATE TABLE IF NOT EXISTS collab_connectors (
    workspace_id BIGINT NOT NULL,
    id CHAR(36) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(500) NOT NULL,
    kind VARCHAR(60) NOT NULL DEFAULT 'harmony',
    endpoint VARCHAR(2048) NOT NULL DEFAULT '',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    PRIMARY KEY (workspace_id, id),
    KEY idx_collab_connectors_name (workspace_id, name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
}

function skillView(row: RowDataPacket) {
  return {
    id: row.id as string,
    name: row.name as string,
    description: row.description as string,
    category: row.category as string,
    content: row.content as string,
    enabled: !!row.enabled,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  }
}

function connectorView(row: RowDataPacket) {
  return {
    id: row.id as string,
    name: row.name as string,
    description: row.description as string,
    kind: row.kind as string,
    endpoint: row.endpoint as string,
    enabled: !!row.enabled,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  }
}

function extractDescription(content: string): string {
  const match = content.match(/^---[\s\S]*?description:\s*(.+)$/m)
  if (match?.[1]) return match[1].trim().replace(/^['"]|['"]$/g, '')
  const line = content
    .split('\n')
    .map((s) => s.trim())
    .find((s) => s && !s.startsWith('#') && !s.startsWith('---'))
  return line || 'Agent 已发布技能'
}

export const collabCatalogRouter = Router()
collabCatalogRouter.use(requireWorkspace)

collabCatalogRouter.get('/collab/skills', async (req, res) => {
  try {
    const workspaceId = req.workspaceId!
    const enabledOnly = req.query.enabled === '1'
    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT * FROM collab_skills WHERE workspace_id = ?
       ${enabledOnly ? 'AND enabled = 1' : ''}
       ORDER BY name`,
      [workspaceId],
    )
    res.json({ items: rows.map(skillView) })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

collabCatalogRouter.post('/collab/skills', async (req, res) => {
  try {
    const workspaceId = req.workspaceId!
    const body = skillBody.parse(req.body)
    const now = Date.now()
    const id = randomUUID()
    await getPool().query(
      `INSERT INTO collab_skills
      (workspace_id, id, name, description, category, content, enabled, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        workspaceId,
        id,
        body.name,
        body.description,
        body.category,
        body.content,
        body.enabled ? 1 : 0,
        now,
        now,
      ],
    )
    res.status(201).json({
      id,
      ...body,
      createdAt: now,
      updatedAt: now,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: '字段无效' })
      return
    }
    res.status(500).json({ error: String(err) })
  }
})

collabCatalogRouter.put('/collab/skills/:id', async (req, res) => {
  try {
    const workspaceId = req.workspaceId!
    const body = skillBody.parse(req.body)
    const now = Date.now()
    const [result] = await getPool().query<ResultSetHeader>(
      `UPDATE collab_skills SET name=?, description=?, category=?, content=?, enabled=?, updated_at=?
       WHERE workspace_id=? AND id=?`,
      [
        body.name,
        body.description,
        body.category,
        body.content,
        body.enabled ? 1 : 0,
        now,
        workspaceId,
        req.params.id,
      ],
    )
    if (!result.affectedRows) {
      res.status(404).json({ error: '技能不存在' })
      return
    }
    res.json({ id: req.params.id, ...body, updatedAt: now })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: '字段无效' })
      return
    }
    res.status(500).json({ error: String(err) })
  }
})

collabCatalogRouter.delete('/collab/skills/:id', async (req, res) => {
  try {
    const [result] = await getPool().query<ResultSetHeader>(
      'DELETE FROM collab_skills WHERE workspace_id=? AND id=?',
      [req.workspaceId, req.params.id],
    )
    if (!result.affectedRows) {
      res.status(404).json({ error: '技能不存在' })
      return
    }
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

collabCatalogRouter.get('/collab/connectors', async (req, res) => {
  try {
    const workspaceId = req.workspaceId!
    const enabledOnly = req.query.enabled === '1'
    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT * FROM collab_connectors WHERE workspace_id = ?
       ${enabledOnly ? "AND enabled = 1 AND endpoint <> ''" : ''}
       ORDER BY name`,
      [workspaceId],
    )
    res.json({ items: rows.map(connectorView) })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

collabCatalogRouter.post('/collab/connectors', async (req, res) => {
  try {
    const workspaceId = req.workspaceId!
    const body = connectorBody.parse(req.body)
    const now = Date.now()
    const id = randomUUID()
    await getPool().query(
      `INSERT INTO collab_connectors
      (workspace_id, id, name, description, kind, endpoint, enabled, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        workspaceId,
        id,
        body.name,
        body.description,
        body.kind,
        body.endpoint,
        body.enabled ? 1 : 0,
        now,
        now,
      ],
    )
    res.status(201).json({ id, ...body, createdAt: now, updatedAt: now })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: '字段无效' })
      return
    }
    res.status(500).json({ error: String(err) })
  }
})

collabCatalogRouter.put('/collab/connectors/:id', async (req, res) => {
  try {
    const workspaceId = req.workspaceId!
    const body = connectorBody.parse(req.body)
    const now = Date.now()
    const [result] = await getPool().query<ResultSetHeader>(
      `UPDATE collab_connectors SET name=?, description=?, kind=?, endpoint=?, enabled=?, updated_at=?
       WHERE workspace_id=? AND id=?`,
      [
        body.name,
        body.description,
        body.kind,
        body.endpoint,
        body.enabled ? 1 : 0,
        now,
        workspaceId,
        req.params.id,
      ],
    )
    if (!result.affectedRows) {
      res.status(404).json({ error: '连接器不存在' })
      return
    }
    res.json({ id: req.params.id, ...body, updatedAt: now })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: '字段无效' })
      return
    }
    res.status(500).json({ error: String(err) })
  }
})

collabCatalogRouter.delete('/collab/connectors/:id', async (req, res) => {
  try {
    const [result] = await getPool().query<ResultSetHeader>(
      'DELETE FROM collab_connectors WHERE workspace_id=? AND id=?',
      [req.workspaceId, req.params.id],
    )
    if (!result.affectedRows) {
      res.status(404).json({ error: '连接器不存在' })
      return
    }
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

/** 专家 = Agent 集群中已发布的 Agent Skill。 */
collabCatalogRouter.get('/collab/experts', async (req, res) => {
  try {
    const workspaceId = req.workspaceId!
    const employees = listEmployees(workspaceId)
    const byId = new Map(employees.map((e) => [e.id, e]))
    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT id, agent_id AS agentId, action,
        published_name AS name, published_content AS content,
        published_version AS publishedVersion
       FROM agent_skills
       WHERE workspace_id = ? AND published_version IS NOT NULL
       ORDER BY published_name`,
      [workspaceId],
    )
    const items = rows.map((row) => {
      const agent = byId.get(String(row.agentId))
      return {
        id: row.id as string,
        agentId: row.agentId as string,
        action: row.action as string,
        name: (row.name as string) || (row.action as string),
        description: extractDescription(String(row.content || '')),
        publishedVersion: Number(row.publishedVersion),
        agentRole: agent?.role || '未命名岗位',
        agentNickname: agent?.nickname || '',
        tags: agent?.skills || [],
      }
    })
    res.json({ items })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})
