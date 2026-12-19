import { _electron as electron } from '@playwright/test'
import { resolve } from 'node:path'

const FIXTURE_APP_PATH = resolve('tests/e2e/fixture-app')

function buildChildEnv(userDataDir: string): Record<string, string> {
  const childEnv: Record<string, string> = {}

  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      childEnv[key] = value
    }
  }

  childEnv.E_PLANNER_TEST_USER_DATA = userDataDir
  // The test runner may itself be running inside Electron with this flag set.
  delete childEnv.ELECTRON_RUN_AS_NODE
  return childEnv
}

/**
 * Launches the built app with isolated user data.
 *
 * E_PLANNER_E2E_ELECTRON_PATH can point the tests at a specific Electron
 * executable (for example, a copy of the project's Electron binary outside a
 * restricted workspace). Normal runs let Playwright resolve Electron itself.
 */
export async function launchPlannerApp(userDataDir: string) {
  const executablePath = process.env.E_PLANNER_E2E_ELECTRON_PATH

  return electron.launch({
    args: [FIXTURE_APP_PATH],
    env: buildChildEnv(userDataDir),
    ...(executablePath ? { executablePath } : {})
  })
}
