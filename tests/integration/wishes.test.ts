import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { AggregationService } from '../../src/main/services/aggregation-service'
import { AttachmentService } from '../../src/main/services/attachment-service'
import { ModuleService } from '../../src/main/services/module-service'
import { WishService } from '../../src/main/services/wish-service'
import type { CreateHabitInput } from '../../src/shared/habits'
import type { CreateModuleItemInput } from '../../src/shared/modules'
import type { WishCondition } from '../../src/shared/wishes'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

const NOW = new Date(2026, 11, 19, 10, 30, 0)
const NOW_ISO = NOW.toISOString()
const TODAY = '2026-12-19'

describe('M5 wishes service', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle
  let wishes: WishService

  function newWishService(): WishService {
    return new WishService(handle.connection, () => NOW)
  }

  function reopen(): void {
    handle.close()
    handle = openPlannerDatabase(temp.dir)
    wishes = newWishService()
  }

  function habitIdByName(name: string): number {
    const row = handle.connection
      .prepare('SELECT id FROM habits WHERE name = ?')
      .get(name) as { id: number } | undefined
    if (!row) {
      throw new Error(`missing habit ${name}`)
    }
    return row.id
  }

  function addHabit(name: string, scope: string[], allowance: Partial<CreateHabitInput['restAllowance']> = {}): number {
    const result = handle.connection
      .prepare(
        `INSERT INTO habits (
           name, scope, rest_allowance_daily, rest_allowance_weekly,
           rest_allowance_monthly, rest_allowance_yearly, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        JSON.stringify(scope),
        allowance.daily ?? 0,
        allowance.weekly ?? 0,
        allowance.monthly ?? 0,
        allowance.yearly ?? 0,
        NOW_ISO
      )
    return Number(result.lastInsertRowid)
  }

  function logHabit(habitId: number, dates: readonly string[], rest = false): void {
    const statement = handle.connection.prepare(
      `INSERT INTO habit_logs (habit_id, date, completed, is_rest_day)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(habit_id, date) DO UPDATE SET
         completed = excluded.completed,
         is_rest_day = excluded.is_rest_day`
    )
    const run = handle.connection.transaction(() => {
      for (const date of dates) {
        statement.run(habitId, date, rest ? 0 : 1, rest ? 1 : 0)
      }
    })
    run()
  }

  function setPeriodCount(
    habitId: number,
    period: 'weekly' | 'monthly' | 'yearly',
    periodKey: string,
    count: number
  ): void {
    new AggregationService(handle.connection).setHabitPeriodCount({
      habitId,
      period,
      periodKey,
      count
    })
  }

  function addFinance(
    type: '收入' | '支出',
    amount: number,
    recordDate: string,
    category = type === '收入' ? '工资' : '餐饮'
  ): void {
    handle.connection
      .prepare(
        `INSERT INTO finance (
           type, category, amount, place, record_date, note, photo_paths, created_at
         ) VALUES (?, ?, ?, '', ?, '', '[]', ?)`
      )
      .run(type, category, amount, recordDate, NOW_ISO)
  }

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    wishes = newWishService()
  })

  afterEach(() => {
    handle.close()
    temp.cleanup()
  })

  it('IT-WISH-01 creates, updates, deletes and persists structured wishes', () => {
    expect(wishes.getPage()).toEqual({ wishes: [] })

    expect(() => wishes.create({ content: '   ', condition: { type: 'manual' } })).toThrow(
      '心愿内容不能为空'
    )
    expect(() =>
      wishes.create({ content: 'x'.repeat(201), condition: { type: 'manual' } })
    ).toThrow('心愿内容不能超过 200 个字')
    expect(() =>
      wishes.create({ content: '不存在习惯的心愿', condition: { type: 'habit', habitIds: [99999], period: 'daily', requireAll: true } })
    ).toThrow('心愿引用的习惯不存在')
    const yearlyOnlyId = addHabit('仅年度', ['yearly'])
    expect(() =>
      wishes.create({ content: '周期不合法的心愿', condition: { type: 'habit', habitIds: [yearlyOnlyId], period: 'monthly', requireAll: true } })
    ).toThrow('心愿周期必须在该习惯的有效范围内')
    expect(() =>
      wishes.create({ content: '不存在模块的心愿', condition: { type: 'module', moduleKey: 'nope', year: 2026, count: 1 } })
    ).toThrow('心愿引用的记录模块不存在')

    const manualCreated = wishes.create({
      content: '  买一本新本子  ',
      condition: { type: 'manual' }
    })
    expect(manualCreated.wishes).toHaveLength(1)
    const manual = manualCreated.wishes[0]!
    expect(manual).toMatchObject({
      content: '买一本新本子',
      triggerType: 'manual',
      triggerRef: 'manual',
      condition: { type: 'manual' },
      achieved: false,
      achievedAt: null
    })
    expect(manual.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)

    const toggledOn = wishes.setManualAchieved({ id: manual.id, achieved: true })
    expect(toggledOn.wishes[0]!.achieved).toBe(true)
    expect(toggledOn.wishes[0]!.achievedAt).toBe(NOW_ISO)
    expect(toggledOn.newlyAchieved).toEqual([])

    const edited = wishes.update({
      id: manual.id,
      content: '买一本更厚的本子',
      condition: { type: 'manual' }
    })
    expect(edited.wishes[0]).toMatchObject({
      content: '买一本更厚的本子',
      achieved: true,
      achievedAt: NOW_ISO
    })

    const readingId = habitIdByName('读书')
    const habitCreated = wishes.create({
      content: '每天读书',
      condition: { type: 'habit', habitIds: [readingId], period: 'daily', requireAll: true }
    })
    expect(habitCreated.wishes).toHaveLength(2)
    const habitWish = habitCreated.wishes.find((wish) => wish.content === '每天读书')!
    expect(habitWish).toMatchObject({
      triggerType: 'habit',
      triggerRef: `habit:${readingId};period:daily;require_all:1`,
      condition: { type: 'habit', habitIds: [readingId], period: 'daily', requireAll: true },
      achieved: false,
      achievedAt: null
    })
    expect(
      handle.connection
        .prepare('SELECT trigger_type, trigger_ref, trigger_condition FROM wishes WHERE id = ?')
        .get(habitWish.id)
    ).toEqual({
      trigger_type: 'habit',
      trigger_ref: `habit:${readingId};period:daily;require_all:1`,
      trigger_condition: JSON.stringify({
        habit_id: readingId,
        period: 'daily',
        require_all: 1
      })
    })

    reopen()
    const persisted = wishes.getPage()
    expect(persisted.wishes.map((wish) => wish.content)).toEqual(['买一本更厚的本子', '每天读书'])
    expect(persisted.wishes[0]).toMatchObject({ achieved: true, achievedAt: NOW_ISO })

    expect(() => wishes.setManualAchieved({ id: 99999, achieved: true })).toThrow('心愿不存在')
    expect(() => wishes.update({ id: 99999, content: 'x', condition: { type: 'manual' } })).toThrow(
      '心愿不存在'
    )
    expect(() => wishes.deleteWish({ id: 99999 })).toThrow('心愿不存在')

    const deleted = wishes.deleteWish({ id: manual.id })
    expect(deleted.wishes.map((wish) => wish.content)).toEqual(['每天读书'])
    expect(() => wishes.deleteWish({ id: manual.id })).toThrow('心愿不存在')
  })

  it('IT-WISH-02 counts module completion dates and meets a yearly 12-book wish', () => {
    const modules = new ModuleService(
      handle.connection,
      new AttachmentService(handle.paths.attachments, handle.connection)
    )

    const createBook = (title: string, finishDate: string): void => {
      const input: CreateModuleItemInput = {
        moduleKey: 'books',
        title,
        extra: { book_type: '小说', finish_date: finishDate },
        reflection: '',
        photoPaths: []
      }
      modules.createItem(input)
    }

    for (let index = 1; index <= 11; index += 1) {
      createBook(`2026 book ${index}`, `2026-${String(index).padStart(2, '0')}-05`)
    }
    createBook('2025 book', '2025-12-05')

    const created = wishes.create({
      content: '今年读完 12 本书',
      condition: { type: 'module', moduleKey: 'books', year: 2026, count: 12 }
    })
    expect(created.wishes[0]).toMatchObject({
      triggerType: 'module',
      triggerRef: 'module:books;year:2026;count:12',
      condition: { type: 'module', moduleKey: 'books', year: 2026, count: 12 },
      achieved: false,
      achievedAt: null
    })

    createBook('2026 book 12', '2026-12-18')
    const met = wishes.evaluate()
    expect(met.wishes[0]).toMatchObject({ achieved: true, achievedAt: NOW_ISO })
    expect(met.newlyAchieved.map((wish) => wish.id)).toEqual([met.wishes[0]!.id])

    const again = wishes.evaluate()
    expect(again.newlyAchieved).toEqual([])
    expect(again.wishes[0]).toMatchObject({ achieved: true, achievedAt: NOW_ISO })
  })

  it('IT-WISH-03 returns reminder-ready achieved wishes and newly achieved notifications once', () => {
    const runId = addHabit('早起', ['weekly'], { weekly: 1 })
    setPeriodCount(runId, 'weekly', '2026-12-14', 1)

    const manual = wishes.create({ content: '手动完成的心愿', condition: { type: 'manual' } }).wishes[0]!
    const manualOn = wishes.setManualAchieved({ id: manual.id, achieved: true })
    const manualAchievedAt = manualOn.wishes.find((wish) => wish.id === manual.id)!.achievedAt
    expect(manualAchievedAt).toBe(NOW_ISO)

    const created = wishes.create({
      content: '早起一周',
      condition: { type: 'habit', habitIds: [runId], period: 'weekly', requireAll: true }
    })
    expect(created.newlyAchieved.map((wish) => wish.content)).toEqual(['早起一周'])
    const autoWish = created.wishes.find((wish) => wish.content === '早起一周')!
    expect(autoWish).toMatchObject({ achieved: true, achievedAt: NOW_ISO })

    const page = wishes.getPage()
    expect(page.wishes.filter((wish) => wish.achieved).map((wish) => wish.content)).toEqual([
      '手动完成的心愿',
      '早起一周'
    ])
    for (const achievedWish of page.wishes.filter((wish) => wish.achieved)) {
      expect(achievedWish.achievedAt).toBe(NOW_ISO)
    }
    expect(wishes.evaluate().newlyAchieved).toEqual([])
  })

  it('IT-WISH-04 ignores trigger_ref for evaluation, keeps achievement monotonic, and resets on condition edit', () => {
    const runId = addHabit('晨跑', ['weekly'], { weekly: 1 })
    setPeriodCount(runId, 'weekly', '2026-12-14', 1)

    const created = wishes.create({
      content: '晨跑一周全勤',
      condition: { type: 'habit', habitIds: [runId], period: 'weekly', requireAll: true }
    })
    const autoWish = created.wishes.find((wish) => wish.content === '晨跑一周全勤')!
    expect(autoWish).toMatchObject({ achieved: true, achievedAt: NOW_ISO })

    const growthId = addHabit('成长', ['yearly'])
    const auditWish = wishes.create({
      content: '本年成长全勤',
      condition: { type: 'habit', habitIds: [growthId], period: 'yearly', requireAll: true }
    }).wishes.find((wish) => wish.content === '本年成长全勤')!
    expect(auditWish).toMatchObject({ achieved: false, achievedAt: null })

    // A misleading audit field must not affect evaluation; only trigger_condition does.
    handle.connection
      .prepare('UPDATE wishes SET trigger_ref = ? WHERE id = ?')
      .run(`habit:${runId};period:weekly;require_all:1`, auditWish.id)
    expect(wishes.evaluate().wishes.find((wish) => wish.id === auditWish.id)).toMatchObject({
      achieved: false,
      achievedAt: null
    })

    // Lowering the period count does not revoke an auto-achieved wish.
    handle.connection
      .prepare('UPDATE habit_period_checks SET count = 0 WHERE habit_id = ? AND period = ?')
      .run(runId, 'weekly')
    const monotonic = wishes.evaluate()
    expect(monotonic.wishes.find((wish) => wish.id === autoWish.id)).toMatchObject({
      achieved: true,
      achievedAt: NOW_ISO
    })

    // Editing the condition resets achievement before it is re-evaluated.
    const editedCondition: WishCondition = {
      type: 'habit',
      habitIds: [runId],
      period: 'monthly',
      requireAll: true
    }
    const reset = wishes.update({
      id: autoWish.id,
      content: '晨跑一周全勤',
      condition: editedCondition
    })
    expect(reset.wishes.find((wish) => wish.id === autoWish.id)).toMatchObject({
      condition: editedCondition,
      triggerRef: `habit:${runId};period:monthly;require_all:1`,
      achieved: false,
      achievedAt: null
    })

    // Reaching the monthly target lets the edited wish be re-achieved.
    setPeriodCount(runId, 'monthly', '2026-12', 1)
    const reevaluated = wishes.evaluate()
    expect(reevaluated.wishes.find((wish) => wish.id === autoWish.id)).toMatchObject({
      achieved: true,
      achievedAt: NOW_ISO
    })
    expect(reevaluated.newlyAchieved.map((wish) => wish.id)).toContain(autoWish.id)
  })
})
