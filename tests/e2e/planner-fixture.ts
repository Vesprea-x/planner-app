import {
  test as base,
  expect,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchPlannerApp } from './launch-planner-app'

export interface PlannerSession {
  page: Page
  userDataDir: string
  electronApp: ElectronApplication
}

export const test = base.extend<{ planner: PlannerSession }>({
  planner: async ({}, use) => {
    const userDataDir = mkdtempSync(join(tmpdir(), 'e-planner-page-'))
    let electronApp: Awaited<ReturnType<typeof launchPlannerApp>> | undefined

    try {
      electronApp = await launchPlannerApp(userDataDir)
      const page = await electronApp.firstWindow()
      await page.waitForLoadState('domcontentloaded')
      await page.getByTestId('home-page').waitFor({ state: 'visible', timeout: 30_000 })
      await use({ page, userDataDir, electronApp })
    } finally {
      if (electronApp) {
        await electronApp.close().catch(() => undefined)
      }
      rmSync(userDataDir, { recursive: true, force: true })
    }
  }
})

export { expect }
