import type Database from 'better-sqlite3'
import { isValidDateKey } from '../../shared/date'
import {
  isDailyPlanComplete,
  isDailyStatusKey,
  isHabitDayState,
  isValidDailyStatusValue,
  type DailyHabit,
  type DailyPageData,
  type DailyPlan,
  type DailyStatusKey,
  type HabitDayState,
  type SaveDailyFreeNotesInput,
  type SaveDailyTimelineInput,
  type SetDailyStatusInput,
  type SetHabitFocusInput,
  type SetHabitStateInput,
  type TimelineNote
} from '../../shared/daily'
import { habitIncludesScope, parseStoredScopes } from '../../shared/habits'
import { PlanService } from './plan-service'

interface DailyPlanRow {
  date: string
  weather: number | null
  mood: number | null
  sleep: number | null
  water: number | null
  toilet: number | null
  timeline_notes: string
  free_notes: string
}

interface HabitDayRow {
  id: number
  name: string
  scope: string
  completed: number | null
  is_rest_day: number | null
  is_focus: number | null
}

const STATUS_COLUMNS: Readonly<Record<DailyStatusKey, string>> = {
  weather: 'weather',
  mood: 'mood',
  sleep: 'sleep',
  water: 'water',
  toilet: 'toilet'
}

function defaultPlan(date: string): DailyPlan {
  return {
    date,
    weather: null,
    mood: null,
    sleep: null,
    water: null,
    toilet: null,
    timelineNotes: [],
    freeNotes: ''
  }
}

function requireObject(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(message)
  }
  return value as Record<string, unknown>
}

function requireDate(value: unknown): string {
  if (typeof value !== 'string' || !isValidDateKey(value)) {
    throw new Error('日期参数无效')
  }
  return value
}

function requireHabitId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error('习惯参数无效')
  }
  return value
}

function normalizeTimelineNotes(raw: unknown, strict: boolean): TimelineNote[] {
  if (!Array.isArray(raw)) {
    if (strict) {
      throw new Error('时间轴数据格式无效')
    }
    return []
  }

  const byHour = new Map<number, string>()

  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      if (strict) {
        throw new Error('时间轴条目格式无效')
      }
      continue
    }

    const hour = (entry as { hour?: unknown }).hour
    const text = (entry as { text?: unknown }).text

    if (typeof hour !== 'number' || !Number.isInteger(hour) || hour < 0 || hour > 23) {
      if (strict) {
        throw new Error('时间轴小时必须在 0 到 23 之间')
      }
      continue
    }

    if (typeof text !== 'string') {
      if (strict) {
        throw new Error('时间轴内容必须是文本')
      }
      continue
    }

    if (text.trim() === '') {
      byHour.delete(hour)
    } else {
      byHour.set(hour, text)
    }
  }

  return [...byHour.entries()]
    .sort(([leftHour], [rightHour]) => leftHour - rightHour)
    .map(([hour, text]) => ({ hour, text }))
}

function readStoredTimeline(raw: string): TimelineNote[] {
  try {
    return normalizeTimelineNotes(JSON.parse(raw), false)
  } catch {
    return []
  }
}

export class DailyService {
  constructor(private readonly db: Database.Database) {}

  getDay(rawDate: string): DailyPageData {
    return this.loadDay(requireDate(rawDate))
  }

  setStatus(input: SetDailyStatusInput): DailyPageData {
    const record = requireObject(input, '状态更新参数无效')
    const date = requireDate(record.date)
    const key = record.key

    if (!isDailyStatusKey(key)) {
      throw new Error('状态分类无效')
    }
    if (!isValidDailyStatusValue(key, record.value)) {
      throw new Error('状态选项无效')
    }

    const column = STATUS_COLUMNS[key]
    const value = record.value
    const update = this.db.transaction(() => {
      this.db.prepare('INSERT OR IGNORE INTO daily_plans (date) VALUES (?)').run(date)
      this.db.prepare(`UPDATE daily_plans SET ${column} = ? WHERE date = ?`).run(value, date)
    })
    update()
    return this.loadDay(date)
  }

  saveTimeline(input: SaveDailyTimelineInput): DailyPageData {
    const record = requireObject(input, '时间轴保存参数无效')
    const date = requireDate(record.date)
    const notes = normalizeTimelineNotes(record.notes, true)

    this.db
      .prepare(
        `INSERT INTO daily_plans (date, timeline_notes)
         VALUES (?, ?)
         ON CONFLICT(date) DO UPDATE SET timeline_notes = excluded.timeline_notes`
      )
      .run(date, JSON.stringify(notes))

    return this.loadDay(date)
  }

