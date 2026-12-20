import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import { isValidAttachmentRelativePath, MAX_ATTACHMENTS_PER_RECORD } from '../../shared/attachments'
import { isValidDateKey } from '../../shared/date'
import {
  COVER_OFFSET_LIMIT,
  COVER_ZOOM_MAX,
  COVER_ZOOM_MIN,
  CUSTOM_MODULE_FIELD_TYPES,
  MAX_MODULE_DESCRIPTION_LENGTH,
  MAX_MODULE_NAME_LENGTH,
  defaultModuleDescription,
  getModuleDateField,
  getModuleTitleLabel,
  type CreateCustomModuleInput,
  type CreateModuleItemInput,
  type CustomModuleFieldType,
  type DeleteCustomModuleInput,
  type DeleteModuleItemInput,
  type ModuleDefinition,
  type ModuleItem,
  type ModulePageData,
  type UpdateModuleDefinitionInput,
  type UpdateModuleItemInput
} from '../../shared/modules'
import type { ModuleFieldDefinition, ModuleFieldType } from '../../shared/presets'
import type { AttachmentService } from './attachment-service'

interface ModuleRow {
  id: number
  module_key: string
  name: string
  description: string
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
  cover_path: string | null
  cover_zoom: number
  cover_offset_x: number
  cover_offset_y: number
  created_at: string
}

interface NormalizedModuleItem {
  title: string
  recordDate: string
  extra: Record<string, string | number>
  reflection: string
  photoPaths: string[]
  coverPath: string | null
  coverZoom: number
  coverOffsetX: number
  coverOffsetY: number
}

const FIELD_TYPES: ReadonlySet<string> = new Set([
  'text',
  'textarea',
  'number',
  'date',
  'select'
])

const CUSTOM_FIELD_TYPES: ReadonlySet<string> = new Set(CUSTOM_MODULE_FIELD_TYPES)

const RESERVED_CUSTOM_FIELD_LABELS: ReadonlySet<string> = new Set([
  '名称',
  '日期',
  '感悟',
  '附件'
])

const MAX_CUSTOM_FIELD_LABEL_LENGTH = 30
const MAX_CUSTOM_MODULE_FIELDS = 20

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

function normalizeModuleName(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error('模块名称不能为空')
  }
  const name = value.trim()
  if (Array.from(name).length > MAX_MODULE_NAME_LENGTH) {
    throw new Error(`模块名称不能超过 ${MAX_MODULE_NAME_LENGTH} 个字`)
  }
  return name
}

function normalizeModuleDescription(value: unknown, fallback: string): string {
  if (value === undefined) {
    return fallback
  }
  if (typeof value !== 'string') {
    throw new Error('模块说明必须是文本')
  }
  const description = value.trim()
  if (Array.from(description).length > MAX_MODULE_DESCRIPTION_LENGTH) {
    throw new Error(`模块说明不能超过 ${MAX_MODULE_DESCRIPTION_LENGTH} 个字`)
  }
  return description
}

function normalizeCoverPath(value: unknown, fallback: string | null): string | null {
  if (value === undefined) {
    return fallback
  }
  if (value === null || value === '') {
    return null
  }
  if (typeof value !== 'string' || !isValidAttachmentRelativePath(value)) {
    throw new Error('封面路径无效')
  }
  return value
}

