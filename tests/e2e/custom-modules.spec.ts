import { Buffer } from 'node:buffer'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { getAttachmentFileName } from '../../src/shared/attachments'
import type { PlannerApi } from '../../src/shared/ipc'
import type { ModuleDefinition, ModuleItem } from '../../src/shared/modules'
import { expect, test } from './planner-fixture'
import {
  createCustomModule,
  createModuleItem,
  findModuleItemByTitle,
  getModuleDefinitions,
  getModulePage,
  importAttachment,
  notifyModulesChanged
} from './module-helpers'
import { openSettings } from './period-helpers'

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII='
const PNG_BYTES = Buffer.from(PNG_BASE64, 'base64')

function storedAttachmentPath(userDataDir: string, relativePath: string): string {
  return join(userDataDir, 'planner-data', 'attachments', getAttachmentFileName(relativePath))
}

async function setCustomField(
  page: Page,
  index: number,
  label: string,
  type?: 'text' | 'textarea' | 'number' | 'date',
  required = false
): Promise<void> {
  await page.getByTestId(`custom-module-field-label-${index}`).fill(label)
  if (type) {
    await page.getByTestId(`custom-module-field-type-${index}`).selectOption(type)
  }
  if (required) {
    await page.getByTestId(`custom-module-field-required-${index}`).check()
  }
}

async function createRecordWithAttachment(
  page: Page,
  module: ModuleDefinition,
  input: { title: string; recordDate: string; fileName: string; bytes: Uint8Array }
): Promise<{ item: ModuleItem; path: string }> {
  const path = await importAttachment(page, input.fileName, input.bytes)
  const item = await createModuleItem(page, {
    moduleKey: module.key,
    title: input.title,
    recordDate: input.recordDate,
    extra: {},
    photoPaths: [path]
  })
  return { item, path }
}

