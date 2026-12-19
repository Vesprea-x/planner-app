import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { AttachmentService } from '../../src/main/services/attachment-service'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

const mockState = vi.hoisted(() => ({ counter: 0 }))

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>()
  return {
    ...actual,
    randomUUID: () => {
      mockState.counter += 1
      return `00000000-0000-4000-8000-${String(mockState.counter).padStart(12, '0')}`
    }
  }
})

describe('M4a attachment write rollback', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle | undefined
  let attachments: AttachmentService

  beforeEach(() => {
    mockState.counter = 0
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    attachments = new AttachmentService(handle.paths.attachments, handle.connection)
  })

  afterEach(() => {
    handle?.close()
    handle = undefined
    temp.cleanup()
  })

  it('IT-ATTACH-04 removes already-written files when a later attachment write fails', () => {
    const occupiedName = '00000000-0000-4000-8000-000000000002_second.png'
    const occupiedPath = join(handle!.paths.attachments, occupiedName)
    writeFileSync(occupiedPath, 'already here')

    expect(() =>
      attachments.importFiles({
        files: [
          { name: 'first.png', data: Uint8Array.from([1]) },
          { name: 'second.png', data: Uint8Array.from([2]) }
        ],
        existingCount: 0
      })
    ).toThrow(/附件写入失败/)

    const firstPath = join(
      handle!.paths.attachments,
      '00000000-0000-4000-8000-000000000001_first.png'
    )
    expect(existsSync(firstPath)).toBe(false)
    expect(readdirSync(handle!.paths.attachments)).toEqual([occupiedName])
  })
})
