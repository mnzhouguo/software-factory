import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise'
import { getPool } from '../../../server/src/db/pool.js'

type Queryable = Pick<Pool, 'query'> | Pick<PoolConnection, 'query'>

const jsonColumns = [
  ['team_projects', 'criteria'],
  ['team_projects', 'plan'],
  ['team_plans', 'body'],
  ['team_events', 'detail'],
  ['requirement_sources', 'meta_json'],
  ['requirements', 'clarification_json'],
] as const

export function readJson<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T
    } catch {
      return fallback
    }
  }
  return value as T
}

export function hydrateProject<T extends RowDataPacket>(row: T): T {
  row.criteria = readJson(row.criteria, [])
  row.plan = readJson(row.plan, [])
  return row
}

export function hydratePlan<T extends RowDataPacket>(row: T): T {
  row.body = readJson(row.body, {})
  return row
}

export function hydrateEvent<T extends RowDataPacket>(row: T): T {
  if ('detail' in row) row.detail = readJson(row.detail, {})
  return row
}

async function tableExists(db: Queryable, table: string) {
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? LIMIT 1',
    [table],
  )
  return rows.length > 0
}

async function columnType(db: Queryable, table: string, column: string) {
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT DATA_TYPE, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?',
    [table, column],
  )
  return rows[0]
}

async function dropChecksForColumn(db: Queryable, table: string, column: string) {
  const [checks] = await db.query<RowDataPacket[]>(
    `SELECT cc.CONSTRAINT_NAME AS name, cc.CHECK_CLAUSE AS clause
       FROM information_schema.CHECK_CONSTRAINTS cc
       JOIN information_schema.TABLE_CONSTRAINTS tc
         ON tc.CONSTRAINT_SCHEMA=cc.CONSTRAINT_SCHEMA
        AND tc.CONSTRAINT_NAME=cc.CONSTRAINT_NAME
      WHERE tc.TABLE_SCHEMA=DATABASE() AND tc.TABLE_NAME=? AND tc.CONSTRAINT_TYPE='CHECK'`,
    [table],
  )
  for (const check of checks) {
    const clause = String(check.clause || '')
    if (clause.includes('`' + column + '`') || clause.includes(column))
      await db.query('ALTER TABLE `' + table + '` DROP CHECK `' + check.name + '`')
  }
}

/** MariaDB dumps store JSON aliases as LONGTEXT. MySQL 8 keeps them as text unless upgraded. */
export async function upgradeMysqlJsonColumns(db: Queryable = getPool()) {
  const [versions] = await db.query<RowDataPacket[]>('SELECT VERSION() AS version')
  if (String(versions[0]?.version || '').includes('MariaDB')) return

  for (const [table, column] of jsonColumns) {
    if (!(await tableExists(db, table))) continue
    const col = await columnType(db, table, column)
    if (!col || String(col.DATA_TYPE).toLowerCase() === 'json') continue
    await dropChecksForColumn(db, table, column)
    const nullable = col.IS_NULLABLE === 'YES' ? 'NULL' : 'NOT NULL'
    await db.query('ALTER TABLE `' + table + '` MODIFY COLUMN `' + column + '` JSON ' + nullable)
  }
}
