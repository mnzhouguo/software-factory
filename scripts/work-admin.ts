import { ensureTeamSchema, addAccount, bootstrapSystemAdmin } from '../domains/task/server/team.js'
import { getPool } from '../server/src/db/pool.js'

const space = Number(process.argv[2])
if (!Number.isSafeInteger(space) || space < 1 || !process.argv[3] || !process.env.WORK_ADMIN_PASSWORD)
  throw new Error('请设置 WORK_ADMIN_PASSWORD 并提供工作空间编号和账号名')
try {
  await ensureTeamSchema()
  await addAccount(space, { name: process.argv[3], password: process.env.WORK_ADMIN_PASSWORD }, true)
  await bootstrapSystemAdmin()
  console.log('管理员账号已创建')
} finally {
  await getPool().end()
}
