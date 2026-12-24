import { projectCatalog } from './capabilities.js'
import { assetIndex, AssetError, projectAsset, assetSchema } from './assets.js'
import { team, ensureTeamSchema, requireConsole, projectGrants } from './team.js'
import { Router } from 'express'
import { createHash, randomUUID } from 'node:crypto'
import type { RowDataPacket } from 'mysql2/promise'
import { z } from 'zod'
import { getPool } from '../../../server/src/db/pool.js'
import { requireWorkspace } from '../../workspace/server/middleware.js'
import { listEmployees } from '../../agent/server/employees.js'

export async function ensureWorkSchema() {
  await ensureTeamSchema()
  await getPool().query(assetSchema)
  const [columns] = await getPool().query<RowDataPacket[]>("SHOW COLUMNS FROM project_assets LIKE 'sortIndex'")
  if (!columns.length) await getPool().query('ALTER TABLE project_assets ADD COLUMN sortIndex INT NULL')
  await getPool().query(
    'CREATE TABLE IF NOT EXISTS work_projects (workspace_id BIGINT NOT NULL, id CHAR(36) NOT NULL, body LONGTEXT NOT NULL, PRIMARY KEY(workspace_id,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  )
}
const label = z.string().trim().min(1).max(120)
const note = z.string().trim().min(1).max(100000)
const softNote = z.string().trim().max(100000).default('')
const user = z.string().regex(/^[a-f0-9]{64}$/)
const refId = z.string().trim().min(1).max(64)
const expertRef = z.object({
  id: refId,
  agentId: refId,
  action: z.string().trim().max(80).default(''),
  name: z.string().trim().max(120).default(''),
})
const planStatus = z.enum(['todo', 'doing', 'paused', 'done'])
const planItem = z.object({
  title: label,
  description: softNote,
  status: planStatus.default('todo'),
  priority: z.string().trim().max(40).default(''),
  tags: z.array(z.string().trim().max(40)).max(20).default([]),
  startAt: z.string().trim().max(40).default(''),
  dueAt: z.string().trim().max(40).default(''),
  assignee: z.string().trim().max(64).default(''),
})
const assetItem = z.object({
  name: label,
  kind: z.enum(['folder', 'file']).default('file'),
  mime: z.string().trim().max(120).default(''),
  size: z.number().int().min(0).max(5_000_000_000).default(0),
})
const scheduleItem = z.object({
  title: label,
  description: softNote,
  cron: z.string().trim().max(80).default(''),
  enabled: z.boolean().default(true),
})
const project = z.object({
  title: label,
  goal: note,
  members: z.array(user).max(100).default([]),
  knowledge: z.string().max(500000).default(''),
  template: z.string().trim().max(64).default(''),
  experts: z.array(expertRef).max(50).default([]),
  skills: z.array(refId).max(50).default([]),
  connectors: z.array(refId).max(50).default([]),
})
const task = z.object({
  title: label,
  criteria: note,
  agent: label,
  assignee: user,
  due: z.string().datetime(),
  mode: z.enum(['auto', 'guided', 'manual']),
  depends: z.array(z.string().uuid()).max(50).default([]),
  skill: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64).default('digest'),
  repeatDays: z.number().int().min(0).max(365).default(0),
})
type Event = { at: number; actor: string; action: string; text: string }
type Task = z.infer<typeof task> & {
  id: string
  status: string
  events: Event[]
  versions: Event[]
  device?: string
  lease?: string
  until?: number
  rev: number
}
type Feed = { id: string; at: number; actor: string; name: string; text: string }
type Plan = z.infer<typeof planItem> & { id: string; taskId?: string; createdAt: number; updatedAt: number }
type Asset = z.infer<typeof assetItem> & {
  id: string
  updatedBy: string
  updatedAt: number
  metadataOnly?: boolean
}
type Schedule = z.infer<typeof scheduleItem> & { id: string; createdAt: number }
type Project = z.infer<typeof project> & {
  id: string
  owner: string
  tasks: Task[]
  nodes: Record<string, number>
  createdAt: number
  updatedAt: number
  archived?: boolean
  feed: Feed[]
  planItems: Plan[]
  assets: Asset[]
  schedules: Schedule[]
}
const fresh = (input: z.infer<typeof task>): Task => ({
  ...input,
  id: randomUUID(),
  status: input.mode === 'auto' ? 'queued' : 'pending',
  events: [],
  versions: [],
  rev: 1,
})
class Conflict extends Error {}
function check(ok: unknown, message = '状态已变更，请刷新后重试'): asserts ok {
  if (!ok) throw new Conflict(message)
}
function release(t: Task, status: string) {
  t.status = status
  delete t.lease
  delete t.until
}
function ready(p: Project, t: Task) {
  return t.depends.every((id) => p.tasks.some((it) => it.id === id && it.status === 'done'))
}
function expire(p: Project, now: number) {
  for (const t of p.tasks)
    if (t.status === 'running' && (t.until ?? 0) <= now) {
      release(t, 'queued')
      t.rev++
      t.events.push({ at: now, actor: 'system', action: 'expired', text: '节点离线，重新排队' })
    }
  for (const [id, at] of Object.entries(p.nodes)) if (now - at > 60000) delete p.nodes[id]
}
function normalize(p: Project, now = Date.now()): Project {
  if (!p.createdAt) p.createdAt = 0
  if (!p.updatedAt) p.updatedAt = p.createdAt || now
  if (p.template === undefined) p.template = ''
  if (!p.experts) p.experts = []
  if (!p.skills) p.skills = []
  if (!p.connectors) p.connectors = []
  if (!p.feed) p.feed = []
  if (!p.planItems) p.planItems = []
  if (!p.assets) p.assets = []
  if (!p.schedules) p.schedules = []
  if (!p.tasks) p.tasks = []
  if (!p.nodes) p.nodes = {}
  return p
}
function welcomeFeed(now: number): Feed {
  return {
    id: randomUUID(),
    at: now,
    actor: 'system',
    name: '系统助手',
    text: '欢迎进入项目工作台。可在右侧配置指令、连接器、专家与技能；在「计划」看板推进事项，在「资产」沉淀资料，在「任务」跟踪执行与验收。',
  }
}

