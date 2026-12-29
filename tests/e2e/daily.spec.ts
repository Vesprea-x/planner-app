import { DAILY_STATUS_GROUPS } from '../../src/shared/daily'
import { findHabit, getDaily, openDay, reloadDay } from './daily-helpers'
import { expect, test } from './planner-fixture'

const DATE = '2026-12-19'

test.describe('M2 daily plan', () => {
  test('E2E-DAILY-01 lays out status, timeline and the two right-hand sections in the required proportions', async ({
    planner
  }) => {
    const { page } = planner
    await openDay(page, DATE)

    await expect(page.getByTestId('page-title')).toHaveText('日计划')
    await expect(page.getByTestId('daily-mini-calendar')).toBeVisible()
    await expect(page.getByTestId('daily-habit-list')).toBeVisible()
    await expect(page.getByTestId('free-notes-input')).toBeVisible()

    const viewport = await page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight
    }))
    expect(viewport.width).toBeGreaterThan(1120)

    const boxes = await page.evaluate(() => {
      interface Box {
        x: number
        y: number
        width: number
        height: number
      }
      const rect = (testId: string): Box | null => {
        const element = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
        if (!element) {
          return null
        }
        const box = element.getBoundingClientRect()
        return { x: box.x, y: box.y, width: box.width, height: box.height }
      }

      return {
        status: rect('daily-status-column'),
        timeline: rect('daily-timeline-column'),
        right: rect('daily-right-column'),
        todos: rect('daily-todos-panel'),
        notes: rect('daily-notes-panel')
      }
    })

    const { status, timeline, right, todos, notes } = boxes
    if (!status || !timeline || !right || !todos || !notes) {
      throw new Error('Daily layout boxes were not all rendered')
    }

    expect(Math.abs(status.width - timeline.width)).toBeLessThan(2)
    expect(Math.abs(status.width * 2 - right.width)).toBeLessThan(3)
    expect(status.x).toBeLessThan(timeline.x)
    expect(timeline.x + timeline.width).toBeLessThanOrEqual(right.x + 1)
    expect(Math.abs(status.y - timeline.y)).toBeLessThan(2)
    expect(Math.abs(right.y - status.y)).toBeLessThan(2)

    expect(todos.y).toBeLessThan(notes.y)
    expect(Math.abs(todos.x - notes.x)).toBeLessThan(2)
    expect(Math.abs(todos.width - notes.width)).toBeLessThan(2)
    expect(Math.abs(todos.height - notes.height)).toBeLessThan(2)
  })

  test('E2E-DAILY-02 shows a mini calendar that follows the route date', async ({ planner }) => {
    const { page } = planner
    await openDay(page, DATE)

    await expect(page.getByTestId('day-calendar-year')).toHaveAttribute('data-year', '2026')
    await expect(page.getByTestId('day-calendar-month')).toHaveAttribute('data-month', '12')
    await expect(page.getByTestId('mini-calendar-selected')).toHaveText(DATE)
    const selected = page.getByTestId(`mini-calendar-day-${DATE}`)
    await expect(selected).toHaveClass(/\bis-selected\b/)
    await expect(selected).toHaveAttribute('aria-current', 'date')
    await expect(page.locator('.mini-calendar-day.is-selected')).toHaveCount(1)

    const nextDate = '2027-01-03'
    await openDay(page, nextDate)
    await expect(page.getByTestId('day-calendar-year')).toHaveAttribute('data-year', '2027')
    await expect(page.getByTestId('day-calendar-month')).toHaveAttribute('data-month', '1')
    await expect(page.getByTestId('mini-calendar-selected')).toHaveText(nextDate)
    await expect(page.getByTestId(`mini-calendar-day-${nextDate}`)).toHaveAttribute(
      'aria-current',
      'date'
    )
    await expect(page.getByTestId('mini-calendar-day-2026-12-28')).toHaveClass(/\bis-outside\b/)
  })

  test('E2E-DAILY-03 renders five status groups of five equal options and persists selections', async ({
    planner
  }) => {
    const { page } = planner
    await openDay(page, DATE)

    await expect(page.locator('[data-testid^="status-group-"]')).toHaveCount(5)

    for (const group of DAILY_STATUS_GROUPS) {
      const options = page.locator(`[data-testid^="status-${group.key}-"]`)
      await expect(options).toHaveCount(5)

      const widths = await options.evaluateAll((elements) =>
        elements.map((element) => element.getBoundingClientRect().width)
      )
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1.5)

      const option = page.getByTestId(`status-${group.key}-${group.options[0].value}`)
      await option.click()
      await expect(option).toHaveAttribute('aria-pressed', 'true')
      await expect(option).toHaveClass(/\bis-selected\b/)
      await option.click()
      await expect(option).toHaveAttribute('aria-pressed', 'false')
      await expect(option).not.toHaveClass(/\bis-selected\b/)
    }

    for (const group of DAILY_STATUS_GROUPS) {
      const option = page.getByTestId(`status-${group.key}-${group.options[1].value}`)
      await option.click()
      await expect(option).toHaveAttribute('aria-pressed', 'true')
    }

    await expect
      .poll(async () => {
        const plan = (await getDaily(page, DATE)).plan
        return {
          weather: plan.weather,
          mood: plan.mood,
          sleep: plan.sleep,
          water: plan.water,
          toilet: plan.toilet
        }
      })
      .toEqual({ weather: 2, mood: 2, sleep: 2, water: 2, toilet: 2 })

    await reloadDay(page, DATE)
    for (const group of DAILY_STATUS_GROUPS) {
      await expect(page.getByTestId(`status-${group.key}-2`)).toHaveAttribute('aria-pressed', 'true')
    }

    await page.getByTestId('status-weather-2').click()
    await expect(page.getByTestId('status-weather-2')).toHaveAttribute('aria-pressed', 'false')
    await reloadDay(page, DATE)
    await expect(page.getByTestId('status-weather-2')).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('status-mood-2')).toHaveAttribute('aria-pressed', 'true')
  })

  test('E2E-DAILY-04 shows 24 hourly timeline inputs and persists notes', async ({ planner }) => {
    const { page } = planner
    await openDay(page, DATE)

    await expect(page.locator('[data-testid^="timeline-row-"]')).toHaveCount(24)
    await expect(page.locator('[data-testid^="timeline-input-"]')).toHaveCount(24)
    await expect(page.getByTestId('timeline-row-0')).toContainText('00:00')
    await expect(page.getByTestId('timeline-row-23')).toContainText('23:00')

    await page.getByTestId('timeline-input-9').fill('整理测试用例')
    await page.getByTestId('timeline-input-23').fill('收尾')
    await expect(page.getByTestId('timeline-save-status')).toHaveAttribute('data-status', 'saved', {
      timeout: 5_000
    })

    await expect
      .poll(async () => (await getDaily(page, DATE)).plan.timelineNotes)
      .toEqual([
        { hour: 9, text: '整理测试用例' },
        { hour: 23, text: '收尾' }
      ])

    await reloadDay(page, DATE)
    await expect(page.getByTestId('timeline-input-9')).toHaveValue('整理测试用例')
    await expect(page.getByTestId('timeline-input-23')).toHaveValue('收尾')
    await expect(page.getByTestId('timeline-input-10')).toHaveValue('')
  })

  test('E2E-DAILY-05 checks and unchecks a daily habit with persisted DB state', async ({
    planner
  }) => {
    const { page } = planner
    await openDay(page, DATE)

    const data = await getDaily(page, DATE)
    expect(data.habits.map((habit) => habit.name)).toEqual(['读书', '运动'])
    const reading = findHabit(data, '读书')

    await expect(page.locator('.habit-checkbox:checked')).toHaveCount(0)
    const checkbox = page.getByTestId(`habit-checkbox-${reading.id}`)
    const row = page.getByTestId(`habit-row-${reading.id}`)

    await checkbox.click()
    await expect(checkbox).toBeChecked()
    await expect(row).toHaveAttribute('data-state', 'done')
    await expect
      .poll(async () => (await getDaily(page, DATE)).habits.find((h) => h.id === reading.id)?.state)
      .toBe('done')

    await reloadDay(page, DATE)
    await expect(page.getByTestId(`habit-checkbox-${reading.id}`)).toBeChecked()
    await expect(page.getByTestId(`habit-row-${reading.id}`)).toHaveAttribute('data-state', 'done')

    await page.getByTestId(`habit-checkbox-${reading.id}`).click()
    await expect(page.getByTestId(`habit-checkbox-${reading.id}`)).not.toBeChecked()
    await expect(page.getByTestId(`habit-row-${reading.id}`)).toHaveAttribute('data-state', 'todo')
    await expect
      .poll(async () => (await getDaily(page, DATE)).habits.find((h) => h.id === reading.id)?.state)
      .toBe('todo')
  })

  test('E2E-DAILY-06 marks a habit as focus with a leading asterisk and persists it', async ({
    planner
  }) => {
    const { page } = planner
    await openDay(page, DATE)

    const sport = findHabit(await getDaily(page, DATE), '运动')
    const focus = page.getByTestId(`habit-focus-${sport.id}`)
    const mark = page.getByTestId(`habit-focus-mark-${sport.id}`)
    const row = page.getByTestId(`habit-row-${sport.id}`)

    await expect(focus).toHaveAttribute('aria-pressed', 'false')
    await expect(mark).toHaveCount(0)

    await focus.click()
    await expect(focus).toHaveAttribute('aria-pressed', 'true')
    await expect(focus).toContainText('★')
    await expect(mark).toHaveText('*')
    await expect(row).toHaveAttribute('data-state', 'todo')

    const persisted = await getDaily(page, DATE)
    expect(persisted.habits.find((habit) => habit.id === sport.id)?.isFocus).toBe(true)
    expect(persisted.dailyFlower).toBe(false)

    await reloadDay(page, DATE)
    await expect(page.getByTestId(`habit-focus-${sport.id}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId(`habit-focus-mark-${sport.id}`)).toHaveText('*')

    await page.getByTestId(`habit-focus-${sport.id}`).click()
    await expect(page.getByTestId(`habit-focus-${sport.id}`)).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId(`habit-focus-mark-${sport.id}`)).toHaveCount(0)
  })

  test('E2E-DAILY-07 autosaves free notes and keeps them after reload', async ({ planner }) => {
    const { page } = planner
    await openDay(page, DATE)

    const text = '把今天剩下的心情和想法写下来。\n第二行也保留。'
    const input = page.getByTestId('free-notes-input')
    await input.fill(text)
    await expect(page.getByTestId('free-notes-save-status')).toHaveAttribute('data-status', 'saved', {
      timeout: 5_000
    })

    await expect.poll(async () => (await getDaily(page, DATE)).plan.freeNotes).toBe(text)

    await reloadDay(page, DATE)
    await expect(page.getByTestId('free-notes-input')).toHaveValue(text)
  })

  test('E2E-DAILY-08 shows the date flower only when every effective daily habit is done or resting', async ({
    planner
  }) => {
    const { page } = planner
    await openDay(page, DATE)

    const data = await getDaily(page, DATE)
    const [first, second] = data.habits
    await expect(page.getByTestId('day-flower')).toHaveCount(0)
    await expect(page.locator('[data-testid^="habit-flower-"]')).toHaveCount(0)

    for (const habit of [first, second]) {
      await page.getByTestId(`habit-checkbox-${habit.id}`).click()
      await expect(page.getByTestId(`habit-checkbox-${habit.id}`)).toBeChecked()
    }

    await expect(page.getByTestId('day-flower')).toBeVisible()
    await expect(page.locator('[data-testid^="habit-flower-"]')).toHaveCount(2)

    await page.getByTestId(`habit-rest-${first.id}`).click()
    await expect(page.getByTestId(`habit-row-${first.id}`)).toHaveAttribute('data-state', 'rest')
    await expect(page.getByTestId(`habit-rest-${first.id}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId(`habit-checkbox-${first.id}`)).not.toBeChecked()
    await expect(page.getByTestId('day-flower')).toBeVisible()

    await page.getByTestId(`habit-checkbox-${second.id}`).click()
    await expect(page.getByTestId(`habit-row-${second.id}`)).toHaveAttribute('data-state', 'todo')
    await expect(page.getByTestId('day-flower')).toHaveCount(0)

    await page.getByTestId(`habit-checkbox-${second.id}`).click()
    await expect(page.getByTestId('day-flower')).toBeVisible()
  })
})
