export type DebouncedSaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

export interface DebouncedSaverOptions<T> {
  delayMs?: number
  save: (value: T) => Promise<void>
  onStatus?: (status: DebouncedSaveStatus, error?: string) => void
}

export interface DebouncedSaver<T> {
  schedule: (value: T) => void
  flush: () => Promise<void>
  dispose: () => Promise<void>
}

export function createDebouncedSaver<T>(options: DebouncedSaverOptions<T>): DebouncedSaver<T> {
  const delayMs = options.delayMs ?? 800
  let timer: ReturnType<typeof setTimeout> | null = null
  let latestValue: T | undefined
  let hasPending = false
  let disposed = false
  let chain: Promise<void> = Promise.resolve()

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const notify = (status: DebouncedSaveStatus, error?: string): void => {
    options.onStatus?.(status, error)
  }

  const persistPending = (): Promise<void> => {
    if (!hasPending) {
      return chain
    }

    const value = latestValue as T
    hasPending = false

    const task = chain.then(async () => {
      notify('saving')
      try {
        await options.save(value)
        if (!hasPending) {
          notify('saved')
        }
      } catch (error) {
        if (!hasPending) {
          latestValue = value
          hasPending = true
        }
        notify('error', error instanceof Error ? error.message : String(error))
        throw error
      }
    })

    chain = task.then(
      () => undefined,
      () => undefined
    )

    return task
  }

  return {
    schedule(value: T): void {
      if (disposed) {
        return
      }

      latestValue = value
      hasPending = true
      notify('pending')
      clearTimer()
      timer = setTimeout(() => {
        timer = null
        void persistPending().catch(() => undefined)
      }, delayMs)
    },
    flush(): Promise<void> {
      clearTimer()
      return persistPending()
    },
    async dispose(): Promise<void> {
      if (disposed) {
        return
      }
      disposed = true
      clearTimer()
      try {
        await persistPending()
      } catch {
        // The failure was already reported through onStatus.
      }
    }
  }
}
