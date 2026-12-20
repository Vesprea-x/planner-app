import type {
  ModuleFieldDefinition,
  PlannerModuleKey,
  PresetModuleDefinition
} from './presets'
import { PRESET_MODULE_DATE_FIELDS, PRESET_MODULES } from './presets'

export type ModuleKind = 'preset' | 'custom'

export const CUSTOM_MODULE_FIELD_TYPES = ['text', 'textarea', 'number', 'date'] as const

export type CustomModuleFieldType = (typeof CUSTOM_MODULE_FIELD_TYPES)[number]

export interface CustomModuleFieldInput {
  label: string
  type: CustomModuleFieldType
  required: boolean
}

export const MAX_MODULE_NAME_LENGTH = 30
export const MAX_MODULE_DESCRIPTION_LENGTH = 200
export const COVER_ZOOM_MIN = 1
export const COVER_ZOOM_MAX = 3
export const COVER_OFFSET_LIMIT = 80

export interface CreateCustomModuleInput {
  name: string
  description?: string
  fields: CustomModuleFieldInput[]
}

export interface UpdateModuleDefinitionInput {
  moduleKey: string
  name: string
  description: string
}

export interface DeleteCustomModuleInput {
  moduleKey: string
  deleteFiles: boolean
}

export interface ModuleDefinition {
  id: number
  key: string
  name: string
  kind: ModuleKind
  description: string
  fields: ModuleFieldDefinition[]
  createdAt: string
}

export interface ModuleItem {
  id: number
  moduleId: number
  moduleKey: string
  title: string
  recordDate: string
  extra: Record<string, string | number>
  reflection: string
  photoPaths: string[]
  coverPath: string | null
  coverZoom: number
  coverOffsetX: number
  coverOffsetY: number
  createdAt: string
}

export interface ModulePageData {
  module: ModuleDefinition
  items: ModuleItem[]
}

export interface CreateModuleItemInput {
  moduleKey: string
  title: string
  recordDate?: string
  extra: Record<string, unknown>
  reflection?: string
  photoPaths?: string[]
  coverPath?: string | null
  coverZoom?: number
  coverOffsetX?: number
  coverOffsetY?: number
}

export interface UpdateModuleItemInput extends CreateModuleItemInput {
  id: number
}

export interface DeleteModuleItemInput {
  moduleKey: string
  id: number
  deleteFiles: boolean
}

const MODULE_TITLE_LABELS: Readonly<Record<PlannerModuleKey, string>> = {
  books: '书名',
  movies: '作品名称',
  sports: '运动名称',
  food: '美食名称',
  study: '学习主题',
  travel: '旅行名称'
}

export function getModuleTitleLabel(moduleKey: string): string {
  return MODULE_TITLE_LABELS[moduleKey as PlannerModuleKey] ?? '名称'
}

export function defaultModuleDescription(moduleName: string): string {
  return `把关于${moduleName}的片段，慢慢收进自己的时间线。`
}

export function getModulePresentation(moduleKey: string): PresetModuleDefinition | undefined {
  return PRESET_MODULES.find((module) => module.key === moduleKey)
}

export function getModuleDateField(module: ModuleDefinition): string | null {
  if (module.kind !== 'preset') {
    return null
  }

  const field = PRESET_MODULE_DATE_FIELDS[module.key as PlannerModuleKey]
  return field && field !== 'record_date' ? field : null
}

const CUSTOM_MODULE_KEY_PATTERN =
  /^custom-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function isCustomModuleKey(value: string): value is `custom-${string}` {
  return CUSTOM_MODULE_KEY_PATTERN.test(value)
}