function normalizeCoverNumber(
  value: unknown,
  fallback: number,
  label: string,
  minimum: number,
  maximum: number
): number {
  if (value === undefined) {
    return fallback
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}无效`)
  }
  if (value < minimum || value > maximum) {
    throw new Error(`${label}超出范围`)
  }
  return Math.round(value * 1000) / 1000
}

export class ModuleService {
  constructor(
    private readonly db: Database.Database,
    private readonly attachments: AttachmentService
  ) {}

  listDefinitions(): ModuleDefinition[] {
    const rows = this.db
      .prepare(
        `SELECT id, module_key, name, description, kind, fields_json, created_at
           FROM module_defs
          ORDER BY id ASC`
      )
      .all() as ModuleRow[]
    return rows.map((row) => this.readModuleDefinition(row))
  }

  createCustomModule(input: CreateCustomModuleInput): ModuleDefinition[] {
    if (!isRecord(input)) {
      throw new Error('模块数据无效')
    }
    const name = normalizeModuleName(input.name)
    if (
      this.db.prepare('SELECT id FROM module_defs WHERE name = ?').get(name) !== undefined
    ) {
      throw new Error('模块名称已存在')
    }
    const description = normalizeModuleDescription(
      input.description,
      defaultModuleDescription(name)
    )
    if (!Array.isArray(input.fields)) {
      throw new Error('模块字段数据无效')
    }
    if (input.fields.length > MAX_CUSTOM_MODULE_FIELDS) {
      throw new Error(`自定义字段最多 ${MAX_CUSTOM_MODULE_FIELDS} 个`)
    }

    const labels = new Set<string>()
    const fields: ModuleFieldDefinition[] = []
    for (const field of input.fields) {
      if (!isRecord(field)) {
        throw new Error('模块字段数据无效')
      }
      if (typeof field.label !== 'string' || field.label.trim() === '') {
        throw new Error('字段名称不能为空')
      }
      const label = field.label.trim()
      if (Array.from(label).length > MAX_CUSTOM_FIELD_LABEL_LENGTH) {
        throw new Error(`字段名称不能超过 ${MAX_CUSTOM_FIELD_LABEL_LENGTH} 个字`)
      }
      if (RESERVED_CUSTOM_FIELD_LABELS.has(label)) {
        throw new Error(`字段名称“${label}”是固定字段，不能重复使用`)
      }
      if (labels.has(label)) {
        throw new Error('字段名称不能重复')
      }
      if (typeof field.type !== 'string' || !CUSTOM_FIELD_TYPES.has(field.type)) {
        throw new Error('字段类型无效')
      }
      if (field.required !== undefined && typeof field.required !== 'boolean') {
        throw new Error('字段必填设置无效')
      }
      labels.add(label)
      fields.push({
        key: `field_${fields.length + 1}`,
        label,
        type: field.type as CustomModuleFieldType,
        required: field.required === true
      })
    }

    const key = `custom-${randomUUID()}`
    this.db
      .prepare(
        `INSERT INTO module_defs (module_key, name, description, kind, fields_json, created_at)
         VALUES (?, ?, ?, 'custom', ?, ?)`
      )
      .run(key, name, description, JSON.stringify(fields), new Date().toISOString())

    return this.listDefinitions()
  }

  updateModuleDefinition(input: UpdateModuleDefinitionInput): ModuleDefinition[] {
    if (!isRecord(input)) {
      throw new Error('模块数据无效')
    }
    if (typeof input.moduleKey !== 'string' || input.moduleKey.trim() === '') {
      throw new Error('模块标识无效')
    }
    const module = this.loadModule(input.moduleKey)
    const name = normalizeModuleName(input.name)
    const duplicate = this.db
      .prepare('SELECT id FROM module_defs WHERE name = ? AND id <> ?')
      .get(name, module.id) as { id: number } | undefined
    if (duplicate) {
      throw new Error('模块名称已存在')
    }
    const description = normalizeModuleDescription(input.description, module.description)
    this.db
      .prepare('UPDATE module_defs SET name = ?, description = ? WHERE id = ?')
      .run(name, description, module.id)
    return this.listDefinitions()
  }

  deleteCustomModule(input: DeleteCustomModuleInput): ModuleDefinition[] {
    if (!isRecord(input)) {
      throw new Error('模块数据无效')
    }
    if (typeof input.moduleKey !== 'string' || input.moduleKey.trim() === '') {
      throw new Error('模块标识无效')
    }
    if (typeof input.deleteFiles !== 'boolean') {
      throw new Error('删除附件选项无效')
    }

    const module = this.loadModule(input.moduleKey)
    const rows = this.db
      .prepare('SELECT photo_paths, cover_path FROM module_items WHERE module_id = ?')
      .all(module.id) as { photo_paths: string; cover_path: string | null }[]
    const filePaths = new Set<string>()
    for (const row of rows) {
      for (const path of parsePhotoPaths(row.photo_paths)) {
        filePaths.add(path)
      }
      if (row.cover_path && isValidAttachmentRelativePath(row.cover_path)) {
        filePaths.add(row.cover_path)
      }
    }

    this.db.prepare('DELETE FROM module_defs WHERE id = ?').run(module.id)

    if (input.deleteFiles) {
      this.attachments.cleanup({ paths: [...filePaths] })
    }

    return this.listDefinitions()
  }

  getPage(moduleKey: string): ModulePageData {
    const module = this.loadModule(moduleKey)
    const rows = this.db
      .prepare(
        `SELECT id, module_id, title, record_date, extra_json, reflection, photo_paths,
                cover_path, cover_zoom, cover_offset_x, cover_offset_y, created_at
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
           (module_id, title, record_date, extra_json, reflection, photo_paths,
            cover_path, cover_zoom, cover_offset_x, cover_offset_y, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        module.id,
        normalized.title,
        normalized.recordDate,
        JSON.stringify(normalized.extra),
        normalized.reflection,
        JSON.stringify(normalized.photoPaths),
        normalized.coverPath,
        normalized.coverZoom,
        normalized.coverOffsetX,
        normalized.coverOffsetY,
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
    const previousItem = this.readItem(previous, module.key)
    const normalized = this.normalizeItem(module, input, previousItem)

    this.db
      .prepare(
        `UPDATE module_items
            SET title = ?, record_date = ?, extra_json = ?, reflection = ?, photo_paths = ?,
                cover_path = ?, cover_zoom = ?, cover_offset_x = ?, cover_offset_y = ?
          WHERE id = ? AND module_id = ?`
      )
      .run(
        normalized.title,
        normalized.recordDate,
        JSON.stringify(normalized.extra),
        normalized.reflection,
        JSON.stringify(normalized.photoPaths),
        normalized.coverPath,
        normalized.coverZoom,
        normalized.coverOffsetX,
        normalized.coverOffsetY,
        input.id,
        module.id
      )

    const removedPaths = previousItem.photoPaths.filter(
      (path) => !normalized.photoPaths.includes(path)
    )
    if (previousItem.coverPath && previousItem.coverPath !== normalized.coverPath) {
      removedPaths.push(previousItem.coverPath)
    }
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
    const previousPaths = parsePhotoPaths(previous.photo_paths)
    if (previous.cover_path && isValidAttachmentRelativePath(previous.cover_path)) {
      previousPaths.push(previous.cover_path)
    }

    this.db
      .prepare('DELETE FROM module_items WHERE id = ? AND module_id = ?')
      .run(input.id, module.id)

    if (input.deleteFiles) {
      this.attachments.cleanup({ paths: previousPaths })
    }

    return this.getPage(module.key)
  }

  private loadModule(moduleKey: string): ModuleDefinition {
    if (typeof moduleKey !== 'string' || moduleKey.trim() === '') {
      throw new Error('模块标识无效')
    }

    const row = this.db
      .prepare(
        `SELECT id, module_key, name, description, kind, fields_json, created_at
           FROM module_defs
          WHERE module_key = ?`
      )
      .get(moduleKey) as ModuleRow | undefined

    if (!row) {
      throw new Error('未找到记录模块')
    }

    return this.readModuleDefinition(row)
  }

  private readModuleDefinition(row: ModuleRow): ModuleDefinition {
    return {
      id: row.id,
      key: row.module_key,
      name: row.name,
      kind: row.kind,
      description: row.description ?? '',
      fields: parseFieldDefinitions(row.fields_json),
      createdAt: row.created_at
    }
  }

  private loadItemRow(moduleId: number, itemId: number): ModuleItemRow {
    const row = this.db
      .prepare(
        `SELECT id, module_id, title, record_date, extra_json, reflection, photo_paths,
                cover_path, cover_zoom, cover_offset_x, cover_offset_y, created_at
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
      coverPath:
        row.cover_path && isValidAttachmentRelativePath(row.cover_path) ? row.cover_path : null,
      coverZoom: Number.isFinite(row.cover_zoom) ? row.cover_zoom : 1,
      coverOffsetX: Number.isFinite(row.cover_offset_x) ? row.cover_offset_x : 0,
      coverOffsetY: Number.isFinite(row.cover_offset_y) ? row.cover_offset_y : 0,
      createdAt: row.created_at
    }
  }

  private normalizeItem(
    module: ModuleDefinition,
    input: CreateModuleItemInput,
    previous?: ModuleItem
  ): NormalizedModuleItem {
    if (!input || !isRecord(input)) {
      throw new Error('记录数据无效')
    }

    const coverPath = normalizeCoverPath(input.coverPath, previous?.coverPath ?? null)
    const hasCover = coverPath !== null
    const coverZoom = hasCover
      ? normalizeCoverNumber(
          input.coverZoom,
          previous?.coverZoom ?? 1,
          '封面缩放',
          COVER_ZOOM_MIN,
          COVER_ZOOM_MAX
        )
      : 1
    const coverOffsetX = hasCover
      ? normalizeCoverNumber(
          input.coverOffsetX,
          previous?.coverOffsetX ?? 0,
          '封面横向位置',
          -COVER_OFFSET_LIMIT,
          COVER_OFFSET_LIMIT
        )
      : 0
    const coverOffsetY = hasCover
      ? normalizeCoverNumber(
          input.coverOffsetY,
          previous?.coverOffsetY ?? 0,
          '封面纵向位置',
          -COVER_OFFSET_LIMIT,
          COVER_OFFSET_LIMIT
        )
      : 0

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
      photoPaths: normalizePhotoPaths(input.photoPaths),
      coverPath,
      coverZoom,
      coverOffsetX,
      coverOffsetY
    }
  }
}
