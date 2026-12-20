import type { Page } from '@playwright/test'
import { expect, test } from './planner-fixture'
import { openDay } from './daily-helpers'
import { createModuleItem, openModule } from './module-helpers'
import { openHabits, openMonth, openWeek, openYear } from './period-helpers'

async function scrollContentTop(page: Page): Promise<void> {
  await page.evaluate(() => {
    const content = document.querySelector('.app-content') as HTMLElement | null
    if (content) content.scrollTop = 0
    window.scrollTo(0, 0)
  })
}

async function expectRuledTextarea(page: Page, selector: string): Promise<void> {
  const style = await page.locator(selector).evaluate((element) => {
    const computed = getComputedStyle(element)
    return {
      lineHeight: computed.lineHeight,
      backgroundSize: computed.backgroundSize,
      backgroundImage: computed.backgroundImage
    }
  })
  expect(style.lineHeight, `${selector} line height`).toBe('32px')
  expect(style.backgroundSize, `${selector} rule spacing`).toContain('100% 32px')
  expect(style.backgroundImage, `${selector} rule size`).toContain('32px')
}

test.describe('M11 viewers, compact cards and plan layout', () => {
  test('E2E-M11-CARDS-01 uses four compact columns, fits two rows and opens read-only viewers', async ({
    planner
  }) => {
    const { page } = planner
    await openModule(page, 'books', '阅读记录')
    for (let index = 1; index <= 7; index += 1) {
      await createModuleItem(page, {
        moduleKey: 'books',
        title: `书 ${index}`,
        extra: { book_type: '小说', finish_date: `2026-12-${String(index).padStart(2, '0')}` },
        reflection: '第一行读书笔记\n第二行继续'
      })
    }
    await page.reload()
    await expect(page.getByTestId('page-title')).toHaveText('阅读记录')
    await scrollContentTop(page)

    const grid = await page.evaluate(() => {
      const node = document.querySelector('.record-grid') as HTMLElement
      const cards = Array.from(document.querySelectorAll('.record-grid > .record-card')) as HTMLElement[]
      const rows = new Map<number, number>()
      for (const card of cards) {
        const y = Math.round(card.getBoundingClientRect().top)
        rows.set(y, (rows.get(y) ?? 0) + 1)
      }
      return {
        columns: getComputedStyle(node).gridTemplateColumns.split(' ').length,
        cards: cards.length,
        rows: [...rows.values()],
        viewportHeight: window.innerHeight,
        lastBottom: Math.max(...cards.map((card) => card.getBoundingClientRect().bottom)),
        captions: Array.from(document.querySelectorAll('.record-grid > .module-record-card')).map((card) => {
          const caption = card.querySelector('.module-record-caption') as HTMLElement | null
          return {
            hasCover: Boolean(card.querySelector('.record-cover-frame')),
            hasCaption: Boolean(caption),
            textAlign: caption ? getComputedStyle(caption).textAlign : null
          }
        })
      }
    })
    expect(grid.columns).toBe(4)
    expect(grid.cards).toBe(8)
    expect(grid.rows).toEqual([4, 4])
    expect(grid.lastBottom).toBeLessThanOrEqual(grid.viewportHeight)
    expect(grid.captions.every((caption) => caption.hasCover && caption.hasCaption)).toBe(true)
    expect(grid.captions.every((caption) => caption.textAlign === 'center')).toBe(true)

    const firstRecord = page.locator('.record-grid > .module-record-card').first()
    await firstRecord.click()
    await expect(page.getByTestId('module-view')).toBeVisible()
    await expect(page.getByTestId('module-view-title')).toHaveText('书 7')
    await expect(page.getByTestId('module-view-field-book_type')).toHaveText('小说')
    await expect(page.getByTestId('module-view-field-finish_date')).toHaveText('2026-12-07')
    await expect(page.getByTestId('module-view-notes-title')).toHaveText('读书笔记')
    await expect(page.getByTestId('module-view-reflection')).toContainText('第一行读书笔记')
    await expect(page.locator('[data-testid="module-view"] input, [data-testid="module-view"] textarea')).toHaveCount(0)

    const detail = await page.evaluate(() => {
      const view = document.querySelector('[data-testid="module-view"]') as HTMLElement
      const cover = view.querySelector('[data-testid="module-view-cover"]')!.getBoundingClientRect()
      const info = view.querySelector('[data-testid="module-view-info"]')!.getBoundingClientRect()
      const notes = view.querySelector('[data-testid="module-view-notes"]')!.getBoundingClientRect()
      const paper = view.querySelector('[data-testid="module-view-reflection"]') as HTMLElement
      const paperStyle = getComputedStyle(paper)
      return {
        cover,
        info,
        notesTop: notes.top,
        paperLineHeight: paperStyle.lineHeight,
        paperBackgroundSize: paperStyle.backgroundSize
      }
    })
    expect(detail.info.left).toBeGreaterThan(detail.cover.right - 0.5)
    expect(Math.abs(detail.info.top - detail.cover.top)).toBeLessThanOrEqual(2)
    expect(detail.notesTop).toBeGreaterThanOrEqual(
      Math.max(detail.cover.bottom, detail.info.bottom) - 0.5
    )
    expect(detail.paperLineHeight).toBe('32px')
    expect(detail.paperBackgroundSize).toContain('100% 32px')

    await page.getByTestId('module-view-edit').click()
    await expect(page.getByTestId('module-editor')).toBeVisible()
    await page.getByTestId('module-cancel-bottom').click()
    await expect(page.getByTestId('module-view')).toBeVisible()
    await page.getByTestId('module-view-back-bottom').click()
    await expect(page.getByTestId('module-list')).toBeVisible()

    await page.getByTestId('nav-item-diary').click()
    await page.getByTestId('diary-add').click()
    await page.getByTestId('diary-date-input').fill('2026-12-19')
    await page.getByTestId('diary-title-input').fill('第一篇日记')
    await page.getByTestId('diary-content-input').fill('第一行\n第二行\n第三行')
    await page.getByTestId('diary-save').click()
    const diaryCard = page.locator('[data-testid^="diary-card-"]').first()
    await expect(diaryCard).toBeVisible()
    await expect(diaryCard.locator('.record-cover-frame')).toHaveCount(1)
    await expect(diaryCard.locator('.module-record-caption')).toContainText('第一篇日记')
    await diaryCard.click()
    await expect(page.getByTestId('diary-view')).toBeVisible()
    await expect(page.getByTestId('diary-view-content')).toContainText('第二行')
    await expect(page.locator('[data-testid="diary-view"] input, [data-testid="diary-view"] textarea')).toHaveCount(0)
    await page.getByTestId('diary-view-back').click()
    await expect(diaryCard).toBeVisible()
  })

  test('E2E-M11-LAYOUT-01 removes old labels and aligns week/month/year layouts and habit targets', async ({
    planner
  }) => {
    const { page } = planner

    await openWeek(page, '2026-12-21')
    await scrollContentTop(page)
    await expect(page.locator('body')).not.toContainText('一周七天')
    const week = await page.evaluate(() => {
      const table = document.querySelector('.week-table-panel')!.getBoundingClientRect()
      const side = document.querySelector('.week-side')!.getBoundingClientRect()
      return { tableBottom: table.bottom, sideBottom: side.bottom, tableHeight: table.height, sideHeight: side.height }
    })
    expect(Math.abs(week.tableBottom - week.sideBottom)).toBeLessThanOrEqual(1.5)
    expect(Math.abs(week.tableHeight - week.sideHeight)).toBeLessThanOrEqual(1.5)

    await openMonth(page, '2026-12')
    await scrollContentTop(page)
    await expect(page.locator('body')).not.toContainText('这个月的日子')
    await expect(page.locator('body')).not.toContainText('小红花按日计划显示')
    const month = await page.evaluate(() => {
      const grid = document.querySelector('.month-layout')!.getBoundingClientRect()
      const calendar = document.querySelector('.month-calendar-panel')!.getBoundingClientRect()
      const todo = document.querySelector('.month-todo-panel')!.getBoundingClientRect()
      const note = document.querySelector('.month-note-panel')!.getBoundingClientRect()
      return { grid, calendar, todo, note }
    })
    expect(Math.abs(month.calendar.top - month.todo.top)).toBeLessThanOrEqual(1.5)
    expect(month.todo.left).toBeGreaterThan(month.calendar.right)
    expect(Math.abs(month.note.width - month.grid.width)).toBeLessThanOrEqual(1.5)
    expect(month.note.top).toBeGreaterThanOrEqual(Math.max(month.calendar.bottom, month.todo.bottom))

    await openYear(page, '2026')
    await scrollContentTop(page)
    await expect(page.locator('body')).not.toContainText('十二个月')
    await expect(page.locator('body')).not.toContainText('每月红花显示在对应月份')
    await expect(page.getByTestId('year-month-grid')).toHaveCSS('grid-template-columns', /^[\d.]+px$/)

    await openHabits(page)
    await page.getByTestId('habit-add').click()
    await expect(page.getByTestId('habit-editor')).toBeVisible()
    for (const scope of ['daily', 'weekly', 'monthly', 'yearly']) {
      await expect(page.getByTestId(`habit-scope-${scope}`)).toBeEnabled()
    }
    await expect(page.locator('.settings-allowance-inline')).toHaveCount(0)
    await page.getByTestId('habit-scope-weekly').check()
    await expect(page.locator('.settings-allowance-inline')).toHaveCount(1)
    await expect(page.getByTestId('habit-allowance-weekly')).toBeVisible()
    await expect(page.getByTestId('habit-allowance-monthly')).toHaveCount(0)
  })

  test('E2E-M11-RULED-01 uses one rule spacing equal to the text line height on lined areas', async ({
    planner
  }) => {
    const { page } = planner
    await openDay(page, '2026-12-20')
    await expectRuledTextarea(page, '.daily-notes-input')
    await openWeek(page, '2026-12-21')
    await expectRuledTextarea(page, '.week-note-panel .period-note-input')
    await openMonth(page, '2026-12')
    await expectRuledTextarea(page, '.month-layout .month-note-panel .period-note-input')
    await openYear(page, '2026')
    await expectRuledTextarea(page, '.year-summary-panel .period-note-input')

    await page.getByTestId('nav-item-diary').click()
    await page.getByTestId('diary-add').click()
    await page.getByTestId('diary-date-input').fill('2026-12-19')
    await page.getByTestId('diary-title-input').fill('纸上的线')
    const diaryContent = page.getByTestId('diary-content-input')
    await diaryContent.fill('第一行\n第二行\n第三行')
    const editorStyle = await diaryContent.evaluate((element) => {
      const computed = getComputedStyle(element)
      return { lineHeight: computed.lineHeight, backgroundSize: computed.backgroundSize }
    })
    expect(editorStyle.lineHeight).toBe('32px')
    expect(editorStyle.backgroundSize).toContain('100% 32px')
    await page.getByTestId('diary-save').click()
    await page.locator('[data-testid^="diary-card-"]').first().click()
    await expect(page.getByTestId('diary-view')).toBeVisible()
    const style = await page.getByTestId('diary-view-content').evaluate((element) => {
      const computed = getComputedStyle(element)
      return { lineHeight: computed.lineHeight, backgroundSize: computed.backgroundSize }
    })
    expect(style.lineHeight).toBe('32px')
    expect(style.backgroundSize).toContain('100% 32px')
  })
})
