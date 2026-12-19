import { THEME_SCHEMES, type ThemeScheme } from './theme-schemes'

export { THEME_SCHEMES, THEME_SCHEME_COUNT } from './theme-schemes'
export type { ThemeScheme, ThemeSchemeKind } from './theme-schemes'

export type ThemeBase = 'light' | 'dark'

export interface ThemeSettings {
  readonly base: ThemeBase
  readonly schemeId: string
}

export interface ThemeBasePalette {
  readonly primary: string
  readonly secondary: string
  readonly background: string
  readonly panel: string
  readonly text: string
  readonly muted: string
  readonly flower: string
}

export interface ThemeBaseOption {
  readonly id: ThemeBase
  readonly label: string
  readonly palette: ThemeBasePalette
}

export const THEME_BASE_PALETTES: Readonly<Record<ThemeBase, ThemeBasePalette>> = {
  light: {
    primary: '#5B8C85',
    secondary: '#E8B04B',
    background: '#F7F7F5',
    panel: '#FFFFFF',
    text: '#2C2C2C',
    muted: '#8A8A8A',
    flower: '#E86A6A',
  },
  dark: {
    primary: '#4A736D',
    secondary: '#B08A3E',
    background: '#1E1E1E',
    panel: '#2A2A2A',
    text: '#E0E0E0',
    muted: '#9A9A9A',
    flower: '#E86A6A',
  },
}

export const THEME_BASE_OPTIONS: readonly ThemeBaseOption[] = [
  { id: 'light', label: '浅色', palette: THEME_BASE_PALETTES.light },
  { id: 'dark', label: '深色', palette: THEME_BASE_PALETTES.dark },
]

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  base: 'light',
  schemeId: '',
}

export interface ResolvedTheme {
  readonly base: ThemeBase
  readonly schemeId: string
  readonly primary: string
  readonly primaryStrong: string
  readonly secondary: string
  readonly background: string
  readonly panel: string
  readonly text: string
  readonly muted: string
  readonly flower: string
  readonly danger: string
  readonly onPrimary: string
  readonly shadowRgb: string
  readonly primaryRgb: string
  readonly primaryStrongRgb: string
  readonly secondaryRgb: string
  readonly backgroundRgb: string
  readonly panelRgb: string
  readonly textRgb: string
  readonly mutedRgb: string
  readonly flowerRgb: string
  readonly dangerRgb: string
  readonly isDark: boolean
}

export interface Rgb {
  readonly r: number
  readonly g: number
  readonly b: number
}

export interface Hsl {
  readonly h: number
  readonly s: number
  readonly l: number
}

export function isThemeBase(value: unknown): value is ThemeBase {
  return value === 'light' || value === 'dark'
}

export function isThemeSchemeId(value: unknown): value is string {
  return typeof value === 'string' && THEME_SCHEMES.some((scheme) => scheme.id === value)
}

