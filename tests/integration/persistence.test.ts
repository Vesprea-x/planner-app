import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { resolvePlannerPaths } from '../../src/main/db/paths'
import { AggregationService } from '../../src/main/services/aggregation-service'
import { AttachmentService } from '../../src/main/services/attachment-service'
import { DailyService } from '../../src/main/services/daily-service'
import { FinanceService } from '../../src/main/services/finance-service'
import { HabitService } from '../../src/main/services/habit-service'
import { ModuleService } from '../../src/main/services/module-service'
import { WishService } from '../../src/main/services/wish-service'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

function countRows(db: Database.Database, table: string): number {
  return Number((db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count)
}

describe('M8 business persistence', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle | undefined

  beforeEach(() => {
    temp = createTempUserData()
  })

  afterEach(() => {
    handle?.close()
    handle = undefined
    temp.cleanup()
  })

  it('IT-PERSIST-01 keeps daily, habit, period, module, finance and wish writes across restarts and does not duplicate seed data', () => {
    const paths = resolvePlannerPaths(temp.dir)
    handle = openPlannerDatabase(temp.dir)
    const db = handle.connection
    const daily = new DailyService(db)
    const habits = new HabitService(db)
    const initialHabits = habits.getOverview().habits
    const seededHabit = initialHabits[0]!
    daily.setStatus({ date: '2026-12-19', key: 'weather', value: 3 })
    daily.setStatus({ date: '2026-12-19', key: 'water', value: 2 })
    daily.saveTimeline({
      date: '2026-12-19',
      notes: [{ hour: 9, text: '整理项目周报' }]
    })
    daily.saveFreeNotes({ date: '2026-12-19', text: '今天，慢慢来。' })
    daily.setHabitState({ habitId: seededHabit.id, date: '2026-12-19', state: 'done' })
    daily.setHabitFocus({ habitId: seededHabit.id, date: '2026-12-19', isFocus: true })

    const withHabit = habits.createHabit({
      name: '冥想',
      scope: ['daily', 'weekly'],
      restAllowance: { daily: 0, weekly: 1, monthly: 0, yearly: 0 }
    })
    const meditation = withHabit.habits.find((habit) => habit.name === '冥想')!
    habits.createReward({
      text: '看一场电影',
      period: 'weekly',
      requireAll: true,
      habitIds: [meditation.id]
    })

    const aggregation = new AggregationService(db)
    aggregation.saveWeekPlan({ date: '2026-12-19', text: '周六整理项目周报' })
    aggregation.saveWeekNote({ weekStart: '2026-12-14', text: '这一周完成了很多事。' })
    aggregation.saveMonthNote({ month: '2026-12', text: '十二月复盘。' })
    aggregation.saveYearGoals({
      year: '2026',
      goals: [{ id: 'goal-1', text: '跑一次半程马拉松' }]
    })
    aggregation.saveYearSummary({ year: '2026', summary: '我会记得这一年。' })

    const attachments = new AttachmentService(paths.attachments, db)
    const modules = new ModuleService(db, attachments)
    modules.createItem({
      moduleKey: 'books',
      title: '小王子',
      extra: { book_type: '童话', finish_date: '2026-12-19' },
      reflection: '重读一遍'
    })
    modules.createCustomModule({
      name: '咖啡手记',
      fields: [{ label: '产地', type: 'text', required: true }]
    })

    const finance = new FinanceService(db, attachments)
    finance.createRecord({
      type: '支出',
      category: '餐饮',
      amount: 2850,
      recordDate: '2026-12-19',
      place: '街角咖啡店',
      note: '拿铁'
    })

    const wishes = new WishService(db, () => new Date('2026-12-19T12:00:00+08:00'))
    const createdWish = wishes.create({ content: '读完十二本书', condition: { type: 'manual' } })
    const wish = createdWish.wishes.find((candidate) => candidate.content === '读完十二本书')!
    wishes.setManualAchieved({ id: wish.id, achieved: true })

    const counts = {
      habits: countRows(db, 'habits'),
      rewards: countRows(db, 'habit_rewards'),
      modules: countRows(db, 'module_defs'),
      items: countRows(db, 'module_items'),
      finance: countRows(db, 'finance'),
      wishes: countRows(db, 'wishes'),
      settings: countRows(db, 'settings')
    }

    handle.close()
    handle = undefined
    handle = openPlannerDatabase(temp.dir)
    const restartedDb = handle.connection

    expect(handle.getSchemaVersion()).toBe(1)
    expect(restartedDb.pragma('foreign_key_check')).toEqual([])

    const persistedDaily = new DailyService(restartedDb).getDay('2026-12-19')
    expect(persistedDaily.plan).toMatchObject({
      weather: 3,
      water: 2,
      timelineNotes: [{ hour: 9, text: '整理项目周报' }],
      freeNotes: '今天，慢慢来。'
    })
    expect(persistedDaily.habits.find((habit) => habit.id === seededHabit.id)).toMatchObject({
      state: 'done',
      isFocus: true
    })

    const persistedHabits = new HabitService(restartedDb).getOverview()
    expect(persistedHabits.habits.find((habit) => habit.id === meditation.id)).toMatchObject({
      name: '冥想',
      scope: ['daily', 'weekly']
    })
    expect(persistedHabits.rewards.find((reward) => reward.text === '看一场电影')).toMatchObject({
      period: 'weekly',
      requireAll: true,
      habitIds: [meditation.id]
    })

    const persistedAggregation = new AggregationService(restartedDb)
    expect(
      persistedAggregation.getWeek('2026-12-19').days.find((day) => day.date === '2026-12-19')
        ?.planText
    ).toBe('周六整理项目周报')
    expect(persistedAggregation.getWeek('2026-12-19').note).toBe('这一周完成了很多事。')
    expect(persistedAggregation.getMonth('2026-12').note).toBe('十二月复盘。')
    expect(persistedAggregation.getYear('2026').goals).toEqual([
      { id: 'goal-1', text: '跑一次半程马拉松' }
    ])
    expect(persistedAggregation.getYear('2026').summary).toBe('我会记得这一年。')

    const persistedAttachments = new AttachmentService(paths.attachments, restartedDb)
    const persistedModules = new ModuleService(restartedDb, persistedAttachments)
    expect(persistedModules.getPage('books').items).toEqual([
      expect.objectContaining({
        title: '小王子',
        extra: { book_type: '童话', finish_date: '2026-12-19' },
        reflection: '重读一遍'
      })
    ])
    expect(persistedModules.listDefinitions().some((module) => module.name === '咖啡手记')).toBe(
      true
    )
    expect(
      new FinanceService(restartedDb, persistedAttachments).getPage('2026-12').records
    ).toEqual([
      expect.objectContaining({
        type: '支出',
        category: '餐饮',
        amount: 2850,
        recordDate: '2026-12-19',
        note: '拿铁'
      })
    ])
    expect(
      new WishService(restartedDb).getPage().wishes.find((candidate) => candidate.content === '读完十二本书')
    ).toMatchObject({ achieved: true })

    expect({
      habits: countRows(restartedDb, 'habits'),
      rewards: countRows(restartedDb, 'habit_rewards'),
      modules: countRows(restartedDb, 'module_defs'),
      items: countRows(restartedDb, 'module_items'),
      finance: countRows(restartedDb, 'finance'),
      wishes: countRows(restartedDb, 'wishes'),
      settings: countRows(restartedDb, 'settings')
    }).toEqual(counts)
  })
})
