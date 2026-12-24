import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import { z } from 'zod'
import { listEmployees } from '../../agent/server/employees.js'
import { hydrateEvent, readJson } from './json-fields.js'

export async function projectCatalog(db: PoolConnection, workspace: number) {
  const [connectorRows] = await db.query<RowDataPacket[]>(
    "SELECT id,name,description,kind FROM collab_connectors WHERE workspace_id=? AND enabled=1 AND endpoint<>''",
    [workspace],
  )
  const [skillRows] = await db.query<RowDataPacket[]>(
    'SELECT id,name,description,category FROM collab_skills WHERE workspace_id=? AND enabled=1',
    [workspace],
  )
  const connectorsById = Object.fromEntries(
    connectorRows.map((r) => [
      r.id,
      { id: r.id, name: r.name, description: r.description, kind: r.kind },
    ]),
  )
  const skillsById = Object.fromEntries(
    skillRows.map((r) => [
      r.id,
      { id: r.id, name: r.name, description: r.description, category: r.category },
    ]),
  )
  return { connectors: connectorsById, skills: skillsById }
}

export function projectExperts(space: number) {
  return listEmployees(space).map(({ id, role, skills, responsibility }) => ({ id, role, skills, responsibility }))
}

const ids = z.array(z.string().uuid()).max(100).transform(values => [...new Set(values)])
export const bindingSchema = z.object({
  experts: ids,
  skills: ids,
  connectors: ids,
  members: z.array(z.string().uuid()).transform(values => [...new Set(values)]),
})
export type Binding = z.infer<typeof bindingSchema>

export function availableBinding(binding: Binding, agents: ReturnType<typeof projectExperts>, catalog: Awaited<ReturnType<typeof projectCatalog>>) {
  return {
    experts: binding.experts.filter(id => agents.some(a => a.id === id)),
    skills: binding.skills.filter(id => Object.hasOwn(catalog.skills, id)),
    connectors: binding.connectors.filter(id => Object.hasOwn(catalog.connectors, id)),
    members: binding.members,
  }
}

// 旧项目只保留已分配的专家，不从岗位推断技能或连接器。
export function lastBinding(p: RowDataPacket, events: RowDataPacket[]) {
  events.forEach(hydrateEvent)
  const event = events.find(e => e.op === 'capabilities')
  const stored = event?.detail.binding
  const binding: Binding = stored
    ? {
        experts: readJson(stored.experts, []),
        skills: readJson(stored.skills, []),
        connectors: readJson(stored.connectors, []),
        members: readJson(stored.members, []),
      }
    : {
        experts: p.agent ? [p.agent] : [], skills: [], connectors: [], members: p.developer ? [p.developer] : [],
      }
  const removed = new Set<string>()
  for (const e of events) {
    if (e.rev <= (event?.rev ?? -1)) break
    if (e.op === 'member_remove') removed.add(e.detail.member)
    if (e.op === 'configure') for (const id of e.detail.removed ?? []) removed.add(id)
  }
  return {
    ...binding,
    members: binding.members.filter(id => !removed.has(id)),
    enabled: event?.detail.enabled !== false,
    version: event?.rev ?? 1,
  }
}
