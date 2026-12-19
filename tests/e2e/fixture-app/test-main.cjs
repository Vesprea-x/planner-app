const { existsSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')
const { app } = require('electron')

const testUserData = process.env.E_PLANNER_TEST_USER_DATA
const mainEntry = join(__dirname, '..', '..', '..', 'out', 'main', 'index.js')

if (!testUserData) {
  throw new Error('E_PLANNER_TEST_USER_DATA is required for the E2E fixture')
}

if (!existsSync(mainEntry)) {
  throw new Error(`The built main entry is missing at ${mainEntry}; run npm run build first`)
}

mkdirSync(testUserData, { recursive: true })
app.setPath('userData', testUserData)

require(mainEntry)
