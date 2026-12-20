import { expect, test } from './planner-fixture'
import {
  createHabit,
  findHabitByName,
  getWeek,
  openWeek,
  setHabitPeriodCount
} from './period-helpers'

test.describe('M9 weekly view', () => {
  test('E2E-WEEK-01 presents a vertical Monday-first week list with wrapping plan inputs', async ({
    planner
  }) => {
    const { page } = planner
    await openWeek(page, '2026-12-21')

    await expect(page.getByTestId('week-page')).toBeVisible()
    await expect(page.getByTestId('week-start')).toHaveText('2026-12-21')
    await expect(page.getByTestId('week-end')).toHaveText('2026-12-27')

    const list = page.getByTestId('week-table')
    expect(await list.evaluate((element) => element.tagName)).toBe('DIV')
    const rows = list.locator('.week-day-row')
    await expect(rows).toHaveCount(7)
    await expect(list.locator('.week-table-weekday')).toHaveText([
      '周一',
      '周二',
      '周三',
      '周四',
      '周五',
      '周六',
      '周日'
    ])
    await expect(list.locator('.week-table-date')).toHaveText([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27'
    ])
    await expect(list.locator('textarea.week-plan-input')).toHaveCount(7)
    await expect(list.locator('textarea.week-plan-input').first()).toHaveAttribute('rows', '2')

    const firstBox = await rows.first().boundingBox()
    const secondBox = await rows.nth(1).boundingBox()
    const lastBox = await rows.last().boundingBox()
    expect(firstBox).not.toBeNull()
    expect(secondBox).not.toBeNull()
    expect(lastBox).not.toBeNull()
    if (!firstBox || !secondBox || !lastBox) {
      return
    }
    expect(Math.abs(firstBox.x - secondBox.x)).toBeLessThan(2)
    expect(secondBox.y).toBeGreaterThan(firstBox.y + 20)
    expect(lastBox.y).toBeGreaterThan(secondBox.y + 20)

    const planInput = page.getByTestId('week-plan-input-2026-12-22')
    await planInput.fill('复盘本周，确认下周最重要的小事。\n先写下一行。')
    await expect.poll(async () => {
      const data = await getWeek(page, '2026-12-21')
      return data.days.find((day) => day.date === '2026-12-22')?.planText
    }).toBe('复盘本周，确认下周最重要的小事。\n先写下一行。')
    await expect(page.getByTestId('week-plan-save-status-2026-12-22')).toHaveAttribute(
      'data-status',
      'saved'
    )

    await page.reload()
    await expect(page.getByTestId('week-plan-input-2026-12-22')).toHaveValue(
      '复盘本周，确认下周最重要的小事。\n先写下一行。'
    )
  })

  test('E2E-WEEK-02 stacks the week to-do list above its note and counts habit check-ins', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨读',
      scope: ['weekly'],
      restAllowance: { daily: 0, weekly: 2, monthly: 0, yearly: 0 }
    })
    const habit = findHabitByName(created, '晨读')
    await setHabitPeriodCount(page, habit.id, 'weekly', '2026-12-21', 2)
    await openWeek(page, '2026-12-21')

    await expect(page.getByTestId(`week-habit-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`week-todo-text-${habit.id}`)).toHaveText('本周晨读 2 次')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '本周已记录 2 / 2 次'
    )
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toBeVisible()
    await expect(page.locator('.week-todo-panel .period-habit')).toHaveCount(4)

    const tableBox = await page.locator('.week-table-panel').boundingBox()
    const sideBox = await page.locator('.week-side').boundingBox()
    expect(tableBox).not.toBeNull()
    expect(sideBox).not.toBeNull()
    if (!tableBox || !sideBox) {
      return
    }
    expect(sideBox.x).toBeGreaterThan(tableBox.x + tableBox.width - 1)

    const todoBox = await page.getByTestId('week-todo-panel').boundingBox()
    const noteBox = await page.getByTestId('week-note-panel').boundingBox()
    expect(todoBox).not.toBeNull()
    expect(noteBox).not.toBeNull()
    if (!todoBox || !noteBox) {
      return
    }
    expect(Math.abs(todoBox.x - noteBox.x)).toBeLessThan(2)
    expect(Math.abs(todoBox.width - noteBox.width)).toBeLessThan(3)
    expect(noteBox.y).toBeGreaterThan(todoBox.y + todoBox.height - 1)

    const minus = page.getByTestId(`week-habit-minus-${habit.id}`)
    await minus.click()
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '本周已记录 1 / 2 次'
    )
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toHaveCount(0)
    await page.getByTestId(`week-habit-plus-${habit.id}`).click()
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '本周已记录 2 / 2 次'
    )
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toBeVisible()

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