test.describe('M4c custom modules and module deletion', () => {
  test('E2E-CUSTOM-01 creates a custom module from Preferences with all supported custom field types', async ({
    planner
  }) => {
    const { page } = planner
    await openSettings(page)

    await page.getByTestId('custom-module-add').click()
    await expect(page.getByTestId('custom-module-modal')).toBeVisible()
    await page.getByTestId('custom-module-name-input').fill('咖啡手记')
    await expect(page.getByTestId('custom-module-field-type-0').locator('option')).toHaveText([
      '单行文本',
      '多行文本',
      '数字',
      '日期'
    ])
    await setCustomField(page, 0, '产地', 'text', true)

    await page.getByTestId('custom-module-add-field').click()
    await setCustomField(page, 1, '评分', 'number')
    await page.getByTestId('custom-module-add-field').click()
    await setCustomField(page, 2, '烘焙日期', 'date')
    await page.getByTestId('custom-module-add-field').click()
    await setCustomField(page, 3, '风味', 'textarea')

    await page.getByTestId('custom-module-save').click()
    await expect(page.getByTestId('custom-module-modal')).toHaveCount(0)
    await expect
      .poll(async () => (await getModuleDefinitions(page)).some((module) => module.name === '咖啡手记'))
      .toBe(true)

    const definitions = await getModuleDefinitions(page)
    const created = definitions.find((module) => module.name === '咖啡手记')
    expect(created).toBeDefined()
    expect(created?.kind).toBe('custom')
    expect(created?.key).toMatch(/^custom-[0-9a-f-]{36}$/)
    expect(created?.fields.map((field) => ({ ...field }))).toEqual([
      { key: 'field_1', label: '产地', type: 'text', required: true },
      { key: 'field_2', label: '评分', type: 'number', required: false },
      { key: 'field_3', label: '烘焙日期', type: 'date', required: false },
      { key: 'field_4', label: '风味', type: 'textarea', required: false }
    ])
    await expect(page.getByTestId(`module-settings-row-${created?.key}`)).toBeVisible()
    await expect(page.getByTestId(`module-settings-description-${created?.key}`)).toContainText(
      '把关于咖啡手记的片段，慢慢收进自己的时间线。'
    )
    await expect(page.getByTestId(`nav-item-${created?.key}`)).toHaveText('咖啡手记记录')
  })

  test('E2E-CUSTOM-02 adds a custom module to navigation and supports record CRUD with attachments', async ({
    planner
  }) => {
    const { page, userDataDir } = planner
    const module = await createCustomModule(page, {
      name: '咖啡手记',
      fields: [
        { label: '产地', type: 'text', required: true },
        { label: '评分', type: 'number', required: false }
      ]
    })
    await notifyModulesChanged(page)
    await expect(page.getByTestId(`nav-item-${module.key}`)).toHaveText('咖啡手记记录')

    await page.getByTestId(`nav-item-${module.key}`).click()
    await expect(page).toHaveURL(new RegExp(`#\\/modules\\/${module.key}$`))
    await expect(page.getByTestId('page-title')).toHaveText('咖啡手记记录')
    await expect(page.getByTestId('module-list')).toBeVisible()
    await expect(page.getByTestId('module-add')).toBeVisible()

    await page.getByTestId('module-add').click()
    await page.getByTestId('module-title-input').fill('耶加雪菲')
    await page.getByTestId('module-record-date').fill('2026-12-19')
    await page.getByTestId('module-field-field_1').fill('埃塞俄比亚')
    await page.getByTestId('module-field-field_2').fill('9.2')
    await page.getByTestId('module-reflection-input').fill('花香明显。')
    await page.getByTestId('module-attachment-input').setInputFiles({
      name: 'cup.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES
    })
    await expect(page.getByTestId('module-attachment-pending-remove-0')).toBeVisible()
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)

    let data = await getModulePage(page, module.key)
    const item = findModuleItemByTitle(data, '耶加雪菲')
    expect(item.recordDate).toBe('2026-12-19')
    expect(item.extra).toEqual({ field_1: '埃塞俄比亚', field_2: 9.2 })
    expect(item.photoPaths).toHaveLength(1)
    const attachmentPath = storedAttachmentPath(userDataDir, item.photoPaths[0]!)
    expect(existsSync(attachmentPath)).toBe(true)
    expect(readFileSync(attachmentPath).equals(PNG_BYTES)).toBe(true)

    await expect(page.getByTestId(`module-item-${item.id}`)).toContainText('耶加雪菲')
    await page.getByTestId(`module-item-${item.id}`).click()
    await expect(page.getByTestId('module-view')).toBeVisible()
    const image = page.getByTestId('module-attachment-image-0')
    await expect(image).toBeVisible()
    await expect(image.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)

    await page.reload()
    await expect(page.getByTestId('page-title')).toHaveText('咖啡手记记录')
    await expect(page.getByTestId(`module-item-${item.id}`)).toContainText('耶加雪菲')
    await page.getByTestId(`module-item-${item.id}`).click()
    await expect(page.getByTestId('module-view')).toBeVisible()
    await expect(page.getByTestId('module-attachment-image-0')).toBeVisible()
    await page.getByTestId('module-view-edit').click()

    await page.getByTestId('module-title-input').fill('耶加雪菲 花魁')
    await page.getByTestId('module-field-field_1').fill('埃塞俄比亚 古吉')
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)
    await expect(page.getByTestId('module-view-title')).toHaveText('耶加雪菲 花魁')
    await page.getByTestId('module-view-back-bottom').click()
    await expect(page.getByTestId(`module-item-${item.id}`)).toContainText('耶加雪菲 花魁')

    data = await getModulePage(page, module.key)
    const edited = findModuleItemByTitle(data, '耶加雪菲 花魁')
    expect(edited.extra).toEqual({ field_1: '埃塞俄比亚 古吉', field_2: 9.2 })
    expect(edited.photoPaths).toEqual(item.photoPaths)

    await page.getByTestId(`module-item-${item.id}`).click()
    await page.getByTestId('module-view-delete').click()
    await expect(page.getByTestId('module-delete-dialog')).toBeVisible()
    await expect(page.getByTestId('module-delete-files')).not.toBeChecked()
    await page.getByTestId('module-delete-files').check()
    await page.getByTestId('module-delete-confirm').click()
    await expect(page.getByTestId('module-delete-dialog')).toHaveCount(0)
    await expect(page.getByTestId('module-list')).toBeVisible()
    await expect(page.getByTestId('module-add')).toBeVisible()
    await expect.poll(() => existsSync(attachmentPath)).toBe(false)
    expect((await getModulePage(page, module.key)).items).toHaveLength(0)
  })

  test('E2E-CUSTOM-03 deletes custom modules with a custom confirmation and keeps or removes attachments', async ({
    planner
  }) => {
    const { page, userDataDir } = planner
    const coffee = await createCustomModule(page, { name: '咖啡手记', fields: [] })
    const plants = await createCustomModule(page, {
      name: '植物志',
      fields: [{ label: '品种', type: 'text', required: false }]
    })
    const coffeeRecord = await createRecordWithAttachment(page, coffee, {
      title: '拿铁',
      recordDate: '2026-12-19',
      fileName: 'latte.png',
      bytes: PNG_BYTES
    })
    const plantRecord = await createRecordWithAttachment(page, plants, {
      title: '龟背竹',
      recordDate: '2026-12-20',
      fileName: 'plant.txt',
      bytes: Buffer.from('plant note')
    })
    const coffeePath = storedAttachmentPath(userDataDir, coffeeRecord.path)
    const plantPath = storedAttachmentPath(userDataDir, plantRecord.path)
    expect(existsSync(coffeePath)).toBe(true)
    expect(existsSync(plantPath)).toBe(true)

    await notifyModulesChanged(page)
    await openSettings(page)
    await expect(page.getByTestId(`module-settings-row-${coffee.key}`)).toBeVisible()
    await expect(page.getByTestId(`module-settings-row-${plants.key}`)).toBeVisible()
    await expect(page.getByTestId('nav-item-books')).toBeVisible()
    await expect(page.getByTestId(`nav-item-${coffee.key}`)).toBeVisible()
    await expect(page.getByTestId(`nav-item-${plants.key}`)).toBeVisible()

    await page.getByTestId(`module-settings-delete-${coffee.key}`).click()
    await expect(page.getByTestId('custom-module-delete-dialog')).toBeVisible()
    await expect(page.getByTestId('custom-module-delete-files')).not.toBeChecked()
    await page.getByTestId('custom-module-delete-confirm').click()
    await expect(page.getByTestId('custom-module-delete-dialog')).toHaveCount(0)
    await expect(page.getByTestId(`module-settings-row-${coffee.key}`)).toHaveCount(0)
    await expect(page.getByTestId(`nav-item-${coffee.key}`)).toHaveCount(0)
    expect(existsSync(coffeePath)).toBe(true)

    await page.getByTestId(`module-settings-delete-${plants.key}`).click()
    await expect(page.getByTestId('custom-module-delete-dialog')).toBeVisible()
    await expect(page.getByTestId('custom-module-delete-files')).not.toBeChecked()
    await page.getByTestId('custom-module-delete-files').check()
    await page.getByTestId('custom-module-delete-confirm').click()
    await expect(page.getByTestId('custom-module-delete-dialog')).toHaveCount(0)
    await expect(page.getByTestId(`module-settings-row-${plants.key}`)).toHaveCount(0)
    await expect(page.getByTestId(`nav-item-${plants.key}`)).toHaveCount(0)
    expect(existsSync(plantPath)).toBe(false)
    expect(existsSync(coffeePath)).toBe(true)

    const after = await getModuleDefinitions(page)
    expect(after.some((module) => module.key === coffee.key)).toBe(false)
    expect(after.some((module) => module.key === plants.key)).toBe(false)

    await page.getByTestId('module-settings-delete-books').click()
    await expect(page.getByTestId('custom-module-delete-dialog')).toBeVisible()
    await page.getByTestId('custom-module-delete-confirm').click()
    await expect(page.getByTestId('custom-module-delete-dialog')).toHaveCount(0)
    await expect(page.getByTestId('module-settings-row-books')).toHaveCount(0)
    await expect(page.getByTestId('nav-item-books')).toHaveCount(0)

    const readingAgain = await createCustomModule(page, { name: '阅读', fields: [] })
    await notifyModulesChanged(page)
    await expect(page.getByTestId(`nav-item-${readingAgain.key}`)).toHaveText('阅读记录')

    const presetDelete = await page.evaluate(async () => {
      const planner = (window as unknown as { planner: PlannerApi }).planner
      return planner.modules.deleteCustomModule({ moduleKey: 'movies', deleteFiles: false })
    })
    expect(presetDelete.ok).toBe(true)
  })

  test('E2E-CUSTOM-04 adds a custom module through a modal and lets fields be added or removed', async ({
    planner
  }) => {
    const { page } = planner
    await openSettings(page)

    await page.getByTestId('custom-module-add').click()
    await expect(page.getByTestId('custom-module-modal')).toBeVisible()
    await page.getByTestId('custom-module-name-input').fill('宠物')
    await setCustomField(page, 0, '名字', 'text')
    await page.getByTestId('custom-module-add-field').click()
    await setCustomField(page, 1, '生日', 'date', true)
    await page.getByTestId('custom-module-add-field').click()
    await setCustomField(page, 2, '体重', 'number')
    await page.getByTestId('custom-module-field-remove-2').click()
    await expect(page.getByTestId('custom-module-field-row-2')).toHaveCount(0)
    await page.getByTestId('custom-module-field-remove-1').click()
    await expect(page.getByTestId('custom-module-field-row-1')).toHaveCount(0)
    await page.getByTestId('custom-module-add-field').click()
    await setCustomField(page, 1, '生日', 'date', true)

    await page.getByTestId('custom-module-save').click()
    await expect(page.getByTestId('custom-module-modal')).toHaveCount(0)
    await expect
      .poll(async () => (await getModuleDefinitions(page)).some((module) => module.name === '宠物'))
      .toBe(true)

    const definitions = await getModuleDefinitions(page)
    const created = definitions.find((module) => module.name === '宠物')
    expect(created?.fields.map((field) => ({ ...field }))).toEqual([
      { key: 'field_1', label: '名字', type: 'text', required: false },
      { key: 'field_2', label: '生日', type: 'date', required: true }
    ])
    await expect(page.getByTestId(`module-settings-row-${created?.key}`)).toBeVisible()
    await expect(page.getByTestId(`nav-item-${created?.key}`)).toHaveText('宠物记录')
  })
})
