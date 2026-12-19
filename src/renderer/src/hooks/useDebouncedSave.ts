import { useEffect, useRef, useState } from 'react'
import {
  createDebouncedSaver,
  type DebouncedSaveStatus,
  type DebouncedSaver
} from '../../../shared/autosave'

export interface DebouncedSaveState {
  status: DebouncedSaveStatus
  error?: string
}

export interface DebouncedSaveController<T> {
  schedule: (value: T) => void
  state: DebouncedSaveState
}

export function useDebouncedSave<T>(
  save: (value: T) => Promise<void>,
  delayMs = 800
): DebouncedSaveController<T> {
  const [state, setState] = useState<DebouncedSaveState>({ status: 'idle' })
  const saveRef = useRef(save)
  saveRef.current = save
  const saverRef = useRef<DebouncedSaver<T> | null>(null)

  if (saverRef.current === null) {
    saverRef.current = createDebouncedSaver<T>({
      delayMs,
      save: (value) => saveRef.current(value),
      onStatus: (status, error) => {
        setState(error === undefined ? { status } : { status, error })
      }
    })
  }

  useEffect(() => {
    return () => {
      void saverRef.current?.flush().catch(() => undefined)
    }
  }, [])

  return {
    schedule: (value: T) => {
      saverRef.current?.schedule(value)
    },
    state
  }
}
