import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { DailyService } from '../../src/main/services/daily-service'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

const DATE = '2026-12-19'

function addHabit(handle: PlannerDatabaseHandle, name: string, scope: string): number {
  const result = handle.connection
    .prepare(
      `INSERT INTO habits (
         name, scope, rest_allowance_daily, rest_allowance_weekly,
         rest_allowance_monthly, rest_allowance_yearly, created_at
       ) VALUES (?, ?, 0, 0, 0, 0, ?)`
    )
    .run(name, scope, new Date().toISOString())

  return Number(result.lastInsertRowid)
}

describe('M2 daily plan and habit check-ins', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle | undefined
  let service: DailyService

  function reopen(): void {
    handle?.close()
    handle = openPlannerDatabase(temp.dir)
    service = new DailyService(handle.connection)
  }

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    service = new DailyService(handle.connection)
  })

  afterEach(() => {
    handle?.close()
    handle = undefined
    temp.cleanup()
  })

  it('IT-DAILY-01 persists habit focus without creating a completion log', () => {
    const [first, second] = service.getDay(DATE).habits

    let data = service.setHabitFocus({ habitId: first.id, date: DATE, isFocus: true })
    expect(data.habits.find((habit) => habit.id === first.id)).toMatchObject({
      isFocus: true,
      state: 'todo'
    })
    expect(data.habits.find((habit) => habit.id === second.id)).toMatchObject({
      isFocus: false,
      state: 'todo'
    })
    expect(data.dailyFlower).toBe(false)

    data = service.setHabitFocus({ habitId: first.id, date: DATE, isFocus: false })
    expect(data.habits.find((habit) => habit.id === first.id)?.isFocus).toBe(false)

    service.setHabitFocus({ habitId: first.id, date: DATE, isFocus: true })
    reopen()

    data = service.getDay(DATE)
    expect(data.habits.find((habit) => habit.id === first.id)).toMatchObject({
      isFocus: true,
      state: 'todo'
    })
    expect(
      handle!.connection
        .prepare('SELECT COUNT(*) AS count FROM habit_logs WHERE habit_id = ? AND date = ?')
        .get(first.id, DATE)
    ).toEqual({ count: 0 })
    expect(() =>
      service.setHabitFocus({ habitId: first.id, date: DATE, isFocus: 'yes' as never })
    ).toThrow('习惯重点状态无效')
  })

  it('IT-DAILY-02 persists each status group and normalizes timeline notes', () => {
    service.setStatus({ date: DATE, key: 'weather', value: 1 })
    service.setStatus({ date: DATE, key: 'mood', value: 2 })
    service.setStatus({ date: DATE, key: 'sleep', value: 3 })
    service.setStatus({ date: DATE, key: 'water', value: 4 })
    service.setStatus({ date: DATE, key: 'toilet', value: 5 })

    let data = service.getDay(DATE)
    expect(data.plan).toMatchObject({
      weather: 1,
      mood: 2,
      sleep: 3,
      water: 4,
      toilet: 5
    })

    data = service.setStatus({ date: DATE, key: 'weather', value: null })
    expect(data.plan.weather).toBeNull()
    expect(data.plan.mood).toBe(2)
    expect(data.plan.sleep).toBe(3)
    expect(data.plan.water).toBe(4)
    expect(data.plan.toilet).toBe(5)

    expect(() =>
      service.setStatus({ date: DATE, key: 'weather', value: 0 })
    ).toThrow('状态选项无效')
    expect(() =>
      service.setStatus({ date: DATE, key: 'unknown' as never, value: 1 })
    ).toThrow('状态分类无效')

    data = service.saveTimeline({
      date: DATE,
      notes: [
        { hour: 23, text: '夜晚' },
        { hour: 9, text: '旧内容' },
        { hour: 5, text: '   ' },
        { hour: 9, text: '新内容' },
        { hour: 0, text: '零点' }
      ]
    })
    expect(data.plan.timelineNotes).toEqual([
      { hour: 0, text: '零点' },
      { hour: 9, text: '新内容' },
      { hour: 23, text: '夜晚' }
    ])
    expect(data.plan.mood).toBe(2)

    expect(() =>
      service.saveTimeline({ date: DATE, notes: [{ hour: 24, text: '超出范围' }] })
    ).toThrow('时间轴小时必须在 0 到 23 之间')

    reopen()
    data = service.getDay(DATE)
    expect(data.plan).toMatchObject({
      weather: null,
      mood: 2,
      sleep: 3,
      water: 4,
      toilet: 5,
      timelineNotes: [
        { hour: 0, text: '零点' },
        { hour: 9, text: '新内容' },
        { hour: 23, text: '夜晚' }
      ]
    })
  })

  it('IT-DAILY-03 stores free notes per date without touching other fields', () => {
    service.saveFreeNotes({ date: DATE, text: '第一行\n第二行' })
    service.saveFreeNotes({ date: '2026-12-20', text: '另一天' })
    service.setStatus({ date: DATE, key: 'mood', value: 3 })
    service.saveTimeline({ date: DATE, notes: [{ hour: 8, text: '跑步' }] })

    let data = service.saveFreeNotes({
      date: DATE,
      text: '更新后的\n自由记录'
    })
    expect(data.plan.freeNotes).toBe('更新后的\n自由记录')
    expect(data.plan.mood).toBe(3)
    expect(data.plan.timelineNotes).toEqual([{ hour: 8, text: '跑步' }])
    expect(service.getDay('2026-12-20').plan.freeNotes).toBe('另一天')

    reopen()
    data = service.getDay(DATE)
    expect(data.plan.freeNotes).toBe('更新后的\n自由记录')
    expect(data.plan.mood).toBe(3)
    expect(data.plan.timelineNotes).toEqual([{ hour: 8, text: '跑步' }])
    expect(() =>
      service.saveFreeNotes({ date: DATE, text: 42 as never })
    ).toThrow('自由记录内容无效')
  })

  it('IT-HABIT-01 lists effective daily habits, excludes bad scopes and persists completion', () => {
    let data = service.getDay(DATE)
    expect(data.habits.map((habit) => habit.name)).toEqual(['读书', '运动', '喝水'])

    const weeklyId = addHabit(handle!, '每周复盘', JSON.stringify(['weekly']))
    const monthlyId = addHabit(handle!, '月度整理', JSON.stringify(['monthly']))
    const invalidId = addHabit(handle!, '坏数据', 'not-json')

    data = service.getDay(DATE)
    expect(data.habits.map((habit) => habit.name)).toEqual(['读书', '运动', '喝水'])
    expect(data.habits.some((habit) => habit.id === weeklyId)).toBe(false)
    expect(data.habits.some((habit) => habit.id === monthlyId)).toBe(false)
    expect(data.habits.some((habit) => habit.id === invalidId)).toBe(false)

    const first = data.habits[0]
    data = service.setHabitState({ habitId: first.id, date: DATE, state: 'done' })
    expect(data.habits.find((habit) => habit.id === first.id)?.state).toBe('done')
    expect(
      handle!.connection
        .prepare('SELECT completed, is_rest_day FROM habit_logs WHERE habit_id = ? AND date = ?')
        .get(first.id, DATE)
    ).toEqual({ completed: 1, is_rest_day: 0 })

    expect(() =>
      service.setHabitState({ habitId: weeklyId, date: DATE, state: 'done' })
    ).toThrow('该习惯不在日计划范围内')

    data = service.setHabitState({ habitId: first.id, date: DATE, state: 'todo' })
    expect(data.habits.find((habit) => habit.id === first.id)?.state).toBe('todo')
    expect(data.habits.some((habit) => habit.id === monthlyId)).toBe(false)

    expect(() =>
      service.setHabitState({ habitId: invalidId, date: DATE, state: 'done' })
    ).toThrow('该习惯不在日计划范围内')
    expect(() =>
      service.setHabitState({ habitId: 999_999, date: DATE, state: 'done' })
    ).toThrow('习惯不存在')

    reopen()
    data = service.getDay(DATE)
    expect(data.habits.find((habit) => habit.id === first.id)?.state).toBe('todo')
    expect(data.habits.some((habit) => habit.id === weeklyId)).toBe(false)
  })

  it('IT-HABIT-02 keeps done and rest mutually exclusive and computes the D16 daily flower', () => {
    let data = service.getDay(DATE)
    const [first, second, third] = data.habits

    expect(data.dailyFlower).toBe(false)

    service.setHabitState({ habitId: first.id, date: DATE, state: 'done' })
    data = service.setHabitState({ habitId: first.id, date: DATE, state: 'rest' })
    expect(data.habits.find((habit) => habit.id === first.id)?.state).toBe('rest')
    expect(
      handle!.connection
        .prepare('SELECT completed, is_rest_day FROM habit_logs WHERE habit_id = ? AND date = ?')
        .get(first.id, DATE)
    ).toEqual({ completed: 0, is_rest_day: 1 })

    data = service.setHabitState({ habitId: first.id, date: DATE, state: 'done' })
    expect(data.habits.find((habit) => habit.id === first.id)?.state).toBe('done')
    expect(
      handle!.connection
        .prepare('SELECT completed, is_rest_day FROM habit_logs WHERE habit_id = ? AND date = ?')
        .get(first.id, DATE)
    ).toEqual({ completed: 1, is_rest_day: 0 })

    service.setHabitState({ habitId: second.id, date: DATE, state: 'done' })
    data = service.setHabitState({ habitId: third.id, date: DATE, state: 'rest' })
    expect(data.dailyFlower).toBe(true)
    expect(
      handle!.connection
        .prepare('SELECT COUNT(*) AS count FROM habit_logs WHERE completed = 1 AND is_rest_day = 1')
        .get()
    ).toEqual({ count: 0 })

    data = service.setHabitState({ habitId: second.id, date: DATE, state: 'todo' })
    expect(data.dailyFlower).toBe(false)

    handle!.connection.prepare('DELETE FROM habits').run()
    data = service.getDay('2026-12-21')
    expect(data.habits).toEqual([])
    expect(data.dailyFlower).toBe(false)
  })
})
