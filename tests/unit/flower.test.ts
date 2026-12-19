import { describe, expect, it } from 'vitest'
import { isDailyFlowerComplete, type HabitDayState } from '../../src/shared/daily'

function states(...values: HabitDayState[]): { state: HabitDayState }[] {
  return values.map((state) => ({ state }))
}

describe('M2 daily flower rule', () => {
  it('UT-FLOWER-01 gives no flower when there are no daily habits', () => {
    expect(isDailyFlowerComplete([])).toBe(false)
  })

  it('requires every effective daily habit to be done or resting', () => {
    expect(isDailyFlowerComplete(states('done', 'done'))).toBe(true)
    expect(isDailyFlowerComplete(states('done', 'todo'))).toBe(false)
    expect(isDailyFlowerComplete(states('rest'))).toBe(true)
  })

  it('counts rest as satisfying the day, but a todo still blocks the flower', () => {
    expect(isDailyFlowerComplete(states('done', 'rest', 'done'))).toBe(true)
    expect(isDailyFlowerComplete(states('done', 'rest', 'todo'))).toBe(false)
  })
})
