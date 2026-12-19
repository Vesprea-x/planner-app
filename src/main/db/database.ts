import Database from 'better-sqlite3'
import type { DatabaseStatus } from '../../shared/ipc'
import { configureConnection, runMigrations } from './migrations'
import { ensurePlannerDirectories, resolvePlannerPaths, type PlannerPaths } from './paths'
import { seedDatabase } from './seed'

export interface PlannerDatabaseHandle {
  readonly connection: Database.Database
  readonly paths: PlannerPaths
  close: () => void
  getSchemaVersion: () => number
  getStatus: () => DatabaseStatus
}

function readSchemaVersion(db: Database.Database): number {
  const row = db
    .prepare('SELECT COALESCE(MAX(version), 0) AS version FROM schema_version')
    .get() as { version: number }

  return Number(row.version)
}

function readDatabaseStatus(db: Database.Database): DatabaseStatus {
  const tables = (
    db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .all() as { name: string }[]
  ).map((row) => row.name)

  return {
    path: db.name,
    schemaVersion: readSchemaVersion(db),
    journalMode: String(db.pragma('journal_mode', { simple: true })).toLowerCase(),
    foreignKeysEnabled: Number(db.pragma('foreign_keys', { simple: true })) === 1,
    tables
  }
}

export function openPlannerDatabase(userDataPath: string): PlannerDatabaseHandle {
  const paths = resolvePlannerPaths(userDataPath)
  ensurePlannerDirectories(paths)

  const connection = new Database(paths.database)

  try {
    configureConnection(connection)
    runMigrations(connection)
    seedDatabase(connection)
  } catch (error) {
    try {
      connection.close()
    } catch {
      // Preserve the original initialization error.
    }
    throw error
  }

  return {
    connection,
    paths,
    close: () => {
      connection.close()
    },
    getSchemaVersion: () => readSchemaVersion(connection),
    getStatus: () => readDatabaseStatus(connection)
  }
}
