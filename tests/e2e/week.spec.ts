import { expect, test } from './planner-fixture'
import {
  createHabit,
  findHabitByName,
  getWeek,
  openWeek,
  setHabitStates
} from './period-helpers'

test.describe('M3 weekly view', () => {
  test('E2E-WEEK-01 presents the week as a Monday-first 7-column table and saves a plan cell', async ({
    planner
  }) => {
    const { page } = planner
    await openWeek(page, '2026-12-21')

    await expect(page.getByTestId('week-page')).toBeVisible()
    await expect(page.getByTestId('week-start')).toHaveText('2026-12-21')
    await expect(page.getByTestId('week-end')).toHaveText('2026-12-27')

    const table = page.getByTestId('week-table')
    await expect(table.locator('thead tr')).toHaveCount(1)
    await expect(table.locator('thead th')).toHaveCount(7)
    await expect(table.locator('thead .week-table-weekday')).toHaveText([
      '周一',
      '周二',
      '周三',
      '周四',
      '周五',
      '周六',
      '周日'
    ])
    await expect(table.locator('thead .week-table-date')).toHaveText([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27'
    ])
    await expect(table.locator('tbody tr')).toHaveCount(1)
    await expect(table.locator('tbody td')).toHaveCount(7)
    await expect(table.locator('tbody input')).toHaveCount(7)

    const planInput = page.getByTestId('week-plan-input-2026-12-22')
    await planInput.fill('复盘本周，确认下周最重要的小事。')
    await expect.poll(async () => {
      const data = await getWeek(page, '2026-12-21')
      return data.days.find((day) => day.date === '2026-12-22')?.planText
    }).toBe('复盘本周，确认下周最重要的小事。')
    await expect(page.getByTestId('week-plan-save-status-2026-12-22')).toHaveAttribute(
      'data-status',
      'saved'
    )

    await page.reload()
    await expect(page.getByTestId('week-plan-input-2026-12-22')).toHaveValue(
      '复盘本周，确认下周最重要的小事。'
    )
  })

  test('E2E-WEEK-02 shows equal lower halves, weekly aggregates, and a persisted week note', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨读',
      scope: ['weekly'],
      restAllowance: { daily: 0, weekly: 0, monthly: 0, yearly: 0 }
    })
    const habit = findHabitByName(created, '晨读')
    await setHabitStates(page, habit.id, ['2026-12-21', '2026-12-22', '2026-12-23'], 'done')
    await openWeek(page, '2026-12-21')

    await expect(page.getByTestId(`week-habit-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`week-todo-text-${habit.id}`)).toHaveText('本周晨读 3 天')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText('这一周 共晨读 3 天')
    await expect(page.locator('.week-todo-panel .period-habit')).toHaveCount(1)

    const todoBox = await page.getByTestId('week-todo-panel').boundingBox()
    const noteBox = await page.getByTestId('week-note-panel').boundingBox()
    expect(todoBox).not.toBeNull()
    expect(noteBox).not.toBeNull()
    if (!todoBox || !noteBox) {
      return
    }
    expect(Math.abs(todoBox.y - noteBox.y)).toBeLessThan(2)
    expect(Math.abs(todoBox.width - noteBox.width)).toBeLessThan(3)
    expect(noteBox.x).toBeGreaterThan(todoBox.x + todoBox.width - 1)

    const note = '这一周稳住了节奏，下一周继续把重要的事做完。'
    await page.getByTestId('week-note-input').fill(note)
    await expect.poll(async () => {
      const data = await getWeek(page, '2026-12-21')
      return data.note
    }).toBe(note)
    await expect(page.getByTestId('week-note-save-status')).toHaveAttribute('data-status', 'saved')

    await page.reload()
    await expect(page.getByTestId('week-note-input')).toHaveValue(note)
  })
})