export const workRouter = Router()
workRouter.use('/team', team)
workRouter.use(requireWorkspace)
workRouter.post(
  '/',
  (req, res, next) => {
    if (req.body?.scope === 'workspace') return requireConsole(req, res, next)
    next()
  },
  async (req, res) => {
    const workspace = req.workspaceId!
    const b = req.body
    if (
      Number(req.header('x-workspace-id')) !== workspace ||
      (!res.locals.admin && !user.safeParse(b?.key).success)
    ) {
      res.status(401).json({ error: '需要工作空间和设备身份' })
      return
    }
    const me = createHash('sha256')
      .update(res.locals.admin ? 'console:' + res.locals.admin.id : b.key)
      .digest('hex')
    const agents = listEmployees(workspace).map(({ id, role }) => ({ id, role }))
    const db = await getPool()
      .getConnection()
      .catch(() => null)
    if (!db) {
      res.status(503).json({ error: '暂时无法连接任务库' })
      return
    }
    try {
      await db.beginTransaction()
      const now = Date.now()
      const account = res.locals.admin
      const consoleScope = !!account
      const grants = account
        ? await projectGrants(db, workspace, 'device', account.admin ? undefined : account.id)
        : []
      const canAccess = (p: Project) =>
        consoleScope ? account.admin || grants.some((g) => g.project === p.id) : p.members.includes(me)
      let result: unknown = {}
      if (b.op === 'list') {
        const [rows] = await db.query<RowDataPacket[]>(
          'SELECT body FROM work_projects WHERE workspace_id=?',
          [workspace],
        )
        const catalog = await projectCatalog(db, workspace)
        const [published] = await db.query<RowDataPacket[]>(
          'SELECT agent_id,action,published_name AS name FROM agent_skills WHERE workspace_id=? AND published_version IS NOT NULL',
          [workspace],
        )
        const positions = agents.map(a => ({
          ...a,
          actions: published.filter(row => row.agent_id === a.id).map(({ action, name }) => ({ action, name })),
        }))
        const projects: Project[] = rows
          .map((row) => {
            const p = normalize(JSON.parse(row.body) as Project, now)
            return p
          })
          .filter((p) => !p.archived && canAccess(p))
        for (const p of projects) {
          expire(p, now)
          for (const t of p.tasks) delete t.lease
        }
        for (const p of projects)
          Object.assign(p, {
            assets: await assetIndex(db, workspace, p.id, p.assets),
            managers: account?.admin
              ? grants.filter((g) => g.project === p.id).map((g) => g.member)
              : undefined,
          })
        result =
          !consoleScope && !projects.length
            ? { me, projects, agents: [], catalog: { skills: {}, connectors: {} } }
            : { me, projects, agents: positions, catalog }
      } else if (b.op === 'create') {
        if (!account?.admin) {
          await db.rollback()
          res.status(403).json({ error: '仅空间管理员可创建设备项目' })
          return
        }
        const data = project.parse(b)
        const p: Project = {
          ...data,
          id: randomUUID(),
          owner: me,
          members: [...new Set([me, ...data.members])],
          tasks: [],
          nodes: {},
          createdAt: now,
          updatedAt: now,
          archived: false,
          feed: [welcomeFeed(now)],
          planItems: [],
          assets: [],
          schedules: [],
        }
        await db.query('INSERT INTO work_projects VALUES(?,?,?)', [workspace, p.id, JSON.stringify(p)])
        result = { id: p.id, createdAt: p.createdAt, template: p.template }
      } else {
        const [rows] = await db.query<RowDataPacket[]>(
          'SELECT body FROM work_projects WHERE workspace_id=? AND id=? FOR UPDATE',
          [workspace, z.string().uuid().parse(b.project)],
        )
        const p: Project | undefined = rows.length
          ? normalize(JSON.parse(rows[0].body) as Project, now)
          : undefined
        if (!p || !canAccess(p)) {
          await db.rollback()
          res.status(404).json({ error: '项目不存在或无权访问' })
          return
        }
        expire(p, now)
        const owner = p.owner === me || consoleScope
        const allowed = (id: string) => agents.some((a) => a.id === id)
        if (typeof b.op === 'string' && b.op.startsWith('asset_')) {
          check(!p.archived && canAccess(p), '项目不存在或无权访问')
          const asset = await projectAsset(db, workspace, p.id, owner, b, p.assets)
          result = asset
          if (b.op === 'asset_read' && b.minutes && asset.version === 0) {
            // Only the original device can resolve an old, unshared meeting record.
            const old = p.assets.find((a) => a.id === b.id)
            const { agent, path } = z
              .object({ agent: z.string().uuid(), path: z.string().max(500) })
              .parse(b.minutes)
            const title = /^(.+)-\d{8}\.md$/.exec(path)?.[1]
            check(
              old &&
                !old.metadataOnly &&
                old.updatedBy === me &&
                old.mime === 'text/markdown' &&
                title &&
                old.name === '头脑风暴纪要 · ' + title,
              '未找到匹配的会议纪要',
            )
            const [docs] = await db.query<RowDataPacket[]>(
              'SELECT d.content FROM agent_knowledge_documents d JOIN agent_knowledge_bases k ON k.id=d.knowledge_base_id WHERE k.workspace_id=? AND k.agent_id=? AND BINARY d.path=?',
              [workspace, agent, path],
            )
            check(docs.length === 1, '云端知识库原件不可用')
            result = { version: 0, content: docs[0].content }
          }
          if (b.op === 'asset_read') {
            await db.commit()
            res.json(result)
            return
          }
        } else if (b.op === 'archive') {
          check(owner)
          p.archived = true
        } else if (b.op === 'invite') {
          check(owner)
          const id = user.parse(b.member)
          if (!p.members.includes(id)) p.members.push(id)
        } else if (b.op === 'configure') {
          check(owner)
          if (b.goal !== undefined) p.goal = note.parse(b.goal)
          if (b.knowledge !== undefined) p.knowledge = z.string().max(500000).parse(b.knowledge)
          if (b.experts !== undefined) p.experts = z.array(expertRef).max(50).parse(b.experts)
          if (b.skills !== undefined) p.skills = z.array(refId).max(50).parse(b.skills)
          if (b.connectors !== undefined) p.connectors = z.array(refId).max(50).parse(b.connectors)
          result = { ok: true }
        } else if (b.op === 'add_feed') {
          const text = note.parse(b.text)
          const item: Feed = {
            id: randomUUID(),
            at: now,
            actor: me,
            name: res.locals.admin?.name ?? (me === p.owner ? '负责人' : '成员'),
            text,
          }
          p.feed.unshift(item)
          result = { id: item.id }
        } else if (b.op === 'add_plan') {
          const data = planItem.parse(b)
          const item: Plan = { ...data, id: randomUUID(), createdAt: now, updatedAt: now }
          p.planItems.unshift(item)
          result = { id: item.id }
        } else if (b.op === 'update_plan') {
          const item = p.planItems.find((x) => x.id === b.id)
          check(item, '计划事项不存在')
          if (b.title !== undefined) item.title = label.parse(b.title)
          if (b.description !== undefined) item.description = softNote.parse(b.description)
          if (b.status !== undefined) item.status = planStatus.parse(b.status)
          if (b.priority !== undefined) item.priority = z.string().trim().max(40).parse(b.priority)
          if (b.tags !== undefined) item.tags = z.array(z.string().trim().max(40)).max(20).parse(b.tags)
          if (b.startAt !== undefined) item.startAt = z.string().trim().max(40).parse(b.startAt)
          if (b.dueAt !== undefined) item.dueAt = z.string().trim().max(40).parse(b.dueAt)
          if (b.assignee !== undefined) item.assignee = z.string().trim().max(64).parse(b.assignee)
          item.updatedAt = now
          result = { ok: true }
        } else if (b.op === 'add_asset') {
          const data = assetItem.parse(b)
          const item: Asset = { ...data, id: randomUUID(), updatedBy: me, updatedAt: now, metadataOnly: true }
          p.assets.unshift(item)
          result = { id: item.id }
        } else if (b.op === 'add_schedule') {
          check(owner)
          const data = scheduleItem.parse(b)
          const item: Schedule = { ...data, id: randomUUID(), createdAt: now }
          p.schedules.unshift(item)
          result = { id: item.id }
        } else if (b.op === 'add') {
          check(owner)
          const data = task.parse(b)
          check(allowed(data.agent) && p.members.includes(data.assignee), '请选择项目成员与有效岗位')
          if (data.skill !== 'digest') {
            const [rows] = await db.query<RowDataPacket[]>(
              'SELECT 1 FROM agent_skills WHERE workspace_id=? AND agent_id=? AND action=? AND published_version IS NOT NULL',
              [workspace, data.agent, data.skill],
            )
            check(rows.length, '所选岗位未发布该技能')
          }
          check(
            data.depends.every((id) => p.tasks.some((t) => t.id === id)),
            '前置任务必须属于当前项目',
          )
          const t = fresh(data)
          if (b.planId) {
            const item = p.planItems.find((x) => x.id === b.planId)
            check(item && !item.taskId, '该计划已经派发或不存在')
            item.taskId = t.id
            item.assignee = t.assignee
            item.updatedAt = now
          }
          p.tasks.push(t)
          result = { id: t.id }
        } else if (b.op === 'claim') {
          const device = user.parse(b.device)
          p.nodes[device] = now
          const enabled = z.array(label).parse(b.agents)
          const running = p.tasks.some((t) => t.status === 'running' && t.device === device)
          const t =
            !running &&
            p.tasks.find(
              (t) =>
                t.status === 'queued' &&
                t.assignee === me &&
                ready(p, t) &&
                enabled.includes(t.agent) &&
                allowed(t.agent),
            )
          if (t) {
            const [skills] = await db.query<RowDataPacket[]>(
              'SELECT published_content AS content,published_version AS version FROM agent_skills WHERE workspace_id=? AND agent_id=? AND action=? AND published_version IS NOT NULL',
              [workspace, t.agent, t.skill],
            )
            check(t.skill === 'digest' || skills.length, '该技能已停用，请重新选择')
            t.status = 'running'
            t.device = device
            t.lease = randomUUID()
            t.until = now + 90000
            t.rev++
            t.events.push({
              at: now,
              actor: me,
              action: 'claim',
              text: '领取任务 · ' + t.skill + ' v' + (skills[0]?.version ?? '内置'),
            })
            result = {
              task: t,
              skill: skills[0],
              knowledge: p.knowledge,
              inputs: p.tasks.filter((d) => t.depends.includes(d.id)).map((d) => d.versions.at(-1)?.text),
            }
          }
        } else {
          const t = p.tasks.find((t) => t.id === b.id)
          check(t, '任务不存在')
          const worker = t.assignee === me
          const event = {
            at: now,
            actor: me,
            action: label.parse(b.op),
            text: b.text === undefined ? '' : note.parse(b.text),
          }
          if (
            ['renew', 'submit', 'fail', 'help'].includes(b.op) &&
            !(b.op === 'submit' && t.mode === 'manual')
          ) {
            check(
              worker && t.status === 'running' && t.lease && t.lease === b.lease && t.device === b.device,
              '租约失效',
            )
          } else check(t.rev === b.rev)
          switch (b.op) {
            case 'renew':
              t.until = now + 90000
              p.nodes[t.device!] = now
              break
            case 'message':
              check(event.text)
              break
            case 'pause':
              check((owner || worker) && ['running', 'queued'].includes(t.status))
              release(t, 'paused')
              break
            case 'start':
              check(
                (owner || worker) &&
                  t.mode !== 'manual' &&
                  ['pending', 'paused', 'help', 'failed'].includes(t.status),
              )
              release(t, 'queued')
              break
            case 'assign':
              check(owner && p.members.includes(b.member) && !['review', 'done'].includes(t.status))
              t.assignee = b.member
              release(t, t.mode === 'auto' ? 'queued' : 'pending')
              event.text = b.member
              break
            case 'help':
            case 'fail':
              check(event.text)
              release(t, b.op === 'fail' ? 'failed' : 'help')
              break
            case 'submit':
              if (t.mode === 'manual') check(worker && t.status === 'pending' && ready(p, t))
              check(event.text.length >= 10, '成果过短，请补充依据')
              t.versions.push(event)
              release(t, 'review')
              break
            case 'return':
              check(owner && t.status === 'review' && event.text)
              release(t, t.mode === 'auto' ? 'queued' : 'pending')
              break
            case 'accept':
              check(owner && t.status === 'review')
              release(t, 'done')
              if (t.repeatDays) {
                const next = task.parse(t)
                next.due = new Date(Date.parse(t.due) + 86400000 * t.repeatDays).toISOString()
                p.tasks.push(fresh(next))
              }
              break
            default:
              throw new Conflict('不支持此操作')
          }
          if (b.op !== 'renew') {
            t.rev++
            t.events.push(b.op === 'submit' ? { ...event, text: '提交 v' + t.versions.length } : event)
          }
        }
        p.updatedAt = now
        await db.query('UPDATE work_projects SET body=? WHERE workspace_id=? AND id=?', [
          JSON.stringify(p),
          workspace,
          p.id,
        ])
      }
      await db.commit()
      res.json(result)
    } catch (e) {
      await db.rollback()
      if (e instanceof z.ZodError)
        res.status(400).json({ error: '字段无效 · ' + e.issues.map((i) => i.path.join('.')).join(', ') })
      else if (e instanceof Conflict || e instanceof AssetError) res.status(409).json({ error: e.message })
      else res.status(500).json({ error: '任务保存失败，请刷新后重试' })
    } finally {
      db.release()
    }
  },
)
