import { describe, expect, it } from 'vitest'
import type { RewardRecord } from '../../src/shared/habits'
import {
  evaluateRewardDisplays,
  rewardPeriodWord,
  type HabitAggregate
} from '../../src/shared/period'

function aggregate(habitId: number, name: string, fullAttendance: boolean): HabitAggregate {
  return {
    habitId,
    name,
    scope: ['daily'],
    doneDays: fullAttendance ? 7 : 6,
    totalDays: 7,
    allowance: 0,
    fullAttendance
  }
}

function reward(
  id: number,
  text: string,
  period: RewardRecord['period'],
  requireAll: boolean,
  habitIds: number[]
): RewardRecord {
  return {
    id,
    text,
    period,
    requireAll,
    habitIds,
    createdAt: '2026-12-19T00:00:00.000Z'
  }
}

describe('M3 reward wording and matching', () => {
  it('UT-REWARD-01 shows a weekly reward only when its linked habit is full', () => {
    const rewards = [reward(1, '休息一下', 'weekly', true, [1])]
    const weeklyHabit = aggregate(1, '读书', true)

    expect(evaluateRewardDisplays(rewards, [weeklyHabit], 'weekly')).toEqual([
      {
        rewardId: 1,
        period: 'weekly',
        text: '休息一下',
        habitIds: [1],
        message: '本周完成读书，休息一下吧！'
      }
    ])
    expect(evaluateRewardDisplays(rewards, [aggregate(1, '读书', false)], 'weekly')).toEqual([])
    expect(evaluateRewardDisplays(rewards, [weeklyHabit], 'monthly')).toEqual([])
  })

  it('UT-REWARD-02 builds a multi-habit monthly message and supports require_all = false', () => {
    const rewards = [
      reward(2, '吃顿好的', 'monthly', true, [2, 1]),
      reward(3, '看场电影', 'monthly', false, [2, 1])
    ]
    const bothFull = [aggregate(2, '学英语', true), aggregate(1, '读书', true)]

    expect(evaluateRewardDisplays(rewards, bothFull, 'monthly')).toEqual([
      {
        rewardId: 2,
        period: 'monthly',
        text: '吃顿好的',
        habitIds: [1, 2],
        message: '本月完成读书、学英语，吃顿好的吧！'
      },
      {
        rewardId: 3,
        period: 'monthly',
        text: '看场电影',
        habitIds: [1, 2],
        message: '本月完成读书、学英语，看场电影吧！'
      }
    ])

    const onlyReadingFull = [aggregate(2, '学英语', false), aggregate(1, '读书', true)]
    expect(evaluateRewardDisplays(rewards, onlyReadingFull, 'monthly')).toEqual([
      {
        rewardId: 3,
        period: 'monthly',
        text: '看场电影',
        habitIds: [1],
        message: '本月完成读书，看场电影吧！'
      }
    ])
  })

  it('UT-REWARD-04 skips empty or unlinked rewards and keeps partial require_all=false matches in id order', () => {
    const rewards = [
      reward(24, '全员全勤', 'monthly', true, [1, 2]),
      reward(23, '没有关联习惯', 'monthly', true, []),
      reward(22, '关联了缺失习惯', 'monthly', true, [99]),
      reward(21, '任一全勤', 'monthly', false, [2, 1]),
      reward(20, '无人全勤', 'monthly', false, [2])
    ]
    const aggregates = [aggregate(2, '学英语', false), aggregate(1, '读书', true)]

    expect(evaluateRewardDisplays(rewards, aggregates, 'monthly')).toEqual([
      {
        rewardId: 21,
        period: 'monthly',
        text: '任一全勤',
        habitIds: [1],
        message: '本月完成读书，任一全勤吧！'
      }
    ])
  })

  it('UT-REWARD-03 maps period words, deduplicates reward ids and never mixes periods', () => {
    expect(rewardPeriodWord('daily')).toBe('今天')
    expect(rewardPeriodWord('weekly')).toBe('本周')
    expect(rewardPeriodWord('monthly')).toBe('本月')
    expect(rewardPeriodWord('yearly')).toBe('今年')

    const duplicate = [
      reward(9, '去旅行', 'yearly', true, [1]),
      reward(9, '去旅行', 'yearly', true, [1]),
      reward(10, '吃蛋糕', 'yearly', true, [2]),
      reward(11, '下周奖励', 'weekly', true, [1])
    ]
    const aggregates = [aggregate(1, '读书', true), aggregate(2, '运动', false)]
    const displays = evaluateRewardDisplays(duplicate, aggregates, 'yearly')

    expect(displays.map((display) => display.rewardId)).toEqual([9])
    expect(displays[0]?.message).toBe('今年完成读书，去旅行吧！')
  })
})
