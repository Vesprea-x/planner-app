// Generated from C:/Users/liuxi/.dsh/skills/e-planner-builder/references/requirements.zh.md lines 433-473.
// Contains all 16 tri-color and 24 dual-color theme schemes.

export type ThemeSchemeKind = 'tri' | 'dual'

export interface ThemeScheme {
  readonly id: string
  readonly name: string
  readonly kind: ThemeSchemeKind
  readonly primary: string
  readonly secondary: string
  readonly background?: string
}

export const THEME_SCHEMES: readonly ThemeScheme[] = [
  { id: "tri-01", name: "三色 01", kind: 'tri', primary: "#991E38", secondary: "#FF999A", background: "#FFF2CC" },
  { id: "tri-02", name: "三色 02", kind: 'tri', primary: "#3F98D7", secondary: "#FEEE98", background: "#9AE4D0" },
  { id: "tri-03", name: "三色 03", kind: 'tri', primary: "#4E2E1B", secondary: "#FFE8B2", background: "#E5F8FF" },
  { id: "tri-04", name: "三色 04", kind: 'tri', primary: "#69332C", secondary: "#F5AEBB", background: "#9CC9E9" },
  { id: "tri-05", name: "三色 05", kind: 'tri', primary: "#455D10", secondary: "#C86E3F", background: "#FFD5B1" },
  { id: "tri-06", name: "三色 06", kind: 'tri', primary: "#FE8A9A", secondary: "#81D3A8", background: "#FFF0E7" },
  { id: "tri-07", name: "三色 07", kind: 'tri', primary: "#FBDC92", secondary: "#944523", background: "#0D4D76" },
  { id: "tri-08", name: "三色 08", kind: 'tri', primary: "#F3F9F1", secondary: "#2F4941", background: "#69B0AC" },
  { id: "tri-09", name: "三色 09", kind: 'tri', primary: "#DDDAC4", secondary: "#789262", background: "#53589A" },
  { id: "tri-10", name: "三色 10", kind: 'tri', primary: "#CAB49F", secondary: "#61101C", background: "#5A3D21" },
  { id: "tri-11", name: "三色 11", kind: 'tri', primary: "#BFC9CE", secondary: "#718391", background: "#36434A" },
  { id: "tri-12", name: "三色 12", kind: 'tri', primary: "#2B5A6C", secondary: "#FCEFE8", background: "#9CA38E" },
  { id: "tri-13", name: "三色 13", kind: 'tri', primary: "#EABD9D", secondary: "#7E8283", background: "#F5E8E3" },
  { id: "tri-14", name: "三色 14", kind: 'tri', primary: "#435F87", secondary: "#E5D4C8", background: "#E36D47" },
  { id: "tri-15", name: "三色 15", kind: 'tri', primary: "#6A4E23", secondary: "#FCE2C4", background: "#EFBC83" },
  { id: "tri-16", name: "三色 16", kind: 'tri', primary: "#789262", secondary: "#2F4941", background: "#DDDAC4" },
  { id: "dual-01", name: "双色 01", kind: 'dual', primary: "#FF5E2B", secondary: "#FFF3BF" },
  { id: "dual-02", name: "双色 02", kind: 'dual', primary: "#FEA9C8", secondary: "#00A88A" },
  { id: "dual-03", name: "双色 03", kind: 'dual', primary: "#67B970", secondary: "#FCFFE7" },
  { id: "dual-04", name: "双色 04", kind: 'dual', primary: "#CBFF8F", secondary: "#FFB3DB" },
  { id: "dual-05", name: "双色 05", kind: 'dual', primary: "#90D7FE", secondary: "#EC4268" },
  { id: "dual-06", name: "双色 06", kind: 'dual', primary: "#05A4F9", secondary: "#D4FFAF" },
  { id: "dual-07", name: "双色 07", kind: 'dual', primary: "#FFD535", secondary: "#057E5A" },
  { id: "dual-08", name: "双色 08", kind: 'dual', primary: "#96C4FF", secondary: "#CBFF8F" },
  { id: "dual-09", name: "双色 09", kind: 'dual', primary: "#6D2348", secondary: "#D5D0C4" },
  { id: "dual-10", name: "双色 10", kind: 'dual', primary: "#E1B839", secondary: "#8D2F26" },
  { id: "dual-11", name: "双色 11", kind: 'dual', primary: "#A33B3A", secondary: "#D7C8A2" },
  { id: "dual-12", name: "双色 12", kind: 'dual', primary: "#B3D7ED", secondary: "#643521" },
  { id: "dual-13", name: "双色 13", kind: 'dual', primary: "#555D50", secondary: "#F4C2C3" },
  { id: "dual-14", name: "双色 14", kind: 'dual', primary: "#FF7045", secondary: "#00A9A9" },
  { id: "dual-15", name: "双色 15", kind: 'dual', primary: "#0A0C0F", secondary: "#C88FFE" },
  { id: "dual-16", name: "双色 16", kind: 'dual', primary: "#000000", secondary: "#50C4D3" },
  { id: "dual-17", name: "双色 17", kind: 'dual', primary: "#FE8B43", secondary: "#1ABFD5" },
  { id: "dual-18", name: "双色 18", kind: 'dual', primary: "#E3ADBF", secondary: "#43454A" },
  { id: "dual-19", name: "双色 19", kind: 'dual', primary: "#93B5DB", secondary: "#74070E" },
  { id: "dual-20", name: "双色 20", kind: 'dual', primary: "#E5BF67", secondary: "#4A7C4D" },
  { id: "dual-21", name: "双色 21", kind: 'dual', primary: "#7AA6C7", secondary: "#3D221C" },
  { id: "dual-22", name: "双色 22", kind: 'dual', primary: "#F16258", secondary: "#A6CF7F" },
  { id: "dual-23", name: "双色 23", kind: 'dual', primary: "#FFFFFF", secondary: "#000000" },
  { id: "dual-24", name: "双色 24", kind: 'dual', primary: "#012DA6", secondary: "#FBD53C" },
]

export const THEME_SCHEME_COUNT = THEME_SCHEMES.length
