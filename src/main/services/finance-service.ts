import type Database from 'better-sqlite3'
import {
  isValidAttachmentRelativePath,
  MAX_ATTACHMENTS_PER_RECORD
} from '../../shared/attachments'
import {
  currentMonthKey,
  isValidDateKey,
  parseMonthKey,
  shiftMonth,
  toMonthKey
} from '../../shared/date'
import {
  getFinanceCategories,
  isFinanceCategory,
  isFinanceType,
  isValidCents,
  type CreateFinanceInput,
  type DeleteFinanceInput,
  type FinancePageData,
  type FinanceRecord,
  type FinanceType,
  type UpdateFinanceInput
} from '../../shared/finance'
import type { AttachmentService } from './attachment-service'

interface FinanceRow {
  id: number
  type: FinanceType
  category: string
  amount: number
  place: string
  record_date: string
  note: string
  photo_paths: string
  created_at: string
}

interface SummaryRow {
  type: string
  total: number
}

interface NormalizedFinanceRecord {
  type: FinanceType
  category: string
  amount: number
  place: string
  recordDate: string
  note: string
  photoPaths: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parsePhotoPaths(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed.filter(
      (path): path is string =>
        typeof path === 'string' && isValidAttachmentRelativePath(path)
    )
  } catch {
    return []
  }
}

function normalizePhotoPaths(raw: unknown): string[] {
  if (raw === undefined) {
    return []
  }
  if (!Array.isArray(raw)) {
    throw new Error('附件路径数据无效')
  }

  const paths: string[] = []
  for (const value of raw) {
    if (typeof value !== 'string' || !isValidAttachmentRelativePath(value)) {
      throw new Error('附件路径无效')
    }
    if (!paths.includes(value)) {
      paths.push(value)
    }
  }
  if (paths.length > MAX_ATTACHMENTS_PER_RECORD) {
    throw new Error(`每条记录最多保存 ${MAX_ATTACHMENTS_PER_RECORD} 个附件`)
  }
  return paths
}

function requireRecordId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error('记录编号无效')
  }
  return value
}

export class FinanceService {
  constructor(
    private readonly db: Database.Database,
    private readonly attachments: AttachmentService
  ) {}

  getPage(month: string = currentMonthKey()): FinancePageData {
    const range = this.getMonthRange(month)
    const rows = this.db
      .prepare(
        `SELECT id, type, category, amount, place, record_date, note, photo_paths, created_at
           FROM finance
          WHERE record_date >= ? AND record_date < ?
          ORDER BY record_date DESC, id DESC`
      )
      .all(range.startDate, range.endExclusive) as FinanceRow[]

    const summaryRows = this.db
      .prepare(
        `SELECT type, COALESCE(SUM(amount), 0) AS total
           FROM finance
          WHERE record_date >= ? AND record_date < ?
          GROUP BY type`
      )
      .all(range.startDate, range.endExclusive) as SummaryRow[]

    let income = 0
    let expense = 0
    for (const row of summaryRows) {
      if (row.type === '收入') {
        income = row.total
      } else if (row.type === '支出') {
        expense = row.total
      }
    }
    if (!isValidCents(income) || !isValidCents(expense)) {
      throw new Error('金额汇总超出安全范围')
    }

    return {
      month: range.month,
      records: rows.map((row) => this.readRecord(row)),
      summary: { income, expense }
    }
  }

