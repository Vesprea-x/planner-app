import type Database from 'better-sqlite3'
import { isValidAttachmentRelativePath, MAX_ATTACHMENTS_PER_RECORD } from '../../shared/attachments'
import { isValidDateKey } from '../../shared/date'
import {
  getModuleDateField,
  getModuleTitleLabel,
  type CreateModuleItemInput,
  type DeleteModuleItemInput,
  type ModuleDefinition,
  type ModuleItem,
  type ModulePageData,
  type UpdateModuleItemInput
} from '../../shared/modules'
import type { ModuleFieldDefinition, ModuleFieldType } from '../../shared/presets'
import type { AttachmentService } from './attachment-service'

interface ModuleRow {
  id: number
  module_key: string
  name: string
  kind: 'preset' | 'custom'
  fields_json: string
  created_at: string
}

interface ModuleItemRow {
  id: number
  module_id: number
  title: string
  record_date: string
  extra_json: string
  reflection: string
  photo_paths: string
  created_at: string
}

interface NormalizedModuleItem {
  title: string
  recordDate: string
  extra: Record<string, string | number>
  reflection: string
  photoPaths: string[]
}

const FIELD_TYPES: ReadonlySet<string> = new Set([
  'text',
  'textarea',
  'number',
  'date',
  'select'
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseFieldDefinitions(raw: string): ModuleFieldDefinition[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed
      .filter(isRecord)
      .map((field) => {
        const fieldType = FIELD_TYPES.has(String(field.type))
          ? (field.type as ModuleFieldType)
          : 'text'
        return {
          key: typeof field.key === 'string' ? field.key : '',
          label: typeof field.label === 'string' ? field.label : '',
          type: fieldType,
          required: field.required === true,
          options: Array.isArray(field.options)
            ? field.options.filter((option): option is string => typeof option === 'string')
            : undefined
        }
      })
      .filter((field) => field.key.length > 0)
  } catch {
    return []
  }
}

function parseRecordValue(raw: string): Record<string, string | number> {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) {
      return {}
    }

    const extra: Record<string, string | number> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string' || typeof value === 'number') {
        extra[key] = value
      }
    }
    return extra
  } catch {
    return {}
  }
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

function normalizeTextValue(
  field: ModuleFieldDefinition,
  raw: unknown
): string | undefined {
  const required = field.required === true

  if (raw === undefined || raw === null) {
    if (required) {
      throw new Error(`${field.label}不能为空`)
    }
    return undefined
  }
  if (typeof raw !== 'string') {
    throw new Error(`${field.label}必须是文本`)
  }

  const text = raw.trim()
  if (!text) {
    if (required) {
      throw new Error(`${field.label}不能为空`)
    }
    return undefined
  }
  if (field.type === 'date') {
    if (!isValidDateKey(text)) {
      throw new Error(`${field.label}不是有效日期`)
    }
    return text
  }
  if (field.type === 'select') {
    const options = field.options ?? []
    if (!options.includes(text)) {
      throw new Error(`${field.label}不在可选范围内`)
    }
    return text
  }
  return text
}

