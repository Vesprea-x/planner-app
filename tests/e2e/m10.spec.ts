import { Buffer } from 'node:buffer'
import type { Page } from '@playwright/test'
import { currentMonthKey, todayKey } from '../../src/shared/date'
import { expect, test } from './planner-fixture'
import { getModuleDefinitions, getModulePage, openModule } from './module-helpers'
import {
  openHabits,
  openMonth,
  openSettings,
  openWeek,
  openYear
} from './period-helpers'

const FORBIDDEN_INTERNAL_COPY = [
  '自动保存',
  '已保存',
  '点一下就能完成打卡',
  '再点一次可取消',
  '回车或点别处保存',
  '自动包含',
  '周计划完成 1 次记为达成',
  '写一句完成后想对自己说的话',
  '最多 200 字',
  '请先在设置里创建习惯',
  '奖励由习惯管理统一维护',
  '选择基础档和配色方案',
  '每天首次打开应用时自动生成',
  '导出时会弹出保存位置选择',
  '做完可以记到心愿里',
  '不在这里打卡',
  '内置模块，不能删除',
  '按年度目标次数实时汇总',
  '只读统计',
  '默认从每日开始',
  '完整规则可点新增习惯',
  '支持 jpg',
  '不勾选时只解除附件引用',
  '这一页还是空白',
  '点一下「记一笔」开始记录',
  '保存后，记录会按日期排在列表里',
  '快速记录会先填好必要字段',
  '选择较短的周期，会自动包含更长的周期',
  '例如只检查每日',
  '打开完整表单',
  '还没有给自己定下完成后的奖励'
]

async function expectNoInternalCopy(page: Page): Promise<void> {
  await expect(page.locator('.period-loading-panel, .daily-loading-panel')).toHaveCount(0)
  const text = await page.locator('body').innerText()
  for (const phrase of FORBIDDEN_INTERNAL_COPY) {
    expect(text, `interface should not show internal copy: ${phrase}`).not.toContain(phrase)
  }
}

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII='
const PNG_BYTES = Buffer.from(PNG_BASE64, 'base64')