  createRecord(input: CreateFinanceInput): FinancePageData {
    const normalized = this.normalizeRecord(input)

    this.db
      .prepare(
        `INSERT INTO finance
           (type, category, amount, place, record_date, note, photo_paths, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        normalized.type,
        normalized.category,
        normalized.amount,
        normalized.place,
        normalized.recordDate,
        normalized.note,
        JSON.stringify(normalized.photoPaths),
        new Date().toISOString()
      )

    return this.getPage(normalized.recordDate.slice(0, 7))
  }

  updateRecord(input: UpdateFinanceInput): FinancePageData {
    if (!input || !isRecord(input)) {
      throw new Error('记录数据无效')
    }
    const id = requireRecordId(input.id)
    const existing = this.loadRecord(id)
    const previousPhotoPaths = parsePhotoPaths(existing.photo_paths)
    const normalized = this.normalizeRecord(input)

    this.db
      .prepare(
        `UPDATE finance
            SET type = ?, category = ?, amount = ?, place = ?, record_date = ?, note = ?, photo_paths = ?
          WHERE id = ?`
      )
      .run(
        normalized.type,
        normalized.category,
        normalized.amount,
        normalized.place,
        normalized.recordDate,
        normalized.note,
        JSON.stringify(normalized.photoPaths),
        id
      )

    const removedPaths = previousPhotoPaths.filter(
      (path) => !normalized.photoPaths.includes(path)
    )
    if (removedPaths.length > 0) {
      this.attachments.cleanup({ paths: removedPaths })
    }

    return this.getPage(normalized.recordDate.slice(0, 7))
  }

  deleteRecord(input: DeleteFinanceInput): FinancePageData {
    if (!input || !isRecord(input)) {
      throw new Error('记录数据无效')
    }
    const id = requireRecordId(input.id)
    if (typeof input.deleteFiles !== 'boolean') {
      throw new Error('删除附件选项无效')
    }

    const existing = this.loadRecord(id)
    const previousPhotoPaths = parsePhotoPaths(existing.photo_paths)
    const month = existing.record_date.slice(0, 7)

    this.db.prepare('DELETE FROM finance WHERE id = ?').run(id)

    if (input.deleteFiles) {
      this.attachments.cleanup({ paths: previousPhotoPaths })
    }

    return this.getPage(month)
  }

  private getMonthRange(rawMonth: string): {
    month: string
    startDate: string
    endExclusive: string
  } {
    if (typeof rawMonth !== 'string') {
      throw new Error('月份无效')
    }
    const parts = parseMonthKey(rawMonth)
    if (!parts) {
      throw new Error('月份无效')
    }
    const next = shiftMonth(parts.year, parts.month, 1)
    return {
      month: rawMonth,
      startDate: `${rawMonth}-01`,
      endExclusive: `${toMonthKey(next.year, next.month)}-01`
    }
  }

  private loadRecord(id: number): FinanceRow {
    const row = this.db
      .prepare(
        `SELECT id, type, category, amount, place, record_date, note, photo_paths, created_at
           FROM finance
          WHERE id = ?`
      )
      .get(id) as FinanceRow | undefined

    if (!row) {
      throw new Error('记录不存在')
    }
    return row
  }

  private readRecord(row: FinanceRow): FinanceRecord {
    return {
      id: row.id,
      type: row.type,
      category: row.category,
      amount: row.amount,
      place: row.place,
      recordDate: row.record_date,
      note: row.note,
      photoPaths: parsePhotoPaths(row.photo_paths),
      createdAt: row.created_at
    }
  }

  private normalizeRecord(input: CreateFinanceInput): NormalizedFinanceRecord {
    if (!input || !isRecord(input)) {
      throw new Error('记录数据无效')
    }
    if (!isFinanceType(input.type)) {
      throw new Error('收支类型无效')
    }
    const type = input.type

    if (!isFinanceCategory(type, input.category)) {
      throw new Error('分类无效')
    }
    const category = input.category

    if (!isValidCents(input.amount)) {
      throw new Error('金额必须是大于等于 0 的整数分')
    }
    const amount = input.amount

    if (typeof input.recordDate !== 'string' || !isValidDateKey(input.recordDate)) {
      throw new Error('记录日期无效')
    }
    const recordDate = input.recordDate

    const place = input.place === undefined ? '' : input.place
    if (typeof place !== 'string') {
      throw new Error('地点必须是文本')
    }
    const note = input.note === undefined ? '' : input.note
    if (typeof note !== 'string') {
      throw new Error('备注必须是文本')
    }

    return {
      type,
      category,
      amount,
      place: place.trim(),
      recordDate,
      note: note.trim(),
      photoPaths: normalizePhotoPaths(input.photoPaths)
    }
  }
}

export { getFinanceCategories }
