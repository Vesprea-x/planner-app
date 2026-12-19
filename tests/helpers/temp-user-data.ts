import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export interface TempUserData {
  dir: string
  cleanup: () => void
}

export function createTempUserData(prefix = 'e-planner-test-'): TempUserData {
  const dir = mkdtempSync(join(tmpdir(), prefix))

  return {
    dir,
    cleanup: () => {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}
