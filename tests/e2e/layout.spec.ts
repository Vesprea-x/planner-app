import type { Page } from '@playwright/test'
import { currentMonthKey, todayKey } from '../../src/shared/date'
import { expect, test } from './planner-fixture'

interface NavigationCase {
  key: string
  label: string
  pageTestId: string
  path: string
}

async function expectHash(page: Page, path: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`#${path}`)
}

async function siderWidth(page: Page): Promise<number> {
  const box = await page.locator('.app-sider').boundingBox()
  return box?.width ?? 0
}

test.describe('M1 application frame', () => {
  test('E2E-LAYOUT-01 provides a collapsible 16-entry sidebar, fixed content frame and working navigation', async ({
    planner
  }) => {
    const { page } = planner
    const today = todayKey()
    const month = currentMonthKey()
    const year = String(new Date().getFullYear())
    const navigation: NavigationCase[] = [
      { key: 'home', label: '首页日历', pageTestId: 'home-page', path: '/' },
      { key: 'habits', label: '习惯管理', pageTestId: 'habits-page', path: '/habits' },
      { key: 'day', label: '日计划', pageTestId: 'day-page', path: `/day/${today}` },
      { key: 'week', label: '周计划', pageTestId: 'week-page', path: `/week/${today}` },
      { key: 'month', label: '月计划', pageTestId: 'month-page', path: `/month/${month}` },
      { key: 'year', label: '年计划', pageTestId: 'year-page', path: `/year/${year}` },
      { key: 'matrix', label: '月度打卡表', pageTestId: 'monthly-matrix-page', path: '/matrix' },
      { key: 'books', label: '阅读记录', pageTestId: 'module-page', path: '/modules/books' },
      { key: 'movies', label: '观影记录', pageTestId: 'module-page', path: '/modules/movies' },
      { key: 'sports', label: '运动记录', pageTestId: 'module-page', path: '/modules/sports' },
      { key: 'food', label: '美食记录', pageTestId: 'module-page', path: '/modules/food' },
      { key: 'study', label: '学习记录', pageTestId: 'module-page', path: '/modules/study' },
      { key: 'travel', label: '旅行记录', pageTestId: 'module-page', path: '/modules/travel' },
      { key: 'finance', label: '财务记录', pageTestId: 'finance-page', path: '/finance' },
      { key: 'wishes', label: '心愿', pageTestId: 'wishes-page', path: '/wishes' },
      { key: 'diary', label: '日记', pageTestId: 'diary-page', path: '/diary' }
    ]

    await expect(page.getByTestId('app-title')).toHaveText('电子计划本')
    await expect(page.getByTestId('schema-version')).toHaveText('2')
    await expect(page.getByTestId('database-path')).toContainText('planner.db')

    const labelSizes = await page.evaluate(() => {
      const title = document.querySelector<HTMLElement>('.page-title')
      const bodyStyle = getComputedStyle(document.body)
      return {
        bodyFontSize: Number.parseFloat(bodyStyle.fontSize),
        bodyFontFamily: bodyStyle.fontFamily,
        titleFontSize: title ? Number.parseFloat(getComputedStyle(title).fontSize) : 0
      }
    })
    expect(labelSizes.bodyFontSize).toBe(14)
    expect(labelSizes.titleFontSize).toBeGreaterThanOrEqual(18)
    expect(labelSizes.titleFontSize).toBeLessThanOrEqual(20)
    expect(labelSizes.bodyFontFamily).toMatch(/Microsoft YaHei|PingFang SC/)

    const viewport = await page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight
    }))
    const sider = page.locator('.app-sider')
    const content = page.locator('.app-content')
    const siderBox = await sider.boundingBox()
    const contentBox = await content.boundingBox()
    expect(siderBox).not.toBeNull()
    expect(contentBox).not.toBeNull()
    if (!siderBox || !contentBox) {
      throw new Error('Layout boxes were not rendered')
    }
    expect(siderBox.x).toBe(0)
    expect(siderBox.y).toBe(0)
    expect(siderBox.height).toBeGreaterThan(600)
    expect(Math.abs(siderBox.height - contentBox.height)).toBeLessThanOrEqual(1)
    expect(contentBox.x).toBeGreaterThanOrEqual(siderBox.x + siderBox.width - 1)
    expect(contentBox.x + contentBox.width).toBeLessThanOrEqual(viewport.width + 1)
    expect(contentBox.x + contentBox.width).toBeGreaterThanOrEqual(viewport.width - 1)

    for (const item of navigation) {
      const navItem = page.getByTestId(`nav-item-${item.key}`)
      await expect(navItem).toBeVisible()
      await expect(navItem).toHaveText(item.label)
    }

    const expandedWidth = await siderWidth(page)
    const toggle = page.getByTestId('nav-collapse-toggle')
    await expect(toggle).toHaveAttribute('aria-label', '折叠导航')
    await toggle.click()
    await expect(sider).toHaveClass(/ant-layout-sider-collapsed/)
    await expect(toggle).toHaveAttribute('aria-label', '展开导航')
    await expect(page.getByTestId('schema-version')).toHaveCount(0)
    await expect.poll(() => siderWidth(page)).toBeLessThan(expandedWidth)

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-label', '折叠导航')
    await expect(page.getByTestId('schema-version')).toHaveText('2')
    await expect.poll(() => siderWidth(page)).toBe(expandedWidth)

    for (const item of navigation) {
      await page.getByTestId(`nav-item-${item.key}`).click()
      await expectHash(page, item.path)
      await expect(page.getByTestId(item.pageTestId)).toBeVisible()
      await expect(page.getByTestId('page-title')).toHaveText(item.label)
      await expect(
        page.locator('.ant-menu-item-selected').getByTestId(`nav-item-${item.key}`)
      ).toBeVisible()

      const activeSiderBox = await sider.boundingBox()
      const activeContentBox = await content.boundingBox()
      expect(activeSiderBox).not.toBeNull()
      expect(activeContentBox).not.toBeNull()
      if (activeSiderBox && activeContentBox) {
        expect(activeContentBox.x).toBeGreaterThanOrEqual(activeSiderBox.x + activeSiderBox.width - 1)
      }
    }
  })
})
