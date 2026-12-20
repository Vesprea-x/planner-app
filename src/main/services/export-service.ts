import type Database from 'better-sqlite3'
import { writeFileSync } from 'node:fs'
import { formatYuan } from '../../shared/finance'

export const EXPORT_TABLES = [
  'habits',
  'habit_rewards',
  'habit_reward_links',
  'habit_logs',
  'habit_daily_meta',
  'habit_period_checks',
  'daily_plans',
  'plan_items',
  'diary_entries',
  'period_notes',
  'weekly_plan_items',
  'yearly_goals',
  'settings',
  'module_defs',
  'module_items',
  'finance',
  'wishes'
] as const

export interface JsonExportSnapshot {
  readonly exported_at: string
  readonly schema_version: number
  readonly [table: string]: unknown
}

export interface FinanceCsvRow {
  record_date: string
  type: string
  category: string
  amount: number
  place: string
  note: string
}

export function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`
  }
  return value
}

export class ExportService {
  constructor(
    private readonly db: Database.Database,
    private readonly now: () => Date = () => new Date()
  ) {}

  private readSchemaVersion(): number {
    const row = this.db
      .prepare('SELECT COALESCE(MAX(version), 0) AS version FROM schema_version')
      .get() as { version: number }
    return Number(row.version)
  }

  buildJsonSnapshot(): JsonExportSnapshot {
    const snapshot: Record<string, unknown> = {
      exported_at: this.now().toISOString(),
      schema_version: this.readSchemaVersion()
    }
    for (const table of EXPORT_TABLES) {
      snapshot[table] = this.db.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all()
    }
    return snapshot as JsonExportSnapshot
  }

  buildFinanceCsv(): string {
    const rows = this.db
      .prepare(
        `SELECT record_date, type, category, amount, place, note
         FROM finance
         ORDER BY record_date ASC, id ASC`
      )
      .all() as FinanceCsvRow[]
    const lines = ['日期,类型,分类,金额(元),地点,备注']
    for (const row of rows) {
      lines.push(
        [
          row.record_date,
          row.type,
          row.category,
          formatYuan(row.amount),
          row.place,
          row.note
        ]
          .map(csvEscape)
          .join(',')
      )
    }
    return `\uFEFF${lines.join('\r\n')}\r\n`
  }

  writeJson(targetPath: string): string {
    writeFileSync(targetPath, `${JSON.stringify(this.buildJsonSnapshot(), null, 2)}\n`, 'utf8')
    return targetPath
  }

  writeCsv(targetPath: string): string {
    writeFileSync(targetPath, this.buildFinanceCsv(), 'utf8')
    return targetPath
  }
}
