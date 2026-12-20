import { chromium, expect, test, type Browser, type Page } from '@playwright/test'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import type { PlannerApi } from '../../src/shared/ipc'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

const installedExe = process.env.E_PLANNER_PACKAGED_NSIS
const portableExe = process.env.E_PLANNER_PACKAGED_PORTABLE

async function getFreePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => {
        if (port > 0) resolve(port)
        else reject(new Error('No free TCP port was returned'))
      })
    })
  })
}

async function waitForCdp(port: number, child: ChildProcess): Promise<void> {
  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`The packaged app exited before its DevTools endpoint started (exit ${child.exitCode}).`)
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (response.ok) return
    } catch {
      // The Electron window is still starting; retry until the deadline.
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Timed out waiting for the packaged DevTools endpoint on port ${port}.`)
}

function stopChild(child: ChildProcess): void {
  if (child.pid && child.exitCode === null) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  }
}

async function verifyPackagedApp(
  label: string,
  executablePath: string,
  testTimeout: number,
): Promise<void> {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), `eplanner-packaged-${label}-`))
  const port = await getFreePort()
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const child = spawn(
    executablePath,
    [`--user-data-dir=${userDataDir}`, `--remote-debugging-port=${port}`],
    { cwd: path.dirname(executablePath), env, stdio: 'ignore' },
  )

  let browser: Browser | undefined
  let page: Page | undefined
  try {
    await waitForCdp(port, child)
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
    const context = browser.contexts()[0]
    expect(context, `${label} should expose a Chromium context over CDP`).toBeTruthy()
    page = context.pages().find((candidate) => candidate.url().includes('index.html')) ?? context.pages()[0]
    expect(page, `${label} should open its planner window`).toBeTruthy()
    await page.waitForSelector('[data-testid="home-page"]', { timeout: 30000 })

    await expect(page.locator('[data-testid="schema-version"]')).toHaveText('2')
    await expect(page.locator('[data-testid="database-path"]')).toContainText(
      path.join(userDataDir, 'planner-data', 'planner.db'),
    )

    const info = await page.evaluate(async () => {
      const planner = (window as unknown as { planner: PlannerApi }).planner
      return await planner.app.getInfo()
    })
    expect(info.ok, `${label} app info should succeed`).toBe(true)
    if (!info.ok) throw new Error(info.error.message)
    expect(info.data.name).toBe('电子计划本')
    expect(info.data.version).toBe('0.1.0')
    expect(info.data.userDataPath.toLowerCase()).toBe(userDataDir.toLowerCase())
    expect(info.data.databasePath.toLowerCase()).toBe(
      path.join(userDataDir, 'planner-data', 'planner.db').toLowerCase(),
    )
    expect(info.data.runtimeVersions.electron).toBe('45.8.2')

    const status = await page.evaluate(async () => {
      const planner = (window as unknown as { planner: PlannerApi }).planner
      return await planner.database.getStatus()
    })
    expect(status.ok).toBe(true)
    if (!status.ok) throw new Error(status.error.message)
    expect(status.data.schemaVersion).toBe(2)
    expect(status.data.journalMode.toLowerCase()).toBe('wal')
    expect(status.data.foreignKeysEnabled).toBe(true)
    expect(status.data.tables).toEqual(expect.arrayContaining([
      'daily_plans', 'diary_entries', 'finance', 'habit_logs', 'habit_period_checks', 'habits',
      'module_defs', 'module_items', 'plan_items', 'schema_version', 'settings', 'wishes', 'yearly_goals',
    ]))

    const overview = await page.evaluate(async () => {
      const planner = (window as unknown as { planner: PlannerApi }).planner
      return await planner.habits.getOverview()
    })
    expect(overview.ok).toBe(true)
    if (!overview.ok) throw new Error(overview.error.message)
    expect(overview.data.habits.map((habit) => habit.name)).toEqual(['读书', '运动', '喝水'])

    const backupsPath = path.join(userDataDir, 'planner-data', 'backups')
    await expect.poll(
      () => fs.existsSync(backupsPath)
        && fs.readdirSync(backupsPath).some((name) => /^planner-\d{8}\.db$/.test(name)),
      { timeout: Math.min(testTimeout, 20000), intervals: [500] },
    ).toBe(true)
    expect(fs.existsSync(path.join(userDataDir, 'planner-data', 'planner.db'))).toBe(true)
  } finally {
    try {
      if (browser) await browser.close()
    } catch {
      // The process is force-stopped below; a closing connection failure is not a test failure.
    }
    stopChild(child)
    await new Promise((resolve) => setTimeout(resolve, 400))
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true })
    } catch {
      // Leave a locked temporary directory for the OS to clean rather than masking the test result.
    }
  }
}

test('E2E-PACKAGED-01 installed and portable packages start, migrate, seed, backup, and use the same userData baseline', async () => {
  test.setTimeout(180000)
  test.skip(
    !installedExe || !portableExe,
    'Set E_PLANNER_PACKAGED_NSIS and E_PLANNER_PACKAGED_PORTABLE to installed/portable executable paths.',
  )
  if (!installedExe || !portableExe) return

  expect(fs.existsSync(installedExe), `installed executable missing: ${installedExe}`).toBe(true)
  expect(fs.existsSync(portableExe), `portable executable missing: ${portableExe}`).toBe(true)

  await verifyPackagedApp('nsis', installedExe, 60000)
  await verifyPackagedApp('portable', portableExe, 60000)
})