export function getThemeScheme(schemeId: string): ThemeScheme | undefined {
  return THEME_SCHEMES.find((scheme) => scheme.id === schemeId)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function normalizeHue(hue: number): number {
  const wrapped = hue % 360
  return wrapped < 0 ? wrapped + 360 : wrapped
}

export function parseHexColor(hex: string): Rgb {
  const normalized = hex.trim()
  const short = /^#([0-9a-f]{3})$/i.exec(normalized)
  const long = /^#([0-9a-f]{6})$/i.exec(normalized)
  let digits: string | null = null
  if (long) {
    digits = long[1]
  } else if (short) {
    digits = short[1]
      .split('')
      .map((part) => part + part)
      .join('')
  }
  if (!digits) {
    throw new Error(`无效的颜色：${hex}`)
  }
  return {
    r: Number.parseInt(digits.slice(0, 2), 16),
    g: Number.parseInt(digits.slice(2, 4), 16),
    b: Number.parseInt(digits.slice(4, 6), 16),
  }
}

export function rgbToHex(rgb: Rgb): string {
  const toHex = (channel: number): string =>
    Math.round(clamp(channel, 0, 255)).toString(16).padStart(2, '0')
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase()
}

export function rgbToRgbTriplet(rgb: Rgb): string {
  return `${Math.round(clamp(rgb.r, 0, 255))}, ${Math.round(clamp(rgb.g, 0, 255))}, ${Math.round(
    clamp(rgb.b, 0, 255),
  )}`
}

export function rgbToHsl(rgb: Rgb): Hsl {
  const r = clamp(rgb.r, 0, 255) / 255
  const g = clamp(rgb.g, 0, 255) / 255
  const b = clamp(rgb.b, 0, 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) {
    return { h: 0, s: 0, l }
  }
  const delta = max - min
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let h = 0
  if (max === r) {
    h = (g - b) / delta + (g < b ? 6 : 0)
  } else if (max === g) {
    h = (b - r) / delta + 2
  } else {
    h = (r - g) / delta + 4
  }
  return { h: normalizeHue(h * 60), s, l }
}

export function hslToRgb(hsl: Hsl): Rgb {
  const h = normalizeHue(hsl.h) / 360
  const s = clamp(hsl.s, 0, 1)
  const l = clamp(hsl.l, 0, 1)
  if (s === 0) {
    const value = Math.round(l * 255)
    return { r: value, g: value, b: value }
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const channel = (t: number): number => {
    let value = t
    if (value < 0) value += 1
    if (value > 1) value -= 1
    if (value < 1 / 6) return p + (q - p) * 6 * value
    if (value < 1 / 2) return q
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6
    return p
  }
  return {
    r: Math.round(channel(h + 1 / 3) * 255),
    g: Math.round(channel(h) * 255),
    b: Math.round(channel(h - 1 / 3) * 255),
  }
}

export function hexToHsl(hex: string): Hsl {
  return rgbToHsl(parseHexColor(hex))
}

export function hslToHex(hsl: Hsl): string {
  return rgbToHex(hslToRgb(hsl))
}

export function desaturateHex(hex: string, factor: number): string {
  const hsl = hexToHsl(hex)
  return hslToHex({ ...hsl, s: clamp(hsl.s * factor, 0, 1) })
}

export function invertLightness(hex: string): string {
  const hsl = hexToHsl(hex)
  return hslToHex({ ...hsl, l: clamp(1 - hsl.l, 0, 1) })
}

export function adjustLightness(hex: string, delta: number): string {
  const hsl = hexToHsl(hex)
  return hslToHex({ ...hsl, l: clamp(hsl.l + delta, 0, 1) })
}

export function relativeLuminance(hex: string): number {
  return relativeLuminanceFromRgb(parseHexColor(hex))
}

export function relativeLuminanceFromRgb(rgb: Rgb): number {
  const linear = [rgb.r, rgb.g, rgb.b].map((channel) => {
    const value = clamp(channel, 0, 255) / 255
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
  })
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
}

export function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground)
  const second = relativeLuminance(background)
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}

/**
 * Moves a foreground color's lightness toward readable contrast against a
 * background. Used by the D09 dark-theme rules.
 */
export function ensureContrast(foreground: string, background: string, minimum = 4.5): string {
  if (contrastRatio(foreground, background) >= minimum) {
    return foreground.toUpperCase()
  }
  const fgHsl = hexToHsl(foreground)
  let best = foreground.toUpperCase()
  let bestRatio = contrastRatio(foreground, background)
  for (let step = 1; step <= 100; step += 1) {
    for (const direction of [-1, 1]) {
      const lightness = clamp(fgHsl.l + (direction * step) / 100, 0, 1)
      const candidate = hslToHex({ ...fgHsl, l: lightness })
      const ratio = contrastRatio(candidate, background)
      if (ratio > bestRatio) {
        best = candidate
        bestRatio = ratio
      }
      if (ratio >= minimum) {
        return candidate
      }
    }
  }
  return best
}

export function mixHex(first: string, second: string, firstWeight = 0.5): string {
  const a = parseHexColor(first)
  const b = parseHexColor(second)
  const weight = clamp(firstWeight, 0, 1)
  return rgbToHex({
    r: a.r * weight + b.r * (1 - weight),
    g: a.g * weight + b.g * (1 - weight),
    b: a.b * weight + b.b * (1 - weight),
  })
}

function chooseOnPrimary(primary: string): string {
  const white = contrastRatio('#FFFFFF', primary)
  const dark = contrastRatio('#1A1A1A', primary)
  return white >= dark ? '#FFFFFF' : '#1A1A1A'
}

/**
 * Resolves the effective palette for a base + scheme pair.
 *
 * D09 says the dark base desaturates scheme colors and inverts a tri-color
 * scheme's background. A scheme background can cross the light/dark midpoint,
 * so surface polarity follows the resolved background's luminance to keep
 * text readable. The selected base palette still drives the default and
 * transformation.
 */
