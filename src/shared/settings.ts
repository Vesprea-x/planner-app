export const SETTING_KEYS = {
  themeBase: 'theme.base',
  themeScheme: 'theme.scheme',
  backupDirectory: 'backup.directory',
  seedDefaultsApplied: 'seed.defaults.v1'
} as const

export const DEFAULT_SETTINGS: Readonly<Record<string, string>> = {
  [SETTING_KEYS.themeBase]: 'light',
  [SETTING_KEYS.themeScheme]: '',
  [SETTING_KEYS.backupDirectory]: ''
}