function normalizeFieldValue(
  field: ModuleFieldDefinition,
  raw: unknown
): string | number | undefined {
  if (field.type === 'number') {
    const required = field.required === true
    if (
      raw === undefined ||
      raw === null ||
      (typeof raw === 'string' && raw.trim() === '')
    ) {
      if (required) {
        throw new Error(`${field.label}不能为空`)
      }
      return undefined
    }

    const value =
      typeof raw === 'number'
        ? raw
        : typeof raw === 'string'
          ? Number(raw.trim())
          : Number.NaN
    if (!Number.isFinite(value)) {
      throw new Error(`${field.label}必须是数字`)
    }
    if (field.key === 'duration_minutes' && (!Number.isInteger(value) || value < 0)) {
      throw new Error('时长必须是大于等于 0 的整数分钟')
    }
    return value
  }

  return normalizeTextValue(field, raw)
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

export class ModuleService {
  constructor(
    private readonly db: Database.Database,
    private readonly attachments: AttachmentService
  ) {}

  getPage(moduleKey: string): ModulePageData {
    const module = this.loadModule(moduleKey)
    const rows = this.db
      .prepare(
        `SELECT id, module_id, title, record_date, extra_json, reflection, photo_paths, created_at
           FROM module_items
          WHERE module_id = ?
          ORDER BY record_date DESC, id DESC`
      )
      .all(module.id) as ModuleItemRow[]

    return {
      module,
      items: rows.map((row) => this.readItem(row, module.key))
    }
  }

  createItem(input: CreateModuleItemInput): ModulePageData {
    const module = this.loadModule(input.moduleKey)
    const normalized = this.normalizeItem(module, input)

    this.db
      .prepare(
        `INSERT INTO module_items
           (module_id, title, record_date, extra_json, reflection, photo_paths, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        module.id,
        normalized.title,
        normalized.recordDate,
        JSON.stringify(normalized.extra),
        normalized.reflection,
        JSON.stringify(normalized.photoPaths),
        new Date().toISOString()
      )

    return this.getPage(module.key)
  }

  updateItem(input: UpdateModuleItemInput): ModulePageData {
    if (typeof input.id !== 'number' || !Number.isInteger(input.id) || input.id <= 0) {
      throw new Error('记录编号无效')
    }

    const module = this.loadModule(input.moduleKey)
    const previous = this.loadItemRow(module.id, input.id)
    const previousPhotoPaths = parsePhotoPaths(previous.photo_paths)
    const normalized = this.normalizeItem(module, input)

    this.db
      .prepare(
        `UPDATE module_items
            SET title = ?, record_date = ?, extra_json = ?, reflection = ?, photo_paths = ?
          WHERE id = ? AND module_id = ?`
      )
      .run(
        normalized.title,
        normalized.recordDate,
        JSON.stringify(normalized.extra),
        normalized.reflection,
        JSON.stringify(normalized.photoPaths),
        input.id,
        module.id
      )

    const removedPaths = previousPhotoPaths.filter(
      (path) => !normalized.photoPaths.includes(path)
    )
    if (removedPaths.length > 0) {
      this.attachments.cleanup({ paths: removedPaths })
    }

    return this.getPage(module.key)
  }

  deleteItem(input: DeleteModuleItemInput): ModulePageData {
    if (typeof input.id !== 'number' || !Number.isInteger(input.id) || input.id <= 0) {
      throw new Error('记录编号无效')
    }
    if (typeof input.deleteFiles !== 'boolean') {
      throw new Error('删除附件选项无效')
    }

    const module = this.loadModule(input.moduleKey)
    const previous = this.loadItemRow(module.id, input.id)
    const previousPhotoPaths = parsePhotoPaths(previous.photo_paths)

    this.db
      .prepare('DELETE FROM module_items WHERE id = ? AND module_id = ?')
      .run(input.id, module.id)

    if (input.deleteFiles) {
      this.attachments.cleanup({ paths: previousPhotoPaths })
    }

    return this.getPage(module.key)
  }

  private loadModule(moduleKey: string): ModuleDefinition {
    if (typeof moduleKey !== 'string' || moduleKey.trim() === '') {
      throw new Error('模块标识无效')
    }

    const row = this.db
      .prepare(
        `SELECT id, module_key, name, kind, fields_json, created_at
           FROM module_defs
          WHERE module_key = ?`
      )
      .get(moduleKey) as ModuleRow | undefined

    if (!row) {
      throw new Error('未找到记录模块')
    }

    return {
      id: row.id,
      key: row.module_key,
      name: row.name,
      kind: row.kind,
      fields: parseFieldDefinitions(row.fields_json),
      createdAt: row.created_at
    }
  }

  private loadItemRow(moduleId: number, itemId: number): ModuleItemRow {
    const row = this.db
      .prepare(
        `SELECT id, module_id, title, record_date, extra_json, reflection, photo_paths, created_at
           FROM module_items
          WHERE id = ? AND module_id = ?`
      )
      .get(itemId, moduleId) as ModuleItemRow | undefined

    if (!row) {
      throw new Error('记录不存在')
    }
    return row
  }

  private readItem(row: ModuleItemRow, moduleKey: string): ModuleItem {
    return {
      id: row.id,
      moduleId: row.module_id,
      moduleKey,
      title: row.title,
      recordDate: row.record_date,
      extra: parseRecordValue(row.extra_json),
      reflection: row.reflection,
      photoPaths: parsePhotoPaths(row.photo_paths),
      createdAt: row.created_at
    }
  }

  private normalizeItem(
    module: ModuleDefinition,
    input: CreateModuleItemInput
  ): NormalizedModuleItem {
    if (!input || !isRecord(input)) {
      throw new Error('记录数据无效')
    }

    const titleLabel = getModuleTitleLabel(module.key)
    if (typeof input.title !== 'string' || input.title.trim() === '') {
      throw new Error(`${titleLabel}不能为空`)
    }
    const title = input.title.trim()

    if (!isRecord(input.extra)) {
      throw new Error('记录字段数据无效')
    }

    const extra: Record<string, string | number> = {}
    for (const field of module.fields) {
      const value = normalizeFieldValue(field, input.extra[field.key])
      if (value !== undefined) {
        extra[field.key] = value
      }
    }

    const semanticDateField = getModuleDateField(module)
    let recordDate: string

    if (semanticDateField) {
      const value = extra[semanticDateField]
      if (typeof value !== 'string' || !isValidDateKey(value)) {
        throw new Error('记录日期无效')
      }
      recordDate = value

      if (input.recordDate !== undefined) {
        if (typeof input.recordDate !== 'string' || !isValidDateKey(input.recordDate)) {
          throw new Error('记录日期无效')
        }
        if (input.recordDate !== recordDate) {
          throw new Error('记录日期必须与业务日期一致')
        }
      }
    } else {
      if (typeof input.recordDate !== 'string' || !isValidDateKey(input.recordDate)) {
        throw new Error('记录日期无效')
      }
      recordDate = input.recordDate
    }

    const reflection = input.reflection === undefined ? '' : input.reflection
    if (typeof reflection !== 'string') {
      throw new Error('感想必须是文本')
    }

    return {
      title,
      recordDate,
      extra,
      reflection: reflection.trim(),
      photoPaths: normalizePhotoPaths(input.photoPaths)
    }
  }
}