  saveFreeNotes(input: SaveDailyFreeNotesInput): DailyPageData {
    const record = requireObject(input, '自由记录参数无效')
    const date = requireDate(record.date)

    if (typeof record.text !== 'string') {
      throw new Error('自由记录内容无效')
    }

    this.db
      .prepare(
        `INSERT INTO daily_plans (date, free_notes)
         VALUES (?, ?)
         ON CONFLICT(date) DO UPDATE SET free_notes = excluded.free_notes`
      )
      .run(date, record.text)

    return this.loadDay(date)
  }

  setHabitState(input: SetHabitStateInput): DailyPageData {
    const record = requireObject(input, '习惯状态参数无效')
    const habitId = requireHabitId(record.habitId)
    const date = requireDate(record.date)
    const state = record.state

    if (!isHabitDayState(state)) {
      throw new Error('习惯状态无效')
    }

    this.assertDailyHabit(habitId)

    const completed = state === 'done' ? 1 : 0
    const isRestDay = state === 'rest' ? 1 : 0

    this.db
      .prepare(
        `INSERT INTO habit_logs (habit_id, date, completed, is_rest_day)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(habit_id, date) DO UPDATE SET
           completed = excluded.completed,
           is_rest_day = excluded.is_rest_day`
      )
      .run(habitId, date, completed, isRestDay)

    return this.loadDay(date)
  }

  setHabitFocus(input: SetHabitFocusInput): DailyPageData {
    const record = requireObject(input, '习惯重点参数无效')
    const habitId = requireHabitId(record.habitId)
    const date = requireDate(record.date)

    if (typeof record.isFocus !== 'boolean') {
      throw new Error('习惯重点状态无效')
    }

    this.assertDailyHabit(habitId)

    this.db
      .prepare(
        `INSERT INTO habit_daily_meta (habit_id, date, is_focus)
         VALUES (?, ?, ?)
         ON CONFLICT(habit_id, date) DO UPDATE SET is_focus = excluded.is_focus`
      )
      .run(habitId, date, record.isFocus ? 1 : 0)

    return this.loadDay(date)
  }

  private loadDay(date: string): DailyPageData {
    const planRow = this.db
      .prepare(
        `SELECT date, weather, mood, sleep, water, toilet, timeline_notes, free_notes
         FROM daily_plans
         WHERE date = ?`
      )
      .get(date) as DailyPlanRow | undefined

    const plan: DailyPlan = planRow
      ? {
          date: planRow.date,
          weather: planRow.weather,
          mood: planRow.mood,
          sleep: planRow.sleep,
          water: planRow.water,
          toilet: planRow.toilet,
          timelineNotes: readStoredTimeline(planRow.timeline_notes),
          freeNotes: planRow.free_notes
        }
      : defaultPlan(date)

    const rows = this.db
      .prepare(
        `SELECT h.id, h.name, h.scope, l.completed, l.is_rest_day, m.is_focus
         FROM habits h
         LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.date = ?
         LEFT JOIN habit_daily_meta m ON m.habit_id = h.id AND m.date = ?
         ORDER BY h.id ASC`
      )
      .all(date, date) as HabitDayRow[]

    const habits: DailyHabit[] = []

    for (const row of rows) {
      const scope = parseStoredScopes(row.scope)
      if (!habitIncludesScope(scope, 'daily')) {
        continue
      }

      const completed = row.completed === 1
      const isRestDay = row.is_rest_day === 1
      const state: HabitDayState = completed ? 'done' : isRestDay ? 'rest' : 'todo'

      habits.push({
        id: row.id,
        name: row.name,
        scope,
        state,
        isFocus: row.is_focus === 1
      })
    }

    const tasks = new PlanService(this.db).list('daily', date)

    return {
      date,
      plan,
      habits,
      tasks,
      dailyFlower: isDailyPlanComplete(habits, tasks)
    }
  }

  private assertDailyHabit(habitId: number): void {
    const row = this.db
      .prepare('SELECT scope FROM habits WHERE id = ?')
      .get(habitId) as { scope: string } | undefined

    if (!row) {
      throw new Error('习惯不存在')
    }

    if (!habitIncludesScope(parseStoredScopes(row.scope), 'daily')) {
      throw new Error('该习惯不在日计划范围内')
    }
  }
}
