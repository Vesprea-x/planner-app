import type Database from 'better-sqlite3'
import { isValidDateKey } from '../../shared/date'
import type {
  CreateDiaryEntryInput,
  DeleteDiaryEntryInput,
  DiaryEntry,
  DiaryPageData,
  UpdateDiaryEntryInput
} from '../../shared/diary'

interface DiaryRow {
  id: number
  entry_date: string
  title: string
  content: string
  created_at: string
  updated_at: string
}

function requireObject(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(message)
  }
  return value as Record<string, unknown>
}

function requireDate(value: unknown): string {
  if (typeof value !== 'string' || !isValidDateKey(value)) {
    throw new Error('日记日期无效')
  }
  return value
}

function requireTitle(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error('日记标题不能为空')
  }
  return value.trim().slice(0, 100)
}

function requireContent(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error('日记内容无效')
  }
  return value
}

function requireId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error('日记编号无效')
  }
  return value
}

function mapRow(row: DiaryRow): DiaryEntry {
  return {
    id: row.id,
    entryDate: row.entry_date,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export class DiaryService {
  constructor(private readonly db: Database.Database) {}

  getPage(): DiaryPageData {
    const rows = this.db
      .prepare(
        `SELECT id, entry_date, title, content, created_at, updated_at
         FROM diary_entries
         ORDER BY entry_date DESC, id DESC`
      )
      .all() as DiaryRow[]
    return { entries: rows.map(mapRow) }
  }

  create(input: CreateDiaryEntryInput): DiaryEntry {
    const source = requireObject(input, '日记参数无效')
    const entryDate = requireDate(source.entryDate)
    const title = requireTitle(source.title)
    const content = requireContent(source.content)
    const now = new Date().toISOString()
    const result = this.db
      .prepare(
        `INSERT INTO diary_entries (entry_date, title, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(entryDate, title, content, now, now)
    return this.getById(Number(result.lastInsertRowid))
  }

  update(input: UpdateDiaryEntryInput): DiaryEntry {
    const source = requireObject(input, '日记参数无效')
    const id = requireId(source.id)
    const entryDate = requireDate(source.entryDate)
    const title = requireTitle(source.title)
    const content = requireContent(source.content)
    this.getById(id)
    this.db
      .prepare(
        `UPDATE diary_entries
         SET entry_date = ?, title = ?, content = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(entryDate, title, content, new Date().toISOString(), id)
    return this.getById(id)
  }

  delete(input: DeleteDiaryEntryInput): void {
    const source = requireObject(input, '日记参数无效')
    const id = requireId(source.id)
    this.getById(id)
    this.db.prepare('DELETE FROM diary_entries WHERE id = ?').run(id)
  }

  private getById(id: number): DiaryEntry {
    const row = this.db
      .prepare(
        `SELECT id, entry_date, title, content, created_at, updated_at
         FROM diary_entries WHERE id = ?`
      )
      .get(id) as DiaryRow | undefined
    if (!row) {
      throw new Error('日记不存在')
    }
    return mapRow(row)
  }
}
