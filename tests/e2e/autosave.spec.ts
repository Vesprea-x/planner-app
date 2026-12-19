import { getDaily, openDay, reloadDay } from './daily-helpers'
import { expect, test } from './planner-fixture'

const DATE = '2026-12-19'
const OTHER_DATE = '2026-12-20'

test.describe('M2 autosave', () => {
  test('E2E-AUTOSAVE-01 debounces free notes, flushes on route switch and persists across reloads', async ({
    planner
  }) => {
    const { page } = planner
    await openDay(page, DATE)

    const input = page.getByTestId('free-notes-input')
    await input.fill('还没到自动保存时间')

    const before = await getDaily(page, DATE)
    expect(before.plan.freeNotes).toBe('')

    await expect(page.getByTestId('free-notes-save-status')).toHaveAttribute('data-status', 'saved', {
      timeout: 5_000
    })
    await expect.poll(async () => (await getDaily(page, DATE)).plan.freeNotes).toBe('还没到自动保存时间')

    await input.fill('切换页面前写下的内容')
    await openDay(page, OTHER_DATE)
    await expect(page.getByTestId('free-notes-input')).toHaveValue('')
    await expect
      .poll(async () => (await getDaily(page, DATE)).plan.freeNotes)
      .toBe('切换页面前写下的内容')

    await openDay(page, DATE)
    await expect(page.getByTestId('free-notes-input')).toHaveValue('切换页面前写下的内容')

    await reloadDay(page, DATE)
    await expect(page.getByTestId('free-notes-input')).toHaveValue('切换页面前写下的内容')
  })
})
