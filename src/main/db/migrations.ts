import type Database from 'better-sqlite3'
import {
  basePlannerScope,
  effectivePlannerScopes,
  parseStoredScopes
} from '../../shared/habits'
import { defaultModuleDescription } from '../../shared/modules'
import { PLANNER_SCOPES, type PlannerScope } from '../../shared/presets'

export interface Migration {
  version: number
  name: string
  up: (db: Database.Database) => void
}

const INITIAL_SCHEMA_SQL = `
CREATE TABLE habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  scope TEXT NOT NULL,
  rest_allowance_daily INTEGER NOT NULL DEFAULT 0 CHECK (rest_allowance_daily >= 0),
  rest_allowance_weekly INTEGER NOT NULL DEFAULT 0 CHECK (rest_allowance_weekly >= 0),
  rest_allowance_monthly INTEGER NOT NULL DEFAULT 0 CHECK (rest_allowance_monthly >= 0),
  rest_allowance_yearly INTEGER NOT NULL DEFAULT 0 CHECK (rest_allowance_yearly >= 0),
  created_at TEXT NOT NULL
);

CREATE TABLE habit_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reward_text TEXT NOT NULL,
  period TEXT NOT NULL CHECK (period IN ('daily', 'weekly', 'monthly', 'yearly')),
  require_all INTEGER NOT NULL DEFAULT 1 CHECK (require_all IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE habit_reward_links (
  reward_id INTEGER NOT NULL REFERENCES habit_rewards(id) ON DELETE CASCADE,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  PRIMARY KEY (reward_id, habit_id)
);

CREATE TABLE habit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  is_rest_day INTEGER NOT NULL DEFAULT 0 CHECK (is_rest_day IN (0, 1)),
  UNIQUE (habit_id, date),
  CHECK (NOT (completed = 1 AND is_rest_day = 1))
);

CREATE TABLE habit_daily_meta (
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  is_focus INTEGER NOT NULL DEFAULT 0 CHECK (is_focus IN (0, 1)),
  PRIMARY KEY (habit_id, date)
);

CREATE TABLE daily_plans (
  date TEXT PRIMARY KEY,
  weather INTEGER NULL,
  mood INTEGER NULL,
  sleep INTEGER NULL,
  water INTEGER NULL,
  toilet INTEGER NULL,
  timeline_notes TEXT NOT NULL DEFAULT '[]',
  free_notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE period_notes (
  period TEXT NOT NULL CHECK (period IN ('week', 'month')),
  period_key TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (period, period_key)
);

CREATE TABLE weekly_plan_items (
  day_date TEXT PRIMARY KEY,
  week_start TEXT NOT NULL,
  plan_text TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE yearly_goals (
  year TEXT PRIMARY KEY,
  goals_json TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL DEFAULT ''
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE module_defs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('preset', 'custom')),
  fields_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE module_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module_id INTEGER NOT NULL REFERENCES module_defs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  record_date TEXT NOT NULL,
  extra_json TEXT NOT NULL DEFAULT '{}',
  reflection TEXT NOT NULL DEFAULT '',
  photo_paths TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE finance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('收入', '支出')),
  category TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  place TEXT NOT NULL DEFAULT '',
  record_date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  photo_paths TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE wishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT NOT NULL,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('habit', 'module', 'finance', 'manual')),
  trigger_ref TEXT NOT NULL DEFAULT '',
  trigger_condition TEXT NOT NULL DEFAULT '{}',
  achieved INTEGER NOT NULL DEFAULT 0 CHECK (achieved IN (0, 1)),
  achieved_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_habit_logs_date ON habit_logs(date);
CREATE INDEX idx_habit_logs_habit_id ON habit_logs(habit_id);
CREATE INDEX idx_finance_record_date ON finance(record_date);
CREATE INDEX idx_module_items_module_date ON module_items(module_id, record_date);
CREATE INDEX idx_module_items_record_date ON module_items(record_date);
CREATE INDEX idx_wishes_achieved ON wishes(achieved);
`

function createInitialSchema(db: Database.Database): void {
  db.exec(INITIAL_SCHEMA_SQL)
}

const PERIODIC_PLAN_SQL = `
CREATE TABLE plan_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period TEXT NOT NULL CHECK (period IN ('daily', 'weekly', 'monthly', 'yearly')),
  period_key TEXT NOT NULL,
  title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  wish_id INTEGER REFERENCES wishes(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_plan_items_period ON plan_items(period, period_key);

CREATE TABLE habit_period_checks (
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  period TEXT NOT NULL CHECK (period IN ('weekly', 'monthly', 'yearly')),
  period_key TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (habit_id, period, period_key)
);

CREATE INDEX idx_habit_period_checks_period ON habit_period_checks(period, period_key);

CREATE TABLE diary_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_date TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_diary_entries_date ON diary_entries(entry_date);
`

/**
 * The old UI auto-included smaller periods, so the checked period with the
 * largest reach is the closest record of the period the user actually chose.
 * Convert that choice to the new upward-inclusion scope, and turn the old
 * rest-allowance numbers into check-in targets (at least one).
 */
