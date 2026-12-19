import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createDebouncedSaver,
  type DebouncedSaveStatus
} from '../../src/shared/autosave'

afterEach(() => {
  vi.useRealTimers()
})

describe('M2 debounced autosave', () => {
  it('UT-AUTOSAVE-01 coalesces rapid edits and saves only the latest after 800ms', async () => {
    vi.useFakeTimers()
    const save = vi.fn(async (_value: string) => undefined)
    const saver = createDebouncedSaver<string>({ delayMs: 800, save })

    saver.schedule('first')
    await vi.advanceTimersByTimeAsync(300)
    saver.schedule('second')
    await vi.advanceTimersByTimeAsync(799)

    expect(save).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('second')
  })

  it('flush saves immediately and clears the pending timer', async () => {
    vi.useFakeTimers()
    const save = vi.fn(async (_value: string) => undefined)
    const statuses: DebouncedSaveStatus[] = []
    const saver = createDebouncedSaver<string>({
      delayMs: 800,
      save,
      onStatus: (status) => statuses.push(status)
    })

    saver.schedule('draft')
    await saver.flush()

    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('draft')
    expect(statuses).toEqual(['pending', 'saving', 'saved'])

    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('serializes in-flight saves and then persists the latest pending value', async () => {
    vi.useFakeTimers()
    let releaseFirst!: () => void
    const first = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const saved: string[] = []
    const save = vi.fn((value: string) => {
      saved.push(value)
      return saved.length === 1 ? first : Promise.resolve()
    })
    const saver = createDebouncedSaver<string>({ delayMs: 800, save })

    saver.schedule('first')
    await vi.advanceTimersByTimeAsync(800)
    expect(save).toHaveBeenCalledTimes(1)
    expect(saved).toEqual(['first'])

    saver.schedule('second')
    const flushed = saver.flush()
    expect(save).toHaveBeenCalledTimes(1)

    releaseFirst()
    await flushed
    expect(saved).toEqual(['first', 'second'])
  })

  it('reports a failed save and retries the same pending value on the next flush', async () => {
    const calls: string[] = []
    const save = vi.fn(async (value: string) => {
      calls.push(value)
      if (calls.length === 1) {
        throw new Error('disk full')
      }
    })
    const statuses: DebouncedSaveStatus[] = []
    const saver = createDebouncedSaver<string>({
      delayMs: 800,
      save,
      onStatus: (status) => statuses.push(status)
    })

    saver.schedule('retry me')
    await expect(saver.flush()).rejects.toThrow('disk full')
    expect(statuses).toContain('error')

    await saver.flush()
    expect(calls).toEqual(['retry me', 'retry me'])
    expect(statuses.at(-1)).toBe('saved')
  })

  it('dispose flushes the pending value and ignores later schedules', async () => {
    vi.useFakeTimers()
    const save = vi.fn(async (_value: string) => undefined)
    const saver = createDebouncedSaver<string>({ delayMs: 800, save })

    saver.schedule('last')
    await saver.dispose()
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('last')

    saver.schedule('ignored')
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('last')
  })
})
