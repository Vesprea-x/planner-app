import { expect, type Page } from '@playwright/test'
import type { PlannerApi } from '../../src/shared/ipc'
import type {
  CreateCustomModuleInput,
  CreateModuleItemInput,
  ModuleDefinition,
  ModuleItem,
  ModulePageData
} from '../../src/shared/modules'

export async function openModule(page: Page, moduleKey: string, title: string): Promise<void> {
  await page.evaluate((value) => {
    window.location.hash = `#/modules/${value}`
  }, moduleKey)
  await expect(page.getByTestId('page-title')).toHaveText(title)
  await expect(page.getByTestId('module-add')).toBeVisible({ timeout: 30_000 })
}

export async function getModuleDefinitions(page: Page): Promise<ModuleDefinition[]> {
  return page.evaluate(async () => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.modules.getDefinitions()
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  })
}

export async function notifyModulesChanged(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.dispatchEvent(new Event('planner:modules-changed'))
  })
}

export async function createCustomModule(
  page: Page,
  input: CreateCustomModuleInput
): Promise<ModuleDefinition> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.modules.createCustomModule(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    const created = result.data.find(
      (module) => module.kind === 'custom' && module.name === value.name
    )
    if (!created) {
      throw new Error(`Custom module not found: ${value.name}`)
    }
    return created
  }, input)
}

export async function createModuleItem(
  page: Page,
  input: CreateModuleItemInput
): Promise<ModuleItem> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.modules.createItem(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    const item = result.data.items.find((candidate) => candidate.title === value.title)
    if (!item) {
      throw new Error(`Module item not found: ${value.title}`)
    }
    return item
  }, input)
}

export async function importAttachment(
  page: Page,
  fileName: string,
  bytes: Uint8Array
): Promise<string> {
  return page.evaluate(
    async (value) => {
      const planner = (window as unknown as { planner: PlannerApi }).planner
      const result = await planner.attachments.importFiles({
        files: [{ name: value.fileName, data: Uint8Array.from(value.bytes) }],
        existingCount: 0
      })
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      const [imported] = result.data.paths
      if (!imported) {
        throw new Error('Attachment was not imported')
      }
      return imported
    },
    { fileName, bytes: Array.from(bytes) }
  )
}

export async function getModulePage(page: Page, moduleKey: string): Promise<ModulePageData> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.modules.getPage(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, moduleKey)
}

export function findModuleItemByTitle(
  data: ModulePageData,
  title: string
): ModuleItem {
  const item = data.items.find((candidate) => candidate.title === title)
  if (!item) {
    throw new Error(`Module item not found: ${title}`)
  }
  return item
}
