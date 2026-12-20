import { expect, test } from './planner-fixture'
import { getModulePage, openModule } from './module-helpers'

test.describe('M4a preset record modules', () => {
  test('E2E-MODULE-01 creates, edits and reloads a reading record from compact cards', async ({
    planner
  }) => {
    const { page } = planner

    await page.getByTestId('nav-item-books').click()
    await expect(page).toHaveURL(/#\/modules\/books$/)
    await expect(page.getByTestId('page-title')).toHaveText('阅读记录')
    await expect(page.getByTestId('module-key')).toHaveText('阅读')
    await expect(page.getByTestId('module-list')).toBeVisible()
    await expect(page.getByTestId('module-empty')).toHaveCount(0)
    await expect(page.getByTestId('module-add')).toBeVisible()

    await page.getByTestId('module-add').click()
    await expect(page.getByTestId('module-editor')).toBeVisible()
    await page.getByTestId('module-title-input').fill('小王子')
    await page.getByTestId('module-field-book_type').fill('童话')
    await page.getByTestId('module-field-finish_date').fill('2026-12-19')
    await page.getByTestId('module-reflection-input').fill('重读一遍')
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)
    await expect(page.getByTestId('module-list')).toBeVisible()

    const created = await getModulePage(page, 'books')
    expect(created.items).toHaveLength(1)
    const item = created.items[0]!
    expect(item).toMatchObject({
      title: '小王子',
      recordDate: '2026-12-19',
      reflection: '重读一遍',
      extra: { book_type: '童话', finish_date: '2026-12-19' }
    })
    const card = page.getByTestId(`module-item-${item.id}`)
    await expect(card).toContainText('小王子')
    await expect(card).toContainText('2026-12-19')
    await expect(card).not.toContainText('童话')
    await expect(card).not.toContainText('重读一遍')
    await expect(page.getByTestId('module-count')).toContainText('共 1 条记录')
    await expect(page.getByTestId('module-add')).toBeVisible()

    await card.click()
    await expect(page.getByTestId('module-view')).toBeVisible()
    await expect(page.getByTestId('module-view-title')).toHaveText('小王子')
    await page.getByTestId('module-view-edit').click()
    await expect(page.getByTestId('module-editor')).toBeVisible()
    await page.getByTestId('module-title-input').fill('小王子（修订）')
    await page.getByTestId('module-field-finish_date').fill('2026-12-21')
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)
    await expect(page.getByTestId('module-view-title')).toHaveText('小王子（修订）')
    await expect
      .poll(async () => (await getModulePage(page, 'books')).items[0]?.title)
      .toBe('小王子（修订）')
    await page.getByTestId('module-view-back-bottom').click()
    await expect(page.getByTestId(`module-item-title-${item.id}`)).toHaveText('小王子（修订）')
    await expect(page.getByTestId(`module-item-${item.id}`)).toContainText('2026-12-21')

    await page.reload()
    await expect(page.getByTestId('page-title')).toHaveText('阅读记录')
    await expect(page.getByTestId(`module-item-title-${item.id}`)).toHaveText('小王子（修订）')
    await expect(page.getByTestId(`module-item-${item.id}`)).toContainText('2026-12-21')
  })

  test('E2E-MODULE-02 exposes the movie type options and respects required-field errors', async ({
    planner
  }) => {
    const { page } = planner
    await openModule(page, 'movies', '观影记录')

    await page.getByTestId('module-add').click()
    const typeSelect = page.getByTestId('module-field-watch_type')
    await expect(typeSelect.locator('option')).toHaveText([
      '请选择类型',
      '电影',
      '电视剧',
      '动画',
      '综艺'
    ])
    await typeSelect.selectOption('电视剧')
    await page.getByTestId('module-title-input').fill('漫长的季节')
    await page.getByTestId('module-field-watch_date').fill('2026-12-18')
    await page.getByTestId('module-reflection-input').fill('很好')
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)

    const created = await getModulePage(page, 'movies')
    expect(created.items).toHaveLength(1)
    const item = created.items[0]!
    expect(item.extra).toMatchObject({ watch_type: '电视剧', watch_date: '2026-12-18' })
    await page.getByTestId(`module-item-${item.id}`).click()
    await expect(page.getByTestId('module-view')).toBeVisible()
    await page.getByTestId('module-view-edit').click()
    await expect(page.getByTestId('module-field-watch_type')).toHaveValue('电视剧')
    await expect(page.getByTestId('module-field-watch_date')).toHaveValue('2026-12-18')
    await page.getByTestId('module-cancel-bottom').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)
    await expect(page.getByTestId('module-view')).toBeVisible()
    await page.getByTestId('module-view-back-bottom').click()

    await page.getByTestId('module-add').click()
    await page.getByTestId('module-title-input').fill('未选类型')
    await page.getByTestId('module-field-watch_date').fill('2026-12-19')
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-form-error')).toHaveText('类型不能为空')
    await page.getByTestId('module-cancel-bottom').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)
  })
})