export function resolveTheme(base: ThemeBase, schemeId: string): ResolvedTheme {
  const basePalette = THEME_BASE_PALETTES[base]
  const scheme = getThemeScheme(schemeId)
  let primary = basePalette.primary
  let secondary = basePalette.secondary
  let background = basePalette.background

  if (scheme) {
    primary = scheme.primary
    secondary = scheme.secondary
    background = scheme.background ?? basePalette.background
    if (base === 'dark') {
      primary = desaturateHex(primary, 0.65)
      secondary = desaturateHex(secondary, 0.65)
      if (scheme.kind === 'tri' && scheme.background) {
        background = invertLightness(background)
      }
    }
  }

  // Below roughly 0.175 relative luminance, even black text on the background
  // cannot reach 4.5:1, so that is the useful point to switch to a dark surface.
  const isDark = relativeLuminance(background) < 0.175
  const surfacePalette = isDark ? THEME_BASE_PALETTES.dark : THEME_BASE_PALETTES.light
  const panel = surfacePalette.panel
  let text = surfacePalette.text
  const muted = surfacePalette.muted
  const flower = surfacePalette.flower

  if (contrastRatio(text, background) < 4.5) {
    text = ensureContrast(text, background, 4.5)
  }
  if (contrastRatio(text, panel) < 4.5) {
    text = ensureContrast(text, panel, 4.5)
  }

  const primaryStrong = ensureContrast(primary, panel, 4.5)
  const dangerBase = isDark ? '#F08A8A' : '#B84A4A'
  const danger = ensureContrast(dangerBase, panel, 4.5)

  return {
    base,
    schemeId: scheme?.id ?? '',
    primary: primary.toUpperCase(),
    primaryStrong,
    secondary: secondary.toUpperCase(),
    background: background.toUpperCase(),
    panel,
    text,
    muted,
    flower,
    danger,
    onPrimary: chooseOnPrimary(primary),
    shadowRgb: isDark ? '0, 0, 0' : '54, 83, 76',
    primaryRgb: rgbToRgbTriplet(parseHexColor(primary)),
    primaryStrongRgb: rgbToRgbTriplet(parseHexColor(primaryStrong)),
    secondaryRgb: rgbToRgbTriplet(parseHexColor(secondary)),
    backgroundRgb: rgbToRgbTriplet(parseHexColor(background)),
    panelRgb: rgbToRgbTriplet(parseHexColor(panel)),
    textRgb: rgbToRgbTriplet(parseHexColor(text)),
    mutedRgb: rgbToRgbTriplet(parseHexColor(muted)),
    flowerRgb: rgbToRgbTriplet(parseHexColor(flower)),
    dangerRgb: rgbToRgbTriplet(parseHexColor(danger)),
    isDark,
  }
}

export function themeVariables(theme: ResolvedTheme): Record<string, string> {
  return {
    '--planner-primary': theme.primary,
    '--planner-primary-strong': theme.primaryStrong,
    '--planner-primary-soft': `rgba(${theme.primaryRgb}, 0.11)`,
    '--planner-primary-rgb': theme.primaryRgb,
    '--planner-primary-strong-rgb': theme.primaryStrongRgb,
    '--planner-secondary': theme.secondary,
    '--planner-secondary-soft': `rgba(${theme.secondaryRgb}, 0.12)`,
    '--planner-secondary-rgb': theme.secondaryRgb,
    '--planner-background': theme.background,
    '--planner-background-rgb': theme.backgroundRgb,
    '--planner-panel': theme.panel,
    '--planner-panel-rgb': theme.panelRgb,
    '--planner-text': theme.text,
    '--planner-text-rgb': theme.textRgb,
    '--planner-muted': theme.muted,
    '--planner-muted-rgb': theme.mutedRgb,
    '--planner-flower': theme.flower,
    '--planner-flower-rgb': theme.flowerRgb,
    '--planner-danger': theme.danger,
    '--planner-danger-rgb': theme.dangerRgb,
    '--planner-on-primary': theme.onPrimary,
    '--planner-shadow-rgb': theme.shadowRgb,
    '--planner-shadow': `0 22px 60px rgba(${theme.shadowRgb}, 0.09)`,
    '--planner-line': `rgba(${theme.textRgb}, 0.12)`,
  }
}

export function isDarkTheme(theme: Pick<ResolvedTheme, 'isDark'>): boolean {
  return theme.isDark
}
