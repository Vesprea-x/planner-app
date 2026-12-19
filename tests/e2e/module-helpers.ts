import { expect, type Page } from '@playwright/test'
import type { PlannerApi } from '../../src/shared/ipc'
import type { ModuleItem, ModulePageData } from '../../src/shared/modules'

export async function openModule(page: Page, moduleKey: string, title: string): Promise<void> {
  await page.evaluate((value) => {
    window.location.hash = `#/modules/${value}`
  }, moduleKey)
  await expect(page.getByTestId('page-title')).toHaveText(title)
  await expect(page.getByTestId('module-add')).toBeVisible({ timeout: 30_000 })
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
