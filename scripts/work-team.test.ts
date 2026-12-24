import { randomUUID, createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { join } from 'node:path'
import { unlink } from 'node:fs/promises'
import { getPool } from '../server/src/db/pool.js'
import { ROOT } from '../server/src/config.js'
import express from 'express'
import { once } from 'node:events'
import { addAccount, team } from '../domains/task/server/team.js'
import type { RowDataPacket } from 'mysql2/promise'

let url = 'http://127.0.0.1:3780/api/work/team'
const contract = process.argv.includes('--model-contract')
const app = express()
app.use(express.json())
app.use(
  '/api/work/team',
  (req, _res, next) => {
    req.workspaceId = 1
    next()
  },
  team,
)
app.post('/model', (req, res) => {
  const data = JSON.parse(req.body.messages[1].content)
  const answer = data.agents
    ? {
        agent: data.goal === 'out-of-scope' ? 'unknown' : data.agents[0].id,
        reason: 'ArkUI',
        tasks: ['布局修复', '设备验证', '提交验收'],
      }
    : data.criteria.map(() => ({
        result: data.report === 'insufficient' ? 'missing' : 'pass',
        reason: '对照测试报告',
      }))
  res.json({ choices: [{ message: { content: JSON.stringify(answer) } }] })
})
const fixture = contract ? app.listen(0, '127.0.0.1') : undefined
if (fixture) {
  await once(fixture, 'listening')
  const addr = fixture.address()
  assert(addr && typeof addr !== 'string')
  const host = 'http://127.0.0.1:' + addr.port
  url = host + '/api/work/team'
  process.env.WORK_MODEL_URL = host + '/model'
  process.env.WORK_MODEL_NAME = 'fixture'
  delete process.env.WORK_MODEL_KEY
}
const pool = getPool()
const people: string[] = []
async function create(canCreate = false) {
  const username = '试点' + randomUUID().slice(0, 6)
  const password = randomUUID()
  const id = await addAccount(1, { name: username, password }, false, canCreate)
  people.push(id)
  let token = ''
  const request = async (op: string, data: Record<string, unknown> = {}, binary?: Buffer) => {
    const query = binary ? '?' + new URLSearchParams({ op, ...(data as Record<string, string>) }) : ''
    const res = await fetch(url + query, {
      method: 'POST',
      headers: {
        'x-workspace-id': '1',
        authorization: 'Bearer ' + token,
        'content-type': binary ? 'application/octet-stream' : 'application/json',
      },
      body: binary ? new Uint8Array(binary) : JSON.stringify({ op, ...data }),
    })
    const value = await res.json()
    if (!res.ok) throw Error(value.error)
    return value
  }
  token = (await request('login', { name: username, password })).token
  return { request, token, id, username, password }
}
try {
  const user = await create(true),
    tester = await create(),
    stranger = await create()
  const initial = await user.request('list')
  const agent = initial.agents.find((a: { role: string }) => a.role === '应用开发') ?? initial.agents[0]
  const input = {
    title: '平板横竖屏适配',
    goal: '修复横屏按钮遮挡',
    criteria: ['横屏可提交', '竖屏仍正常'],
    agent: agent.id,
    developer: user.id,
    tester: tester.id,
    approved: true,
  }
  await assert.rejects(stranger.request('create', input))
  await assert.rejects(user.request('create', { ...input, agent: 'unknown' }))
  if (contract)
    await assert.rejects(user.request('create', { ...input, goal: 'out-of-scope' }), /授权候选范围/)
  const { id } = await user.request('create', { ...input, agent: 'auto' })
  await user.request('save_plan', { project: id, title: '验证横屏', stage: 'todo', assignee: tester.id })
  const member = await tester.request('list', { scope: 'member' })
  assert.equal(member.projects.length, 1)
  assert.equal(member.projects[0].id, id)
  assert.equal(member.projects[0].plans[0].title, '验证横屏')
  assert.deepEqual((await stranger.request('list', { scope: 'member' })).projects, [])
  const device = randomUUID()
  const local = randomUUID()
  const sync = {
    project: id,
    device,
    seq: 1,
    mutation: randomUUID(),
    change: { op: 'asset_create', parent: '', kind: 'file', id: local, name: '离线.md' },
  }
  await assert.rejects(tester.request('asset_sync', sync))
  await assert.rejects(user.request('asset_sync', { ...sync, seq: 2 }))
  await user.request('asset_sync', sync)
  await user.request('asset_sync', sync)
  await assert.rejects(user.request('asset_sync', { ...sync, mutation: randomUUID() }))
  const save = {
    ...sync,
    seq: 2,
    mutation: randomUUID(),
    change: { op: 'asset_save', id: local, version: 1, text: '离线编辑' },
  }
  await user.request('asset_sync', save)
  await user.request('asset_sync', save)
  const conflict = await user.request('asset_sync', { ...save, seq: 3, mutation: randomUUID() })
  assert.match(conflict.conflict, /已更新/)
  assert.equal(conflict.assets[0].version, 2)
  const synced = await tester.request('asset_read', { project: id, id: local })
  assert.equal(synced.version, 2)
  assert.equal(Buffer.from(synced.data, 'base64').toString(), '离线编辑')
  await user.request('asset_sync', {
    ...sync,
    seq: 3,
    mutation: randomUUID(),
    change: { op: 'asset_delete', id: local, versions: { [local]: 2 }, confirm: true },
  })
  const folder = { project: id, parent: '', kind: 'folder', name: '资料' }
  await assert.rejects(tester.request('asset_create', folder), /负责人/)
  const { id: parent } = await user.request('asset_create', folder)
  const doc = { project: id, parent, kind: 'file', name: '测试.md' }
  const file = await user.request('asset_create', doc)
  await assert.rejects(user.request('asset_create', doc), /同名/)
  const read = { project: id, id: file.id }
  const edit = { ...read, text: '## 记录', version: file.version }
  await user.request('asset_save', edit)
  await assert.rejects(user.request('asset_save', edit), /已更新/)
  await assert.rejects(tester.request('asset_save', { ...edit, version: 2 }), /负责人/)
  await assert.rejects(stranger.request('asset_read', read), /无权/)
  const saved = await tester.request('asset_read', read)
  assert.equal(Buffer.from(saved.data, 'base64').toString(), edit.text)
  const pdf = { ...doc, name: '报告.pdf', data: Buffer.from('%PDF-1.7').toString('base64') }
  await assert.rejects(user.request('asset_create', pdf), /确认/)
  const binary = await user.request('asset_create', { ...pdf, confirm: true })
  await assert.rejects(user.request('asset_save', { ...edit, id: binary.id }), /Markdown/)
  const order = { project: id, parent, ids: [binary.id, file.id] }
  await assert.rejects(tester.request('asset_reorder', order), /负责人/)
  await assert.rejects(user.request('asset_reorder', { ...order, ids: [parent, file.id] }), /目录/)
  await assert.rejects(user.request('asset_reorder', { ...order, ids: [file.id, file.id] }), /目录/)
  await user.request('asset_reorder', order)
  const assets = async () => (await tester.request('list', { scope: 'member' })).projects[0].assets
  const reordered = await assets()
  assert.equal(reordered.find((a: { id: string }) => a.id === binary.id).sortIndex, 1)
  assert.equal(reordered.find((a: { id: string }) => a.id === file.id).sortIndex, 2)
  assert.equal((await tester.request('asset_read', read)).version, 2)
  const dest = (await user.request('asset_create', {...folder, name:'归档'})).id
  const move = {op:'asset_move',id:parent,from:'',parent:dest,ids:[parent]}
  await assert.rejects(tester.request('asset_move',{...move,project:id}),/负责人/)
  const sendMove={...sync,seq:4,mutation:randomUUID(),change:move}
  await user.request('asset_sync',sendMove)
  await user.request('asset_sync',sendMove)
  const moved = await assets()
  assert.equal(moved.find((a:{id:string})=>a.id===parent).parent,dest)
  assert.equal(moved.find((a:{id:string})=>a.id===file.id).parent,parent)
  await assert.rejects(user.request('asset_move',{...move,project:id,id:dest,parent,ids:[dest,file.id,binary.id]}),/下级/)
  await assert.rejects(user.request('asset_move',{...move,project:id}),/位置/)
  await assert.rejects(user.request('asset_move',{...move,project:id,id:file.id,from:parent,ids:[file.id]}),/目录/)
  await user.request('asset_move',{project:id,id:file.id,from:parent,parent:'',ids:[file.id,dest]})
  assert.equal((await tester.request('asset_read',read)).version,2)
  await user.request('asset_move',{project:id,id:file.id,from:'',parent,ids:[binary.id,file.id]})
  await user.request('asset_move',{project:id,id:parent,from:dest,parent:'',ids:[dest,parent]})
  await user.request('asset_delete',{project:id,id:dest,versions:{[dest]:1},confirm:true})
  const remove = { ...read, versions: { [file.id]: 2 }, confirm: true }
  await assert.rejects(tester.request('asset_delete', remove), /负责人/)
  await assert.rejects(user.request('asset_delete', { ...remove, confirm: false }))
  await assert.rejects(user.request('asset_delete', { ...remove, versions: { [file.id]: 1 } }), /已变化/)
  await user.request('asset_delete', remove)
  await assert.rejects(tester.request('asset_read', read), /不存在/)
  const versions = { [parent]: 1, [binary.id]: 1 }
  const subtree = { project: id, id: parent, versions, confirm: true }
  const nested = await user.request('asset_create', { ...folder, parent })
  const leaf = await user.request('asset_create', { ...doc, parent: nested.id })
  await assert.rejects(user.request('asset_delete', subtree), /已变化/)
  assert.equal((await assets()).length, 4)
  await user.request('asset_delete', { ...subtree, versions: { ...versions, [nested.id]: 1, [leaf.id]: 1 } })
  assert.deepEqual(await assets(), [])
  console.log(
    'PASS project asset membership, consent, hierarchy, Markdown, cross-folder moves, sort order, stale deletes and subtree removal',
  )
  const current = async () => (await user.request('list')).projects.find((p: { id: string }) => p.id === id)
  const snapshot = await current()
  assert.equal(snapshot.tasks.length, 3)
  if (contract) assert.equal(snapshot.tasks[0].title, '布局修复')
  assert.deepEqual(snapshot.tasks[0].skills, ['arkui-adapt'])
  assert.deepEqual(snapshot.tasks[1].skills, ['device-review'])
  assert.deepEqual(snapshot.tasks[1].connectors, [])
  assert.equal((await stranger.request('list')).projects.length, 0)
  let rev = 0
  const step = async (actor: typeof user, op: string, data: Record<string, unknown> = {}, bytes?: Buffer) => {
    const result = await actor.request(op, { project: id, rev, ...data }, bytes)
    rev = result.rev
    return result
  }
  await assert.rejects(step(stranger, 'claim'))
  await assert.rejects(step(tester, 'capabilities', { enabled: false }))
  const firstClaim = await step(user, 'claim')
  assert.equal((await step(user, 'capabilities', { enabled: false })).phase, 'paused')
  assert.equal((await current()).capabilityVersion, null)
  await assert.rejects(user.request('renew', { project: id, run: firstClaim.run, rev }))
  await assert.rejects(step(user, 'claim'))
  await step(user, 'capabilities', { enabled: true })
  await step(user, 'authorize')
  const { run } = await step(user, 'claim')
  await assert.rejects(user.request('claim', { project: id, rev: 0 }))
  await user.request('renew', { project: id, run, rev })
  await assert.rejects(step(user, 'finish', { run, success: true }))
  const bytes = Buffer.from('transfer test fixture only')
  const digest = createHash('sha256').update(bytes).digest('hex')
  await step(user, 'finish', { run, success: true, digest })
  const upload = { kind: 'build', confirm: 'yes', filename: 'fixture.hap', digest }
  await assert.rejects(step(user, 'upload', { ...upload, confirm: 'no' }, bytes))
  await assert.rejects(step(user, 'upload', { ...upload, digest: 'wrong' }, bytes))
  const replacement = Buffer.from('another build')
  await assert.rejects(
    step(
      user,
      'upload',
      { ...upload, digest: createHash('sha256').update(replacement).digest('hex') },
      replacement,
    ),
  )
  const first = await step(user, 'upload', upload, bytes)
  for (const actor of [stranger, tester]) {
    const res = await fetch(url + '?op=download&id=' + first.id, {
      headers: { authorization: 'Bearer ' + actor.token, 'x-workspace-id': '1' },
    })
    assert.equal(res.ok, actor === tester)
    if (res.ok) assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes)
  }
  const evidence = Buffer.from('test evidence')
  const metadata = {
    kind: 'evidence',
    confirm: 'yes',
    digest: createHash('sha256').update(evidence).digest('hex'),
  }
  await assert.rejects(step(tester, 'upload', { ...metadata, filename: 'signing.p12' }, evidence))
  const proof = await step(tester, 'upload', { ...metadata, filename: 'check.txt' }, evidence)
  assert.equal(proof.run, run)
  assert.equal(proof.buildDigest, digest)
  const result = { build: first.id, device: 'fixture', system: 'test', report: 'API validation only' }
  assert.equal((await step(tester, 'verify', { ...result, results: ['pass', 'missing'] })).phase, 'test')
  if (contract)
    assert.equal(
      (await step(tester, 'verify', { ...result, report: 'insufficient', results: ['pass', 'pass'] })).phase,
      'test',
    )
  await assert.rejects(step(user, 'accept'))
  assert.equal((await step(tester, 'verify', { ...result, results: ['pass', 'fail'] })).phase, 'ready')
  const next = await step(user, 'claim')
  await step(user, 'finish', { run: next.run, success: true, digest })
  const second = await step(user, 'upload', upload, bytes)
  await assert.rejects(step(tester, 'verify', { ...result, results: ['pass', 'pass'] }))
  assert.equal(
    (await step(tester, 'verify', { ...result, build: second.id, results: ['pass', 'pass'] })).phase,
    'review',
  )
  await assert.rejects(step(tester, 'accept'))
  assert.equal((await step(user, 'accept')).phase, 'done')
  assert.equal((await current()).phase, 'done')
  console.log(
    'PASS account boundaries, claim lease, sharing consent, checksum, ACL, rework, stale package, missing evidence and acceptance',
  )
} finally {
  if (people.length) {
    const [projects] = await pool.query<RowDataPacket[]>('SELECT id FROM team_projects WHERE owner IN (?)', [
      people,
    ])
    for (const { id } of projects) {
      const [files] = await pool.query<RowDataPacket[]>('SELECT id FROM team_files WHERE project=?', [id])
      for (const file of files)
        if (/^[a-f0-9-]{36}$/.test(file.id)) await unlink(join(ROOT, '.data', 'work-files', file.id))
      for (const table of ['team_events', 'team_members', 'team_runs', 'team_files', 'team_plans', 'team_asset_sync'])
        await pool.query('DELETE FROM ' + table + ' WHERE project=?', [id])
      await pool.query('DELETE FROM project_assets WHERE space=1 AND project=?', ['t:' + id])
      await pool.query('DELETE FROM team_projects WHERE id=?', [id])
    }
    await pool.query('DELETE FROM team_sessions WHERE member IN (?)', [people])
    await pool.query('DELETE FROM team_accounts WHERE id IN (?)', [people])
  }
  fixture?.close()
  await pool.end()
}
