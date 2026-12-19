import { app } from 'electron'
import type { AppInfo } from '../shared/ipc'
import { resolvePlannerPaths } from './db/paths'

export function getAppInfo(): AppInfo {
  const paths = resolvePlannerPaths(app.getPath('userData'))

  return {
    name: app.getName(),
    version: app.getVersion(),
    userDataPath: paths.userData,
    plannerDataPath: paths.plannerData,
    databasePath: paths.database,
    attachmentsPath: paths.attachments,
    backupsPath: paths.backups,
    runtimeVersions: {
      electron: process.versions.electron ?? '',
      node: process.versions.node,
      chrome: process.versions.chrome ?? ''
    }
  }
}
