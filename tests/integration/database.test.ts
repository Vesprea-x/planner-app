import Database from 'better-sqlite3'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import {
  MIGRATIONS,
  configureConnection,
  runMigrations,
  type Migration
} from '../../src/main/db/migrations'
import { resolvePlannerPaths } from '../../src/main/db/paths'
import {
  DEFAULT_HABITS,
  PRESET_MODULE_DATE_FIELDS,
  type PlannerModuleKey
} from '../../src/shared/presets'
import { SETTING_KEYS } from '../../src/shared/settings'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

const EXPECTED_TABLES = [
  'daily_plans',
  'diary_entries',
  'finance',
  'habit_daily_meta',
  'habit_logs',
  'habit_period_checks',
  'habit_reward_links',
  'habit_rewards',
  'habits',
  'module_defs',
  'module_items',
  'period_notes',
  'plan_items',
  'schema_version',
  'settings',
  'weekly_plan_items',
  'wishes',
  'yearly_goals'
].sort()

interface IndexDetails {
  name: string
  unique: boolean
  columns: string[]
}

function tableNames(db: Database.Database): string[] {
  return (
    db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .all() as { name: string }[]
  ).map((row) => row.name)
}

function createHabit(db: Database.Database, name = '测试习惯'): number {
  const result = db
    .prepare(
      `INSERT INTO habits (
         name, scope, rest_allowance_daily, rest_allowance_weekly,
         rest_allowance_monthly, rest_allowance_yearly, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(name, JSON.stringify(['daily']), 0, 0, 0, 0, new Date().toISOString())

  return Number(result.lastInsertRowid)
}

function listIndexes(db: Database.Database, table: string): IndexDetails[] {
  const rows = db.prepare(`PRAGMA index_list('${table}')`).all() as {
    name: string
    unique: number
  }[]

  return rows.map((row) => {
    const columns = (db.prepare(`PRAGMA index_info('${row.name}')`).all() as {
      name: string
    }[]).map((column) => column.name)

    return { name: row.name, unique: row.unique === 1, columns }
  })
}

function countRows(db: Database.Database, table: string): number {
  return Number(
    (db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count
  )
}

describe('M0 SQLite baseline', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle | undefined

  beforeEach(() => {
    temp = createTempUserData()
  })

  afterEach(() => {
    handle?.close()
    handle = undefined
    temp.cleanup()
  })

  it('IT-STORE-01 stores planner.db under userData/planner-data and persists data across restart', () => {
    const paths = resolvePlannerPaths(temp.dir)
    handle = openPlannerDatabase(temp.dir)

    expect(existsSync(paths.plannerData)).toBe(true)
    expect(existsSync(paths.database)).toBe(true)
    expect(existsSync(paths.attachments)).toBe(true)
    expect(existsSync(paths.backups)).toBe(true)
    expect(existsSync(join(paths.userData, 'databases'))).toBe(false)

    const databaseList = handle.connection.pragma('database_list') as {
      seq: number
      name: string
      file: string
    }[]
    const main = databaseList.find((row) => row.name === 'main')
    expect(main?.file).toBeTruthy()
    expect(resolve(main?.file ?? '').toLowerCase()).toBe(resolve(paths.database).toLowerCase())
    expect(resolve(handle.getStatus().path).toLowerCase()).toBe(resolve(paths.database).toLowerCase())

    expect(handle.connection.pragma('foreign_keys', { simple: true })).toBe(1)
    expect(String(handle.connection.pragma('journal_mode', { simple: true })).toLowerCase()).toBe('wal')

    handle.connection
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
      .run('test.persisted', JSON.stringify({ ok: true }))

    handle.close()
    handle = openPlannerDatabase(temp.dir)

    const persisted = handle.connection
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get('test.persisted') as { value: string } | undefined

    expect(persisted).toBeDefined()
    expect(JSON.parse(persisted?.value ?? 'null')).toEqual({ ok: true })
    expect(handle.connection.pragma('foreign_keys', { simple: true })).toBe(1)
    expect(String(handle.connection.pragma('journal_mode', { simple: true })).toLowerCase()).toBe('wal')
    expect(handle.getSchemaVersion()).toBe(5)
  })

  it('IT-SCHEMA-01 creates the required tables, constraints, cascades, indexes and rollback-safe migrations', () => {
    handle = openPlannerDatabase(temp.dir)
    const db = handle.connection

    expect(tableNames(db)).toEqual(EXPECTED_TABLES)
    const versions = db
      .prepare('SELECT version, applied_at FROM schema_version ORDER BY version')
      .all() as { version: number; applied_at: string }[]
    expect(versions.map((item) => item.version)).toEqual([1, 2, 3, 4, 5])
    expect(versions.every((item) => typeof item.applied_at === 'string')).toBe(true)
    expect(db.pragma('foreign_key_check')).toEqual([])

    const habitId = createHabit(db)
    const insertLog = db.prepare(
      `INSERT INTO habit_logs (habit_id, date, completed, is_rest_day) VALUES (?, ?, ?, ?)`
    )

    expect(() => insertLog.run(habitId, '2026-12-19', 1, 1)).toThrow()
    insertLog.run(habitId, '2026-12-19', 1, 0)
    expect(() => insertLog.run(habitId, '2026-12-19', 0, 0)).toThrow()

    const now = new Date().toISOString()
    const rewardId = Number(
      db
        .prepare(
          `INSERT INTO habit_rewards (reward_text, period, require_all, created_at)
           VALUES (?, ?, ?, ?)`
        )
        .run('周奖励', 'weekly', 1, now).lastInsertRowid
    )
    const insertLink = db.prepare(
      'INSERT INTO habit_reward_links (reward_id, habit_id) VALUES (?, ?)'
    )

    expect(() => insertLink.run(rewardId, 999999)).toThrow()
    insertLink.run(rewardId, habitId)
    db.prepare(
      'INSERT INTO habit_daily_meta (habit_id, date, is_focus) VALUES (?, ?, ?)'
    ).run(habitId, '2026-12-19', 1)

    db.prepare('DELETE FROM habits WHERE id = ?').run(habitId)

    expect(countRows(db, 'habit_logs')).toBe(0)
    expect(countRows(db, 'habit_reward_links')).toBe(0)
    expect(countRows(db, 'habit_daily_meta')).toBe(0)
    expect(countRows(db, 'habit_rewards')).toBe(1)

    for (const required of [
      ['habit_logs', ['date']],
      ['habit_logs', ['habit_id']],
      ['finance', ['record_date']],
      ['module_items', ['module_id', 'record_date']],
      ['module_items', ['record_date']],
      ['wishes', ['achieved']]
    ] as const) {
      expect(
        listIndexes(db, required[0]).some(
          (index) => index.columns.join(',') === required[1].join(',')
        )
      ).toBe(true)
    }

    const composite = listIndexes(db, 'habit_logs').filter(
      (index) => index.columns.join(',') === 'habit_id,date'
    )
    expect(composite).toHaveLength(1)
    expect(composite[0]?.unique).toBe(true)

    const amountColumn = (db.pragma('table_info(finance)') as { name: string; type: string }[]).find(
      (column) => column.name === 'amount'
    )
    expect(amountColumn?.type).toBe('INTEGER')

    const forbiddenDerivedColumns = new Set([
      'total_days',
      'done_days',
      'completed_days',
      'completion_count',
      'record_count',
      'habit_count',
      'attendance_count',
      'flower_count'
    ])
    for (const table of tableNames(db)) {
      const columns = (db.pragma(`table_info(${table})`) as { name: string }[]).map(
        (column) => column.name
      )
      expect(columns.some((column) => forbiddenDerivedColumns.has(column))).toBe(false)
    }

    const financeId = Number(
      db
        .prepare(
          `INSERT INTO finance (type, category, amount, record_date, created_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run('支出', '其他', 500000, '2026-12-19', now).lastInsertRowid
    )
    const finance = db
      .prepare('SELECT amount, note, photo_paths FROM finance WHERE id = ?')
      .get(financeId) as { amount: number; note: string; photo_paths: string }
    expect(finance.amount).toBe(500000)
    expect(finance.note).toBe('')
    expect(finance.photo_paths).toBe('[]')
  })

  it('IT-SCHEMA-02 rolls back a failed migration and keeps the last successful version', () => {
    const rollbackPath = join(temp.dir, 'rollback.db')
    const raw = new Database(rollbackPath)
    try {
      configureConnection(raw)
      const migrations: Migration[] = [
        {
          version: 1,
          name: 'rollback_base',
          up: (rollbackDb) => {
            rollbackDb.exec('CREATE TABLE rollback_a (id INTEGER PRIMARY KEY)')
          }
        },
        {
          version: 2,
          name: 'rollback_broken',
          up: (rollbackDb) => {
            rollbackDb.exec('CREATE TABLE rollback_b (id INTEGER PRIMARY KEY)')
            throw new Error('migration failed')
          }
        }
      ]

      expect(() => runMigrations(raw, migrations)).toThrow('migration failed')
      const rollbackTables = raw
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'rollback_%' ORDER BY name"
        )
        .all() as { name: string }[]
      expect(rollbackTables.map((row) => row.name)).toEqual(['rollback_a'])

      const rollbackVersions = raw
        .prepare('SELECT version FROM schema_version ORDER BY version')
        .all() as { version: number }[]
      expect(rollbackVersions.map((row) => row.version)).toEqual([1])
    } finally {
      raw.close()
    }
  })

  it('IT-MIGRATE-05 removes only the seeded water habit', () => {
    const raw = new Database(join(temp.dir, 'water-migration.db'))
    try {
      configureConnection(raw)
      runMigrations(raw, MIGRATIONS.slice(0, 4))
      const insert = raw.prepare(
        `INSERT INTO habits (
           name, scope, rest_allowance_daily, rest_allowance_weekly,
           rest_allowance_monthly, rest_allowance_yearly, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      const seededAt = '2026-12-20T04:22:06.580Z'
      insert.run('读书', JSON.stringify(['daily']), 1, 1, 1, 1, seededAt)
      insert.run('运动', JSON.stringify(['daily']), 1, 1, 1, 1, seededAt)
      insert.run('喝水', JSON.stringify(['daily']), 1, 1, 1, 1, seededAt)
      insert.run('喝水', JSON.stringify(['daily']), 1, 1, 1, 1, '2026-12-21T00:00:00.000Z')

      runMigrations(raw, MIGRATIONS)

      const habits = raw
        .prepare('SELECT name, created_at FROM habits ORDER BY id')
        .all() as { name: string; created_at: string }[]
      expect(habits).toEqual([
        { name: '读书', created_at: seededAt },
        { name: '运动', created_at: seededAt },
        { name: '喝水', created_at: '2026-12-21T00:00:00.000Z' }
      ])
    } finally {
      raw.close()
    }
  })

  it('IT-SEED-01 seeds defaults exactly once and does not restore deleted habits', () => {
    handle = openPlannerDatabase(temp.dir)
    let db = handle.connection

    const moduleRows = db
      .prepare('SELECT module_key, name, kind, fields_json FROM module_defs ORDER BY module_key')
      .all() as {
      module_key: string
      name: string
      kind: string
      fields_json: string
    }[]
    expect(moduleRows.map((row) => row.module_key)).toEqual([
      'books',
      'food',
      'movies',
      'sports',
      'study',
      'travel'
    ])
    expect(Object.fromEntries(moduleRows.map((row) => [row.module_key, row.name]))).toEqual({
      books: '阅读',
      movies: '观影',
      sports: '运动',
      food: '美食',
      study: '学习',
      travel: '旅行'
    })
    expect(moduleRows.every((row) => row.kind === 'preset')).toBe(true)

    for (const row of moduleRows) {
      const key = row.module_key as PlannerModuleKey
      const fieldKeys = (JSON.parse(row.fields_json) as { key: string }[]).map((field) => field.key)
      const dateField = PRESET_MODULE_DATE_FIELDS[key]
      if (dateField === 'record_date') {
        expect(fieldKeys).toContain('study_content')
      } else {
        expect(fieldKeys).toContain(dateField)
      }
    }

    const habitRows = db
      .prepare(
        `SELECT name, scope, rest_allowance_daily, rest_allowance_weekly,
                rest_allowance_monthly, rest_allowance_yearly
         FROM habits ORDER BY id`
      )
      .all() as {
      name: string
      scope: string
      rest_allowance_daily: number
      rest_allowance_weekly: number
      rest_allowance_monthly: number
      rest_allowance_yearly: number
    }[]
    expect(habitRows.map((row) => row.name)).toEqual(DEFAULT_HABITS.map((habit) => habit.name))
    for (const row of habitRows) {
      expect(JSON.parse(row.scope)).toEqual(['daily'])
      expect(row.rest_allowance_daily).toBe(1)
      expect(row.rest_allowance_weekly).toBe(1)
      expect(row.rest_allowance_monthly).toBe(1)
      expect(row.rest_allowance_yearly).toBe(1)
    }

    const settings = db.prepare('SELECT key, value FROM settings').all() as {
      key: string
      value: string
    }[]
    const settingMap = Object.fromEntries(settings.map((row) => [row.key, row.value]))
    expect(Object.keys(settingMap).sort()).toEqual(
      [
        SETTING_KEYS.themeBase,
        SETTING_KEYS.themeScheme,
        SETTING_KEYS.backupDirectory,
        SETTING_KEYS.seedDefaultsApplied
      ].sort()
    )
    expect(settingMap[SETTING_KEYS.seedDefaultsApplied]).toBe('true')
    expect(settingMap[SETTING_KEYS.themeBase]).toBe('light')

    const habitCountAfterSeed = countRows(db, 'habits')
    const moduleCountAfterSeed = countRows(db, 'module_defs')
    const settingCountAfterSeed = countRows(db, 'settings')

    handle.close()
    handle = openPlannerDatabase(temp.dir)
    db = handle.connection
    expect(countRows(db, 'habits')).toBe(habitCountAfterSeed)
    expect(countRows(db, 'module_defs')).toBe(moduleCountAfterSeed)
    expect(countRows(db, 'settings')).toBe(settingCountAfterSeed)

    db.prepare('DELETE FROM habits').run()
    handle.close()
    handle = openPlannerDatabase(temp.dir)
    db = handle.connection

    expect(countRows(db, 'habits')).toBe(0)
    expect(countRows(db, 'module_defs')).toBe(moduleCountAfterSeed)
    expect(countRows(db, 'settings')).toBe(settingCountAfterSeed)
  })
})
