import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { DailyService } from '../../src/main/services/daily-service'
import { HabitService } from '../../src/main/services/habit-service'
import type { HabitRestAllowance } from '../../src/shared/habits'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

const ALLOWANCE: HabitRestAllowance = { daily: 1, weekly: 2, monthly: 3, yearly: 4 }

describe('M3 habit and reward management', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle | undefined
  let habits: HabitService

  function reopen(): void {
    handle?.close()
    handle = openPlannerDatabase(temp.dir)
    habits = new HabitService(handle.connection)
  }

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    habits = new HabitService(handle.connection)
  })

  afterEach(() => {
    handle?.close()
    handle = undefined
    temp.cleanup()
  })

  it('IT-HABIT-03 creates a multi-scope habit with allowances and binds rewards', () => {
    const first = habits.createReward({
      text: '看场电影',
      period: 'monthly',
      requireAll: true,
      habitIds: []
    })
    const monthlyReward = first.rewards[0]!
    expect(monthlyReward.habitIds).toEqual([])

    const created = habits.createHabit({
      name: '  阅读  ',
      scope: ['monthly', 'daily', 'yearly', 'weekly'],
      restAllowance: ALLOWANCE,
      rewardIds: [monthlyReward.id]
    })
    const createdHabit = created.habits.find((habit) => habit.name === '阅读')!
    expect(createdHabit).toMatchObject({
      name: '阅读',
      scope: ['daily', 'weekly', 'monthly', 'yearly'],
      restAllowance: ALLOWANCE,
      rewardIds: [monthlyReward.id]
    })
    expect(created.rewards.find((reward) => reward.id === monthlyReward.id)?.habitIds).toEqual([
      createdHabit.id
    ])

    const weekly = habits.createReward({
      text: '休息一下',
      period: 'weekly',
      requireAll: false,
      habitIds: [createdHabit.id]
    })
    const weeklyReward = weekly.rewards.find((reward) => reward.text === '休息一下')!
    expect(weeklyReward.habitIds).toEqual([createdHabit.id])

    const updated = habits.updateHabit({
      id: createdHabit.id,
      name: '每日阅读',
      scope: ['daily', 'weekly', 'monthly', 'yearly'],
      restAllowance: { ...ALLOWANCE, daily: 2 },
      rewardIds: [monthlyReward.id, weeklyReward.id]
    })
    const updatedHabit = updated.habits.find((habit) => habit.id === createdHabit.id)!
    expect(updatedHabit).toMatchObject({
      name: '每日阅读',
      restAllowance: { ...ALLOWANCE, daily: 2 },
      rewardIds: [monthlyReward.id, weeklyReward.id].sort((left, right) => left - right)
    })

    reopen()
    const persisted = habits
      .getOverview()
      .habits.find((habit) => habit.id === createdHabit.id)!
    expect(persisted.name).toBe('每日阅读')
    expect(persisted.rewardIds).toEqual(updatedHabit.rewardIds)
  })

  it('IT-HABIT-06 writes a new reward atomically with its habit', () => {
    const created = habits.createHabit({
      name: '晨跑',
      scope: ['weekly'],
      restAllowance: ALLOWANCE,
      newReward: { text: '周末看场电影', period: 'weekly' }
    })
    const habit = created.habits.find((item) => item.name === '晨跑')!
    const reward = created.rewards.find((item) => item.text === '周末看场电影')!
    expect(reward.habitIds).toEqual([habit.id])
    expect(reward.requireAll).toBe(true)
    expect(habit.rewardIds).toContain(reward.id)

    const second = habits.updateHabit({
      id: habit.id,
      name: '晨跑',
      scope: ['weekly'],
      restAllowance: ALLOWANCE,
      newReward: { text: '买双跑鞋', period: 'weekly', requireAll: false }
    })
    const secondReward = second.rewards.find((item) => item.text === '买双跑鞋')!
    expect(secondReward.habitIds).toEqual([habit.id])
    expect(secondReward.requireAll).toBe(false)
    expect(second.habits.find((item) => item.id === habit.id)?.rewardIds).toEqual(
      [reward.id, secondReward.id].sort((left, right) => left - right)
    )

    expect(() =>
      habits.createHabit({
        name: '年度习惯',
        scope: ['yearly'],
        restAllowance: ALLOWANCE,
        newReward: { text: '周奖励', period: 'weekly' }
      })
    ).toThrow('奖励周期不在习惯的有效周期内')
    expect(habits.getOverview().habits.some((item) => item.name === '年度习惯')).toBe(false)
  })

  it('IT-HABIT-04 validates scopes, allowances and reward period compatibility', () => {
    const habit = habits
      .createHabit({ name: '早起喝水', scope: ['daily', 'weekly'], restAllowance: ALLOWANCE })
      .habits.find((item) => item.name === '早起喝水')!
    const reward = habits
      .createReward({
        text: '周日大餐',
        period: 'weekly',
        requireAll: false,
        habitIds: [habit.id]
      })
      .rewards.find((item) => item.text === '周日大餐')!

    expect(() =>
      habits.createHabit({ name: '   ', scope: ['daily'], restAllowance: ALLOWANCE })
    ).toThrow('习惯名称不能为空')
    expect(() =>
      habits.createHabit({ name: '空周期', scope: [], restAllowance: ALLOWANCE })
    ).toThrow('习惯周期不能为空')
    expect(() =>
      habits.createHabit({
        name: '未知周期',
        scope: ['quarterly'] as never,
        restAllowance: ALLOWANCE
      })
    ).toThrow('习惯周期参数无效')
    expect(() =>
      habits.createHabit({
        name: '负额度',
        scope: ['daily'],
        restAllowance: { ...ALLOWANCE, weekly: -1 }
      })
    ).toThrow('周计划休息额度必须是非负整数')
    expect(() =>
      habits.createHabit({
        name: '小数额度',
        scope: ['daily'],
        restAllowance: { ...ALLOWANCE, daily: 1.5 }
      })
    ).toThrow('日计划休息额度必须是非负整数')
    expect(() =>
      habits.createHabit({
        name: '不存在奖励',
        scope: ['daily'],
        restAllowance: ALLOWANCE,
        rewardIds: [9999]
      })
    ).toThrow('奖励不存在')
    const yearlyOnly = habits
      .createHabit({ name: '年度习惯', scope: ['yearly'], restAllowance: ALLOWANCE })
      .habits.find((item) => item.name === '年度习惯')!
    expect(() =>
      habits.createHabit({
        name: '周期不兼容',
        scope: ['yearly'],
        restAllowance: ALLOWANCE,
        rewardIds: [reward.id]
      })
    ).toThrow('奖励周期不在习惯的有效周期内')

    expect(() =>
      habits.createReward({
        text: '读书奖励',
        period: 'weekly',
        requireAll: true,
        habitIds: [yearlyOnly.id]
      })
    ).toThrow('习惯的有效周期不包含奖励周期')

    const shrunk = habits.updateHabit({
      id: habit.id,
      name: habit.name,
      scope: ['yearly'],
      restAllowance: ALLOWANCE
    })
    expect(shrunk.habits.find((item) => item.id === habit.id)?.rewardIds).toEqual([])
    expect(shrunk.rewards.find((item) => item.id === reward.id)?.habitIds).toEqual([])

    expect(() =>
      habits.createReward({ text: '   ', period: 'weekly', requireAll: true })
    ).toThrow('奖励文案不能为空')
    expect(() =>
      habits.createReward({
        text: '坏参数',
        period: 'weekly',
        requireAll: 'yes' as never
      })
    ).toThrow('奖励条件参数无效')
    expect(() =>
      habits.createReward({
        text: '坏周期',
        period: 'quarterly' as never,
        requireAll: true
      })
    ).toThrow('奖励周期参数无效')
  })

  it('IT-HABIT-05 cascades link and log cleanup without deleting unrelated rows', () => {
    const daily = new DailyService(handle!.connection)
    const date = '2026-12-19'
    const habit = habits
      .createHabit({ name: '晨跑', scope: ['monthly', 'daily'], restAllowance: ALLOWANCE })
      .habits.find((item) => item.name === '晨跑')!
    const firstReward = habits
      .createReward({
        text: '月度奖励',
        period: 'monthly',
        requireAll: true,
        habitIds: [habit.id]
      })
      .rewards.find((item) => item.text === '月度奖励')!

    daily.setHabitState({ habitId: habit.id, date, state: 'done' })
    daily.setHabitFocus({ habitId: habit.id, date, isFocus: true })

    const afterRewardDelete = habits.deleteReward(firstReward.id)
    expect(afterRewardDelete.rewards.some((item) => item.id === firstReward.id)).toBe(false)
    expect(afterRewardDelete.habits.find((item) => item.id === habit.id)?.rewardIds).toEqual([])
    expect(
      handle!.connection
        .prepare('SELECT COUNT(*) AS count FROM habit_reward_links WHERE reward_id = ?')
        .get(firstReward.id)
    ).toEqual({ count: 0 })
    expect(
      handle!.connection
        .prepare('SELECT COUNT(*) AS count FROM habit_logs WHERE habit_id = ? AND date = ?')
        .get(habit.id, date)
    ).toEqual({ count: 1 })
    expect(
      handle!.connection
        .prepare('SELECT COUNT(*) AS count FROM habit_daily_meta WHERE habit_id = ? AND date = ?')
        .get(habit.id, date)
    ).toEqual({ count: 1 })

    const secondReward = habits
      .createReward({
        text: '周奖励',
        period: 'weekly',
        requireAll: true,
        habitIds: [habit.id]
      })
      .rewards.find((item) => item.text === '周奖励')!

    const afterHabitDelete = habits.deleteHabit(habit.id)
    expect(afterHabitDelete.habits.some((item) => item.id === habit.id)).toBe(false)
    const survivor = afterHabitDelete.rewards.find((item) => item.id === secondReward.id)!
    expect(survivor.habitIds).toEqual([])
    expect(
      handle!.connection
        .prepare('SELECT COUNT(*) AS count FROM habit_reward_links WHERE habit_id = ?')
        .get(habit.id)
    ).toEqual({ count: 0 })
    expect(
      handle!.connection
        .prepare('SELECT COUNT(*) AS count FROM habit_logs WHERE habit_id = ?')
        .get(habit.id)
    ).toEqual({ count: 0 })
    expect(
      handle!.connection
        .prepare('SELECT COUNT(*) AS count FROM habit_daily_meta WHERE habit_id = ?')
        .get(habit.id)
    ).toEqual({ count: 0 })
  })
})
