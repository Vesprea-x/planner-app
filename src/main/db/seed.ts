import type Database from 'better-sqlite3'
import { defaultModuleDescription } from '../../shared/modules'
import { DEFAULT_HABITS, PRESET_MODULES } from '../../shared/presets'
import { DEFAULT_SETTINGS, SETTING_KEYS } from '../../shared/settings'

function hasSeedMarker(db: Database.Database): boolean {
  const row = db
    .prepare('SELECT 1 AS found FROM settings WHERE key = ?')
    .get(SETTING_KEYS.seedDefaultsApplied) as { found: number } | undefined

  return row !== undefined
}

export function seedDatabase(db: Database.Database): boolean {
  if (hasSeedMarker(db)) {
    return false
  }

  const seed = db.transaction(() => {
    if (hasSeedMarker(db)) {
      return false
    }

    const now = new Date().toISOString()

    const insertModule = db.prepare(
      `INSERT OR IGNORE INTO module_defs (module_key, name, description, kind, fields_json, created_at)
       VALUES (?, ?, ?, 'preset', ?, ?)`
    )
    for (const module of PRESET_MODULES) {
      insertModule.run(
        module.key,
        module.name,
        defaultModuleDescription(module.name),
        JSON.stringify(module.fields),
        now
      )
    }

    const insertHabit = db.prepare(
      `INSERT INTO habits (
         name, scope, rest_allowance_daily, rest_allowance_weekly,
         rest_allowance_monthly, rest_allowance_yearly, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    for (const habit of DEFAULT_HABITS) {
      insertHabit.run(
        habit.name,
        JSON.stringify(habit.scope),
        habit.restAllowanceDaily,
        habit.restAllowanceWeekly,
        habit.restAllowanceMonthly,
        habit.restAllowanceYearly,
        now
      )
    }

    const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      insertSetting.run(key, value)
    }

    insertSetting.run(SETTING_KEYS.seedDefaultsApplied, 'true')
    return true
  })

  return seed()
}
