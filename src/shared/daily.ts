import type { PlannerScope } from './presets'
import type { PlanItem } from './plans'

export type DailyStatusKey = 'weather' | 'mood' | 'sleep' | 'water' | 'toilet'

export type HabitDayState = 'todo' | 'done' | 'rest'

export interface DailyStatusOption {
  value: number
  label: string
  glyph: string
}

export interface DailyStatusGroup {
  key: DailyStatusKey
  label: string
  glyph: string
  options: readonly DailyStatusOption[]
}

export const DAILY_STATUS_GROUPS: readonly DailyStatusGroup[] = [
  {
    key: 'weather',
    label: '天气',
    glyph: '☀',
    options: [
      { value: 1, label: '晴', glyph: '☀️' },
      { value: 2, label: '多云', glyph: '⛅' },
      { value: 3, label: '阴', glyph: '☁️' },
      { value: 4, label: '雨', glyph: '☔' },
      { value: 5, label: '雪', glyph: '❄️' }
    ]
  },
  {
    key: 'mood',
    label: '心情',
    glyph: '🙂',
    options: [
      { value: 1, label: '很好', glyph: '😄' },
      { value: 2, label: '好', glyph: '🙂' },
      { value: 3, label: '一般', glyph: '😐' },
      { value: 4, label: '差', glyph: '🙁' },
      { value: 5, label: '很差', glyph: '😣' }
    ]
  },
  {
    key: 'sleep',
    label: '睡眠',
    glyph: '🌙',
    options: [
      { value: 1, label: '充足', glyph: '😴' },
      { value: 2, label: '较好', glyph: '🌙' },
      { value: 3, label: '一般', glyph: '😌' },
      { value: 4, label: '不足', glyph: '😪' },
      { value: 5, label: '失眠', glyph: '👀' }
    ]
  },
  {
    key: 'water',
    label: '喝水',
    glyph: '💧',
    options: [
      { value: 1, label: '8杯以上', glyph: '💧💧💧' },
      { value: 2, label: '6-8杯', glyph: '💧💧' },
      { value: 3, label: '4-6杯', glyph: '💧' },
      { value: 4, label: '2-4杯', glyph: '💧' },
      { value: 5, label: '2杯以下', glyph: '○' }
    ]
  },
  {
    key: 'toilet',
    label: '上厕所',
    glyph: '🚽',
    options: [
      { value: 1, label: '正常', glyph: '✓' },
      { value: 2, label: '偏多', glyph: '⬆' },
      { value: 3, label: '偏少', glyph: '⬇' },
      { value: 4, label: '便秘', glyph: '▮' },
      { value: 5, label: '腹泻', glyph: '≈' }
    ]
  }
]

export const DAILY_STATUS_KEYS: readonly DailyStatusKey[] = DAILY_STATUS_GROUPS.map(
  (group) => group.key
)

export const DAILY_TIMELINE_HOURS: readonly number[] = Object.freeze(
  Array.from({ length: 24 }, (_, hour) => hour)
)

export function isDailyStatusKey(value: unknown): value is DailyStatusKey {
  return (
    typeof value === 'string' &&
    DAILY_STATUS_GROUPS.some((group) => group.key === value)
  )
}

export function isValidDailyStatusValue(key: DailyStatusKey, value: unknown): value is number | null {
  if (value === null) {
    return true
  }

  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return false
  }

  const group = DAILY_STATUS_GROUPS.find((candidate) => candidate.key === key)
  return group?.options.some((option) => option.value === value) ?? false
}

export function isHabitDayState(value: unknown): value is HabitDayState {
  return value === 'todo' || value === 'done' || value === 'rest'
}

export interface TimelineNote {
  hour: number
  text: string
}

export interface DailyPlan {
  date: string
  weather: number | null
  mood: number | null
  sleep: number | null
  water: number | null
  toilet: number | null
  timelineNotes: TimelineNote[]
  freeNotes: string
}

export interface DailyHabit {
  id: number
  name: string
  scope: PlannerScope[]
  state: HabitDayState
  isFocus: boolean
}

export interface DailyPageData {
  date: string
  plan: DailyPlan
  habits: DailyHabit[]
  tasks: PlanItem[]
  dailyFlower: boolean
}

export interface SetDailyStatusInput {
  date: string
  key: DailyStatusKey
  value: number | null
}

export interface SaveDailyTimelineInput {
  date: string
  notes: readonly TimelineNote[]
}

export interface SaveDailyFreeNotesInput {
  date: string
  text: string
}

export interface SetHabitStateInput {
  habitId: number
  date: string
  state: HabitDayState
}

export interface SetHabitFocusInput {
  habitId: number
  date: string
  isFocus: boolean
}

export function isDailyFlowerComplete(states: readonly { state: HabitDayState }[]): boolean {
  if (states.length === 0) {
    return false
  }

  return states.every((habit) => habit.state === 'done' || habit.state === 'rest')
}

/**
 * Daily flower considers the daily habits plus any personal tasks added to
 * “今天要做”. Empty days still produce no flower.
 */
export function isDailyPlanComplete(
  habits: readonly { state: HabitDayState }[],
  tasks: readonly { completed: boolean }[] = []
): boolean {
  if (habits.length === 0 && tasks.length === 0) {
    return false
  }
  return (
    isDailyFlowerComplete(habits) && tasks.every((task) => task.completed)
  )
}
