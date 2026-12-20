import { currentMonthKey, todayKey } from '../../shared/date'
import { isCustomModuleKey, type ModuleDefinition } from '../../shared/modules'
import { getModulePresentation } from '../../shared/modules'
import type { PlannerModuleKey } from '../../shared/presets'
import { PRESET_MODULES } from '../../shared/presets'

export type CustomModuleKey = `custom-${string}`

export type NavKey =
  | 'home'
  | 'habits'
  | 'day'
  | 'week'
  | 'month'
  | 'year'
  | PlannerModuleKey
  | CustomModuleKey
  | 'finance'
  | 'wishes'
  | 'matrix'
  | 'diary'
  | 'preferences'

export interface NavItem {
  key: NavKey
  label: string
  glyph: string
}

const MODULE_GLYPHS: Readonly<Record<PlannerModuleKey, string>> = {
  books: '读',
  movies: '影',
  sports: '动',
  food: '食',
  study: '学',
  travel: '行'
}

const PLANNER_ITEMS: readonly NavItem[] = [
  { key: 'home', label: '首页日历', glyph: '历' },
  { key: 'habits', label: '习惯管理', glyph: '习' },
  { key: 'day', label: '日计划', glyph: '日' },
  { key: 'week', label: '周计划', glyph: '周' },
  { key: 'month', label: '月计划', glyph: '月' },
  { key: 'year', label: '年计划', glyph: '年' }
]

const MATRIX_ITEM: NavItem = { key: 'matrix', label: '月度打卡表', glyph: '表' }

const MODULE_ITEMS: readonly NavItem[] = PRESET_MODULES.map((module) => ({
  key: module.key,
  label: `${module.name}记录`,
  glyph: MODULE_GLYPHS[module.key]
}))

const OTHER_ITEMS: readonly NavItem[] = [
  { key: 'finance', label: '财务记录', glyph: '财' },
  { key: 'wishes', label: '心愿', glyph: '愿' },
  { key: 'diary', label: '日记', glyph: '记' }
]

export const NAV_ITEMS: readonly NavItem[] = [
  ...PLANNER_ITEMS,
  MATRIX_ITEM,
  ...MODULE_ITEMS,
  ...OTHER_ITEMS
]

export const MODULES_CHANGED_EVENT = 'planner:modules-changed'

export function buildNavItems(modules: readonly ModuleDefinition[]): NavItem[] {
  const moduleItems = modules.map((module) => ({
    key: module.key as NavKey,
    label: `${module.name}记录`,
    glyph:
      (getModulePresentation(module.key) &&
        MODULE_GLYPHS[module.key as PlannerModuleKey]) ||
      Array.from(module.name.trim())[0] ||
      '记'
  }))
  return [...PLANNER_ITEMS, MATRIX_ITEM, ...moduleItems, ...OTHER_ITEMS]
}

export function notifyModulesChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(MODULES_CHANGED_EVENT))
  }
}

export function isPlannerModuleKey(value: string): value is PlannerModuleKey {
  return PRESET_MODULES.some((module) => module.key === value)
}

export function getNavPath(key: NavKey, now: Date = new Date()): string {
  switch (key) {
    case 'home':
      return '/'
    case 'habits':
      return '/habits'
    case 'diary':
      return '/diary'
    case 'preferences':
      return '/preferences'
    case 'day':
      return `/day/${todayKey(now)}`
    case 'week':
      return `/week/${todayKey(now)}`
    case 'month':
      return `/month/${currentMonthKey(now)}`
    case 'year':
      return `/year/${now.getFullYear()}`
    case 'finance':
      return '/finance'
    case 'wishes':
      return '/wishes'
    case 'matrix':
      return '/matrix'
    default:
      return isPlannerModuleKey(key) || isCustomModuleKey(key) ? `/modules/${key}` : '/'
  }
}

export function getActiveNavKey(pathname: string): NavKey | null {
  const cleanPath = pathname.replace(/\/+$/, '') || '/'
  if (cleanPath === '/') {
    return 'home'
  }

  const segments = cleanPath.split('/').filter(Boolean)
  const [root, second] = segments

  switch (root) {
    case 'day':
    case 'week':
    case 'month':
    case 'year':
      return root
    case 'modules':
      return second && (isPlannerModuleKey(second) || isCustomModuleKey(second))
        ? (second as NavKey)
        : null
    case 'finance':
      return 'finance'
    case 'wishes':
      return 'wishes'
    case 'matrix':
      return 'matrix'
    case 'habits':
      return 'habits'
    case 'diary':
      return 'diary'
    case 'preferences':
    case 'settings':
      return 'preferences'
    default:
      return null
  }
}
