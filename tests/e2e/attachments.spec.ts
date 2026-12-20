import { Buffer } from 'node:buffer'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { getAttachmentFileName } from '../../src/shared/attachments'
import { expect, test } from './planner-fixture'
import { findModuleItemByTitle, getModulePage, openModule } from './module-helpers'

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII='
const PNG_BYTES = Buffer.from(PNG_BASE64, 'base64')

function attachmentsDirectory(userDataDir: string): string {
  return join(userDataDir, 'planner-data', 'attachments')
}

function storedAttachmentPath(userDataDir: string, relativePath: string): string {
  return join(attachmentsDirectory(userDataDir), getAttachmentFileName(relativePath))
}

async function addBook(
  page: Parameters<typeof openModule>[0],
  input: {
    title: string
    type: string
    date: string
    fileName: string
    mimeType: string
    data: Buffer
  }
): Promise<number> {
  await page.getByTestId('module-add').click()
  await page.getByTestId('module-title-input').fill(input.title)
  await page.getByTestId('module-field-book_type').fill(input.type)
  await page.getByTestId('module-field-finish_date').fill(input.date)
  await page.getByTestId('module-attachment-input').setInputFiles({
    name: input.fileName,
    mimeType: input.mimeType,
    buffer: input.data
  })
  await page.getByTestId('module-save').click()
  await expect(page.getByTestId('module-editor')).toHaveCount(0)
  const data = await getModulePage(page, 'books')
  return findModuleItemByTitle(data, input.title).id
}

test.describe('M4a attachments and record deletion', () => {
  test('E2E-ATTACH-01 copies an uploaded image into the attachments folder and previews it after reload', async ({
    planner
  }) => {
    const { page, userDataDir } = planner
    await openModule(page, 'books', '阅读记录')
    await page.getByTestId('module-add').click()

    await page.getByTestId('module-title-input').fill('带封面的书')
    await page.getByTestId('module-field-book_type').fill('绘本')
    await page.getByTestId('module-field-finish_date').fill('2026-12-19')
    await page.getByTestId('module-attachment-input').setInputFiles({
      name: 'cover.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES
    })
    await expect(page.getByTestId('module-attachment-pending-remove-0')).toBeVisible()
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)

    const data = await getModulePage(page, 'books')
    const item = data.items[0]!
    expect(item.photoPaths).toHaveLength(1)
    const relativePath = item.photoPaths[0]!
    expect(relativePath).toMatch(/^attachments\/[0-9a-f-]{36}_cover\.png$/)
    const absolutePath = storedAttachmentPath(userDataDir, relativePath)
    expect(existsSync(absolutePath)).toBe(true)
    expect(readFileSync(absolutePath).equals(PNG_BYTES)).toBe(true)

    await expect(page.getByTestId(`module-item-${item.id}`)).toContainText('带封面的书')
    await page.getByTestId(`module-item-${item.id}`).click()
    await expect(page.getByTestId('module-editor')).toBeVisible()
    const image = page.getByTestId('module-attachment-image-0')
    await expect(image).toBeVisible()
    await expect(image.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await expect(image).toContainText('cover.png')

    await page.reload()
    await expect(page.getByTestId('page-title')).toHaveText('阅读记录')
    await expect(page.getByTestId(`module-item-${item.id}`)).toContainText('带封面的书')
    await page.getByTestId(`module-item-${item.id}`).click()
    await expect(page.getByTestId('module-attachment-image-0')).toBeVisible()
  })

  test('E2E-ATTACH-02 rejects a disallowed file type and cleans up an uploaded file when record saving fails', async ({
    planner
  }) => {
    const { page, userDataDir } = planner
    await openModule(page, 'books', '阅读记录')
    await page.getByTestId('module-add').click()
    await page.getByTestId('module-title-input').fill('失败的记录')
    await page.getByTestId('module-field-finish_date').fill('2026-12-19')

    await page.getByTestId('module-attachment-input').setInputFiles({
      name: 'malware.exe',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from([1, 2, 3])
    })
    await expect(page.getByTestId('module-form-error')).toHaveText('不支持的附件类型：malware.exe')
    await expect(page.getByTestId('module-attachment-pending-remove-0')).toHaveCount(0)

    await page.getByTestId('module-attachment-input').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('note content')
    })
    await expect(page.getByTestId('module-attachment-pending-remove-0')).toBeVisible()
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-form-error')).toHaveText('类型不能为空')

    await expect.poll(() => readdirSync(attachmentsDirectory(userDataDir)).length).toBe(0)
    expect((await getModulePage(page, 'books')).items).toHaveLength(0)
    await page.getByTestId('module-cancel-bottom').click()
    await expect(page.getByTestId('module-list')).toBeVisible()
    await expect(page.getByTestId('module-add')).toBeVisible()
  })

  test('E2E-DELETE-01 uses the custom delete dialog and keeps or removes attachments according to the checkbox', async ({
    planner
  }) => {
    const { page, userDataDir } = planner
    await openModule(page, 'books', '阅读记录')

    const firstId = await addBook(page, {
      title: '第一本',
      type: '小说',
      date: '2026-12-19',
      fileName: 'first.png',
      mimeType: 'image/png',
      data: PNG_BYTES
    })
    const secondId = await addBook(page, {
      title: '第二本',
      type: '散文',
      date: '2026-12-20',
      fileName: 'note.txt',
      mimeType: 'text/plain',
      data: Buffer.from('note content')
    })

    const beforeDelete = await getModulePage(page, 'books')
    const first = findModuleItemByTitle(beforeDelete, '第一本')
    const second = findModuleItemByTitle(beforeDelete, '第二本')
    const firstPath = storedAttachmentPath(userDataDir, first.photoPaths[0]!)
    const secondPath = storedAttachmentPath(userDataDir, second.photoPaths[0]!)
    expect(existsSync(firstPath)).toBe(true)
    expect(existsSync(secondPath)).toBe(true)

    await page.getByTestId(`module-item-${firstId}`).click()
    await page.getByTestId('module-editor-delete').click()
    await expect(page.getByTestId('module-delete-dialog')).toBeVisible()
    await expect(page.getByTestId('module-delete-files')).not.toBeChecked()
    await page.getByTestId('module-delete-confirm').click()
    await expect(page.getByTestId('module-delete-dialog')).toHaveCount(0)
    await expect(page.getByTestId(`module-item-${firstId}`)).toHaveCount(0)
    expect(existsSync(firstPath)).toBe(true)
    expect(existsSync(secondPath)).toBe(true)

    await page.getByTestId(`module-item-${secondId}`).click()
    await page.getByTestId('module-editor-delete').click()
    await expect(page.getByTestId('module-delete-dialog')).toBeVisible()
    await page.getByTestId('module-delete-files').check()
    await page.getByTestId('module-delete-confirm').click()
    await expect(page.getByTestId('module-delete-dialog')).toHaveCount(0)
    await expect(page.getByTestId('module-list')).toBeVisible()
    await expect(page.getByTestId('module-add')).toBeVisible()
    expect(existsSync(secondPath)).toBe(false)
    expect(existsSync(firstPath)).toBe(true)
  })
})