async function setRange(page: Page, testId: string, value: string): Promise<void> {
  await page.getByTestId(testId).evaluate((node, nextValue) => {
    const input = node as HTMLInputElement
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter?.call(input, nextValue)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, value)
}

test.describe('M10 portrait covers and module customization', () => {
  test('E2E-M10-COVER-01 keeps portrait cover frames, aligned captions and saved transforms', async ({
    planner
  }) => {
    const { page } = planner
    await openModule(page, 'books', '阅读记录')

    await page.getByTestId('module-add').click()
    await expect(page.locator('[data-testid="module-cover-preview"] .record-cover-default')).toBeVisible()
    await page.getByTestId('module-title-input').fill('活着')
    await page.getByTestId('module-field-book_type').fill('小说')
    await page.getByTestId('module-field-finish_date').fill('2026-12-20')
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)

    await page.getByTestId('module-add').click()
    await page.getByTestId('module-title-input').fill('带封面的书')
    await page.getByTestId('module-field-book_type').fill('小说')
    await page.getByTestId('module-field-finish_date').fill('2026-12-21')
    await page.getByTestId('module-cover-input').setInputFiles({
      name: 'cover.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES
    })
    await expect(page.locator('[data-testid="module-cover-preview"] .record-cover-image')).toBeVisible()
    await setRange(page, 'module-cover-zoom', '1.5')
    await setRange(page, 'module-cover-offset-x', '20')
    await setRange(page, 'module-cover-offset-y', '-15')
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)

    const data = await getModulePage(page, 'books')
    const plain = data.items.find((item) => item.title === '活着')!
    const covered = data.items.find((item) => item.title === '带封面的书')!
    expect(plain.coverPath).toBeNull()
    expect(covered).toMatchObject({
      coverPath: expect.stringMatching(/^attachments\//),
      coverZoom: 1.5,
      coverOffsetX: 20,
      coverOffsetY: -15
    })

    await expect(page.getByTestId(`module-item-${plain.id}`).locator('.record-cover-default')).toBeVisible()
    await expect(page.getByTestId(`module-item-${covered.id}`).locator('.record-cover-image')).toBeVisible()

    const layout = await page.locator('.module-record-card').evaluateAll((cards) =>
      cards.map((card) => {
        const cover = card.querySelector('.record-cover-frame')!.getBoundingClientRect()
        const caption = card.querySelector('.module-record-caption')!.getBoundingClientRect()
        const title = card.querySelector('.record-card-title')!.getBoundingClientRect()
        const date = card.querySelector('.record-card-date')!.getBoundingClientRect()
        return {
          ratio: cover.width / cover.height,
          captionTop: caption.top,
          captionCenter: caption.left + caption.width / 2,
          titleOffset: title.top - caption.top,
          dateOffset: date.top - caption.top,
          titleCenter: title.left + title.width / 2,
          dateCenter: date.left + date.width / 2,
          captionBelowCover: caption.top >= cover.bottom - 1
        }
      })
    )
    expect(layout).toHaveLength(2)
    for (const card of layout) {
      expect(card.ratio).toBeCloseTo(0.75, 2)
      expect(card.captionBelowCover).toBe(true)
      expect(Math.abs(card.titleCenter - card.captionCenter)).toBeLessThan(1)
      expect(Math.abs(card.dateCenter - card.captionCenter)).toBeLessThan(1)
    }
    expect(Math.abs(layout[0]!.captionTop - layout[1]!.captionTop)).toBeLessThan(1)
    expect(Math.abs(layout[0]!.titleOffset - layout[1]!.titleOffset)).toBeLessThan(1)
    expect(Math.abs(layout[0]!.dateOffset - layout[1]!.dateOffset)).toBeLessThan(1)

    await page.getByTestId(`module-item-${covered.id}`).click()
    await expect(page.getByTestId('module-view')).toBeVisible()
    await page.getByTestId('module-view-edit').click()
    await expect(page.getByTestId('module-cover-zoom')).toHaveValue('1.5')
    await expect(page.getByTestId('module-cover-offset-x')).toHaveValue('20')
    await expect(page.getByTestId('module-cover-offset-y')).toHaveValue('-15')
    await expect(page.locator('[data-testid="module-cover-preview"] .record-cover-image')).toHaveAttribute(
      'style',
      /scale\(1\.5\)/
    )
    await page.getByTestId('module-cancel-bottom').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)
  })

  test('E2E-M10-MODULE-01 edits preset module names and descriptions while keeping fields', async ({
    planner
  }) => {
    const { page } = planner
    await openSettings(page)

    for (const key of ['books', 'movies', 'sports', 'food', 'study', 'travel']) {
      await expect(page.getByTestId(`module-settings-row-${key}`)).toBeVisible()
      await expect(page.getByTestId(`module-settings-edit-${key}`)).toBeVisible()
      await expect(page.getByTestId(`module-settings-delete-${key}`)).toBeVisible()
    }
    await expect(page.getByTestId('module-settings-description-books')).toHaveText(
      '把关于阅读的片段，慢慢收进自己的时间线。'
    )
    const before = await getModuleDefinitions(page)
    const booksBefore = before.find((module) => module.key === 'books')!

    await page.getByTestId('module-settings-edit-books').click()
    await expect(page.getByTestId('custom-module-modal')).toBeVisible()
    await expect(page.locator('#custom-module-modal-title')).toHaveText('编辑记录模块')
    await expect(page.getByTestId('custom-module-name-input')).toHaveValue('阅读')
    await expect(page.getByTestId('custom-module-description-input')).toHaveValue(
      booksBefore.description
    )
    await expect(page.getByTestId('custom-module-fields')).toHaveCount(0)

    await page.getByTestId('custom-module-name-input').fill('阅读笔记')
    await page.getByTestId('custom-module-description-input').fill('读过的书，都收在这里。')
    await page.getByTestId('custom-module-save').click()
    await expect(page.getByTestId('custom-module-modal')).toHaveCount(0)

    await expect(page.getByTestId('module-settings-row-books')).toContainText('阅读笔记')
    await expect(page.getByTestId('module-settings-description-books')).toHaveText(
      '读过的书，都收在这里。'
    )
    const after = await getModuleDefinitions(page)
    const booksAfter = after.find((module) => module.key === 'books')!
    expect(booksAfter).toMatchObject({
      name: '阅读笔记',
      description: '读过的书，都收在这里。',
      kind: 'preset',
      fields: booksBefore.fields
    })

    await page.getByTestId('nav-item-books').click()
    await expect(page).toHaveURL(/#\/modules\/books$/)
    await expect(page.getByTestId('page-title')).toHaveText('阅读笔记记录')
    await expect(page.locator('.page-lead')).toHaveText('读过的书，都收在这里。')
  })

  test('E2E-M10-HINTS-01 keeps implementation notes and save-status copy out of the interface', async ({
    planner
  }) => {
    const { page } = planner
    const today = todayKey()

    await expectNoInternalCopy(page)

    await openHabits(page)
    await expectNoInternalCopy(page)
    await page.getByTestId('habit-add').click()
    await expect(page.getByTestId('habit-editor')).toBeVisible()
    await expectNoInternalCopy(page)
    await page.getByTestId('habit-cancel').click()

    await page.getByTestId('nav-item-day').click()
    await expect(page.getByTestId('daily-grid')).toBeVisible()
    await expectNoInternalCopy(page)

    await openWeek(page, today)
    await expectNoInternalCopy(page)

    await openMonth(page, currentMonthKey())
    await expectNoInternalCopy(page)

    await openYear(page, today.slice(0, 4))
    await expectNoInternalCopy(page)

    await openModule(page, 'books', '阅读记录')
    await expectNoInternalCopy(page)
    await page.getByTestId('module-add').click()
    await expect(page.getByTestId('module-editor')).toBeVisible()
    await expectNoInternalCopy(page)
    await page.getByTestId('module-cancel-bottom').click()

    await page.getByTestId('nav-item-finance').click()
    await expect(page.getByTestId('finance-page')).toBeVisible()
    await expectNoInternalCopy(page)

    await page.getByTestId('nav-item-wishes').click()
    await expect(page.getByTestId('wishes-page')).toBeVisible()
    await page.getByTestId('wish-add').click()
    await expect(page.getByTestId('wish-add-dialog')).toBeVisible()
    await expectNoInternalCopy(page)
    await page.getByTestId('wish-cancel').click()

    await page.getByTestId('nav-item-diary').click()
    await expect(page.getByTestId('diary-page')).toBeVisible()
    await expectNoInternalCopy(page)
    await page.getByTestId('diary-add').click()
    await expect(page.getByTestId('diary-editor')).toBeVisible()
    await expectNoInternalCopy(page)
    await page.getByTestId('diary-cancel').click()

    await page.getByTestId('nav-item-matrix').click()
    await expect(page.getByTestId('monthly-matrix-page')).toBeVisible()
    await expectNoInternalCopy(page)

    await openSettings(page)
    await expect(page.getByTestId('module-settings-list')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('theme-base-light')).toBeVisible({ timeout: 30_000 })
    await expectNoInternalCopy(page)
  })
})
