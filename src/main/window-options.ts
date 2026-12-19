import { WINDOW_SECURITY } from '../shared/security'

export interface PlannerWindowOptions {
  width: number
  height: number
  minWidth: number
  minHeight: number
  show: boolean
  autoHideMenuBar: boolean
  backgroundColor: string
  title: string
  webPreferences: {
    preload: string
    contextIsolation: boolean
    nodeIntegration: boolean
    sandbox: boolean
    webSecurity: boolean
    webviewTag: boolean
  }
}

export function getWindowOptions(preloadPath: string): PlannerWindowOptions {
  return {
    width: 1280,
    height: 840,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#F7F7F5',
    title: '电子计划本',
    webPreferences: {
      preload: preloadPath,
      ...WINDOW_SECURITY
    }
  }
}
