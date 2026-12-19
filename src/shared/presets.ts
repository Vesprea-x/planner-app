export type PlannerScope = 'daily' | 'weekly' | 'monthly' | 'yearly'

export const PLANNER_SCOPES: readonly PlannerScope[] = ['daily', 'weekly', 'monthly', 'yearly']

export type PlannerModuleKey = 'books' | 'movies' | 'sports' | 'food' | 'study' | 'travel'

export type ModuleFieldType = 'text' | 'textarea' | 'number' | 'date' | 'select'

export interface ModuleFieldDefinition {
  key: string
  label: string
  type: ModuleFieldType
  required?: boolean
  options?: readonly string[]
}

export interface PresetModuleDefinition {
  key: PlannerModuleKey
  name: string
  fields: readonly ModuleFieldDefinition[]
}

export const PRESET_MODULES: readonly PresetModuleDefinition[] = [
  {
    key: 'books',
    name: '阅读',
    fields: [
      { key: 'book_type', label: '类型', type: 'text', required: true },
      { key: 'finish_date', label: '完成时间', type: 'date', required: true }
    ]
  },
  {
    key: 'movies',
    name: '观影',
    fields: [
      {
        key: 'watch_type',
        label: '类型',
        type: 'select',
        required: true,
        options: ['电影', '电视剧', '动画', '综艺']
      },
      { key: 'watch_date', label: '观看日期', type: 'date', required: true }
    ]
  },
  {
    key: 'sports',
    name: '运动',
    fields: [
      { key: 'sport_type', label: '运动类型', type: 'text', required: true },
      { key: 'sport_date', label: '日期', type: 'date', required: true },
      { key: 'duration_minutes', label: '时长（分钟）', type: 'number', required: true }
    ]
  },
  {
    key: 'food',
    name: '美食',
    fields: [
      { key: 'food_date', label: '日期', type: 'date', required: true },
      { key: 'content', label: '内容', type: 'textarea', required: true }
    ]
  },
  {
    key: 'study',
    name: '学习',
    fields: [
      { key: 'study_content', label: '学习内容', type: 'textarea', required: true },
      { key: 'note_file', label: '学习笔记文件', type: 'text' }
    ]
  },
  {
    key: 'travel',
    name: '旅行',
    fields: [
      { key: 'travel_date', label: '日期', type: 'date', required: true },
      { key: 'location', label: '地点', type: 'text', required: true },
      { key: 'companions', label: '同行人', type: 'text' }
    ]
  }
]

/**
 * Semantic completion date field for each preset module. Study has no
 * module-specific completion date, so it uses its base record_date.
 */
export const PRESET_MODULE_DATE_FIELDS: Readonly<Record<PlannerModuleKey, string>> = {
  books: 'finish_date',
  movies: 'watch_date',
  sports: 'sport_date',
  food: 'food_date',
  study: 'record_date',
  travel: 'travel_date'
}

export interface DefaultHabit {
  name: string
  scope: readonly PlannerScope[]
  restAllowanceDaily: number
  restAllowanceWeekly: number
  restAllowanceMonthly: number
  restAllowanceYearly: number
}

export const DEFAULT_HABITS: readonly DefaultHabit[] = [
  {
    name: '读书',
    scope: ['daily'],
    restAllowanceDaily: 1,
    restAllowanceWeekly: 0,
    restAllowanceMonthly: 0,
    restAllowanceYearly: 0
  },
  {
    name: '运动',
    scope: ['daily'],
    restAllowanceDaily: 1,
    restAllowanceWeekly: 0,
    restAllowanceMonthly: 0,
    restAllowanceYearly: 0
  },
  {
    name: '喝水',
    scope: ['daily'],
    restAllowanceDaily: 1,
    restAllowanceWeekly: 0,
    restAllowanceMonthly: 0,
    restAllowanceYearly: 0
  }
]