function createPeriodicPlanSchema(db: Database.Database): void {
  db.exec(PERIODIC_PLAN_SQL)

  const rows = db
    .prepare(
      `SELECT id, scope, rest_allowance_daily, rest_allowance_weekly,
              rest_allowance_monthly, rest_allowance_yearly
       FROM habits`
    )
    .all() as {
    id: number
    scope: string
    rest_allowance_daily: number
    rest_allowance_weekly: number
    rest_allowance_monthly: number
    rest_allowance_yearly: number
  }[]

  const update = db.prepare(
    `UPDATE habits
     SET scope = ?, rest_allowance_daily = ?, rest_allowance_weekly = ?,
         rest_allowance_monthly = ?, rest_allowance_yearly = ?
     WHERE id = ?`
  )

  for (const row of rows) {
    const oldScopes = parseStoredScopes(row.scope)
    let base: PlannerScope = 'daily'
    for (const scope of PLANNER_SCOPES) {
      if (oldScopes.includes(scope)) {
        base = scope
      }
    }
    const target = (value: number): number =>
      Math.max(1, Number.isFinite(value) ? Math.trunc(value) : 1)
    update.run(
      JSON.stringify(effectivePlannerScopes([base])),
      1,
      target(row.rest_allowance_weekly),
      target(row.rest_allowance_monthly),
      target(row.rest_allowance_yearly),
      row.id
    )
  }
}

function createModuleMetadataAndCoverSchema(db: Database.Database): void {
  db.exec(`
    ALTER TABLE module_defs ADD COLUMN description TEXT NOT NULL DEFAULT '';
    ALTER TABLE module_items ADD COLUMN cover_path TEXT;
    ALTER TABLE module_items ADD COLUMN cover_zoom REAL NOT NULL DEFAULT 1;
    ALTER TABLE module_items ADD COLUMN cover_offset_x REAL NOT NULL DEFAULT 0;
    ALTER TABLE module_items ADD COLUMN cover_offset_y REAL NOT NULL DEFAULT 0;
  `)

  const modules = db.prepare('SELECT id, name FROM module_defs').all() as {
    id: number
    name: string
  }[]
  const updateDescription = db.prepare('UPDATE module_defs SET description = ? WHERE id = ?')
  for (const module of modules) {
    updateDescription.run(defaultModuleDescription(module.name), module.id)
  }

  const habits = db.prepare('SELECT id, scope FROM habits').all() as {
    id: number
    scope: string
  }[]
  const updateScope = db.prepare('UPDATE habits SET scope = ? WHERE id = ?')
  for (const habit of habits) {
    updateScope.run(JSON.stringify([basePlannerScope(parseStoredScopes(habit.scope))]), habit.id)
  }
}

function createSingleHabitScopeSchema(db: Database.Database): void {
  const habits = db.prepare('SELECT id, scope FROM habits').all() as {
    id: number
    scope: string
  }[]
  const updateScope = db.prepare('UPDATE habits SET scope = ? WHERE id = ?')
  for (const habit of habits) {
    updateScope.run(JSON.stringify([basePlannerScope(parseStoredScopes(habit.scope))]), habit.id)
  }
}

/**
 * Earlier seeds created 读书 / 运动 / 喝水 in one transaction, so their
 * timestamps are identical. Remove only the seeded water habit; a water habit
 * the user created later is left untouched.
 */
function removeDefaultWaterHabit(db: Database.Database): void {
  db.prepare(
    `DELETE FROM habits
     WHERE name = '喝水'
       AND EXISTS (
         SELECT 1
         FROM habits AS sibling
         WHERE sibling.id <> habits.id
           AND sibling.name IN ('读书', '运动')
           AND sibling.created_at = habits.created_at
       )`
  ).run()
}

export const MIGRATIONS: readonly Migration[] = [
  { version: 1, name: 'initial_schema', up: createInitialSchema },
  {
    version: 2,
    name: 'periodic_plan_tasks_and_diary',
    up: createPeriodicPlanSchema
  },
  {
    version: 3,
    name: 'module_metadata_cover_images_and_base_scopes',
    up: createModuleMetadataAndCoverSchema
  },
  {
    version: 4,
    name: 'single_habit_period',
    up: createSingleHabitScopeSchema
  },
  {
    version: 5,
    name: 'remove_default_water_habit',
    up: removeDefaultWaterHabit
  }
]

export function configureConnection(db: Database.Database): void {
  db.pragma('foreign_keys = ON')
  db.pragma('journal_mode = WAL')
  db.pragma('busy_timeout = 5000')
}

export function runMigrations(
  db: Database.Database,
  migrations: readonly Migration[] = MIGRATIONS
): number[] {
  const ordered = [...migrations].sort((left, right) => left.version - right.version)
  ordered.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw new Error('Migrations must have contiguous versions starting at 1')
    }
  })

  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)'
  )

  const rows = db.prepare('SELECT version FROM schema_version ORDER BY version').all() as {
    version: number
  }[]
  const applied = new Set(rows.map((row) => row.version))
  const latestVersion = ordered.at(-1)?.version ?? 0

  if ([...applied].some((version) => version > latestVersion)) {
    throw new Error('Database schema is newer than this application')
  }

  const insertVersion = db.prepare(
    'INSERT INTO schema_version (version, applied_at) VALUES (?, ?)'
  )

  for (const migration of ordered) {
    if (applied.has(migration.version)) {
      continue
    }

    const apply = db.transaction(() => {
      migration.up(db)
      insertVersion.run(migration.version, new Date().toISOString())
    })

    apply()
    applied.add(migration.version)
  }

  return ordered.filter((migration) => applied.has(migration.version)).map((migration) => migration.version)
}
