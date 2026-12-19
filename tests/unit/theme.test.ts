import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  THEME_BASE_PALETTES,
  THEME_SCHEMES,
  THEME_SCHEME_COUNT,
  contrastRatio,
  desaturateHex,
  ensureContrast,
  invertLightness,
  isThemeBase,
  isThemeSchemeId,
  parseHexColor,
  resolveTheme,
  themeVariables
} from '../../src/shared/theme'

const BASES = ['light', 'dark'] as const

const EXPECTED_VARIABLES = [
  '--planner-background',
  '--planner-background-rgb',
  '--planner-danger',
  '--planner-danger-rgb',
  '--planner-flower',
  '--planner-flower-rgb',
  '--planner-line',
  '--planner-muted',
  '--planner-muted-rgb',
  '--planner-on-primary',
  '--planner-panel',
  '--planner-panel-rgb',
  '--planner-primary',
  '--planner-primary-rgb',
  '--planner-primary-soft',
  '--planner-primary-strong',
  '--planner-primary-strong-rgb',
  '--planner-secondary',
  '--planner-secondary-rgb',
  '--planner-secondary-soft',
  '--planner-shadow',
  '--planner-shadow-rgb',
  '--planner-text',
  '--planner-text-rgb'
].sort()

describe('M7 theme engine', () => {
  it('UT-THEME-01 loads the 16 tri-color and 24 dual-color schemes from the requirement table', () => {
    expect(THEME_SCHEME_COUNT).toBe(40)
    expect(THEME_SCHEMES).toHaveLength(40)
    expect(THEME_SCHEMES.filter((scheme) => scheme.kind === 'tri')).toHaveLength(16)
    expect(THEME_SCHEMES.filter((scheme) => scheme.kind === 'dual')).toHaveLength(24)
    expect(new Set(THEME_SCHEMES.map((scheme) => scheme.id)).size).toBe(40)

    for (const scheme of THEME_SCHEMES) {
      expect(scheme.primary).toMatch(/^#[0-9A-F]{6}$/i)
      expect(scheme.secondary).toMatch(/^#[0-9A-F]{6}$/i)
      if (scheme.kind === 'tri') {
        expect(scheme.id).toMatch(/^tri-(0[1-9]|1[0-6])$/)
        expect(scheme.background).toMatch(/^#[0-9A-F]{6}$/i)
      } else {
        expect(scheme.id).toMatch(/^dual-(0[1-9]|1[0-9]|2[0-4])$/)
        expect(scheme.background).toBeUndefined()
      }
    }

    expect(isThemeBase('light')).toBe(true)
    expect(isThemeBase('dark')).toBe(true)
    expect(isThemeBase('sepia')).toBe(false)
    expect(isThemeSchemeId('tri-01')).toBe(true)
    expect(isThemeSchemeId('dual-24')).toBe(true)
    expect(isThemeSchemeId('tri-17')).toBe(false)
  })

  it('UT-THEME-01 applies the D09 dark HSL transform and uses the selected base for scheme-less themes', () => {
    expect(THEME_BASE_PALETTES.light).toEqual({
      primary: '#5B8C85',
      secondary: '#E8B04B',
      background: '#F7F7F5',
      panel: '#FFFFFF',
      text: '#2C2C2C',
      muted: '#8A8A8A',
      flower: '#E86A6A'
    })
    expect(THEME_BASE_PALETTES.dark).toEqual({
      primary: '#4A736D',
      secondary: '#B08A3E',
      background: '#1E1E1E',
      panel: '#2A2A2A',
      text: '#E0E0E0',
      muted: '#9A9A9A',
      flower: '#E86A6A'
    })
    expect(resolveTheme('light', '')).toMatchObject({
      base: 'light',
      schemeId: '',
      primary: '#5B8C85',
      secondary: '#E8B04B',
      background: '#F7F7F5',
      isDark: false
    })
    expect(resolveTheme('dark', '')).toMatchObject({
      base: 'dark',
      schemeId: '',
      primary: '#4A736D',
      secondary: '#B08A3E',
      background: '#1E1E1E',
      isDark: true
    })

    for (const scheme of THEME_SCHEMES) {
      const light = resolveTheme('light', scheme.id)
      expect(light.primary).toBe(scheme.primary.toUpperCase())
      expect(light.secondary).toBe(scheme.secondary.toUpperCase())
      expect(light.background).toBe(
        (scheme.kind === 'tri' ? scheme.background! : THEME_BASE_PALETTES.light.background).toUpperCase()
      )

      const dark = resolveTheme('dark', scheme.id)
      expect(dark.primary).toBe(desaturateHex(scheme.primary, 0.65).toUpperCase())
      expect(dark.secondary).toBe(desaturateHex(scheme.secondary, 0.65).toUpperCase())
      if (scheme.kind === 'tri') {
        expect(dark.background).toBe(invertLightness(scheme.background!).toUpperCase())
      } else {
        expect(dark.background).toBe(THEME_BASE_PALETTES.dark.background)
      }
    }
  })

  it('UT-THEME-01 keeps body text and accent contrast readable for all base/scheme combinations', () => {
    for (const base of BASES) {
      for (const schemeId of ['', ...THEME_SCHEMES.map((scheme) => scheme.id)]) {
        const theme = resolveTheme(base, schemeId)
        expect(contrastRatio(theme.text, theme.background), `${base}/${schemeId} body text/background`).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(theme.text, theme.panel), `${base}/${schemeId} body text/panel`).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastRatio(theme.primaryStrong, theme.panel),
          `${base}/${schemeId} primaryStrong/panel`
        ).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(theme.danger, theme.panel), `${base}/${schemeId} danger/panel`).toBeGreaterThanOrEqual(4.5)
        expect(theme.panel).toBe(
          (theme.isDark ? THEME_BASE_PALETTES.dark : THEME_BASE_PALETTES.light).panel
        )
      }
    }
  })

  it('UT-THEME-01 emits every CSS variable and keeps utility conversions deterministic', () => {
    const theme = resolveTheme('dark', 'tri-07')
    const variables = themeVariables(theme)
    expect(Object.keys(variables).sort()).toEqual(EXPECTED_VARIABLES)
    expect(variables['--planner-primary-rgb']).toMatch(/^\d{1,3}, \d{1,3}, \d{1,3}$/)
    expect(variables['--planner-shadow']).toContain(`rgba(${theme.shadowRgb},`)
    expect(variables['--planner-line']).toBe(`rgba(${theme.textRgb}, 0.12)`)

    expect(parseHexColor('#abc')).toEqual({ r: 170, g: 187, b: 204 })
    expect(() => parseHexColor('not-a-color')).toThrow('无效的颜色')
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1)
    expect(contrastRatio(ensureContrast('#777777', '#FFFFFF', 4.5), '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
  })

  it('UT-THEME-02 keeps renderer stylesheet colors on theme variables outside the :root fallback block', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/renderer/src/styles.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      ''
    )
    const rootBlock = css.match(/:root\s*\{[\s\S]*?\}/)
    expect(rootBlock).not.toBeNull()

    const body = css.replace(rootBlock![0], '')
    const withoutVarWrappedColor = body.replace(/rgba?\(\s*var\([^)]*\)\s*,[^)]*\)/g, '')
    expect(withoutVarWrappedColor).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/i)
  })
})
