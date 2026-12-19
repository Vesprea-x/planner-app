import { useEffect, useState } from 'react'
import { App as AntdApp } from 'antd'
import { useLocation } from 'react-router-dom'
import type { WishEvaluationResult, WishRecord } from '../../../shared/wishes'

const TOAST_STORAGE_KEY = 'e-planner.wish-achieved-toasts'

function readToastedIds(): Set<number> {
  try {
    const raw = window.sessionStorage.getItem(TOAST_STORAGE_KEY)
    if (!raw) {
      return new Set()
    }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return new Set()
    }
    return new Set(
      parsed.filter((value): value is number => typeof value === 'number' && Number.isSafeInteger(value))
    )
  } catch {
    return new Set()
  }
}

function writeToastedIds(ids: ReadonlySet<number>): void {
  try {
    window.sessionStorage.setItem(TOAST_STORAGE_KEY, JSON.stringify([...ids]))
  } catch {
    // Session storage is an enhancement; the in-memory set still prevents duplicates.
  }
}

function isPlanPage(pathname: string): boolean {
  return /^\/(day|week|month|year)(\/|$)/.test(pathname)
}

export function WishReminderHost() {
  const { message } = AntdApp.useApp()
  const location = useLocation()
  const [wishes, setWishes] = useState<WishRecord[]>([])

  useEffect(() => {
    let active = true
    const toasted = readToastedIds()

    function showNewlyAchieved(items: readonly WishRecord[]): void {
      let changed = false
      for (const wish of items) {
        if (toasted.has(wish.id)) {
          continue
        }
        toasted.add(wish.id)
        changed = true
        if (active) {
          void message.success(`心愿达成：${wish.content}`)
        }
      }
      if (changed) {
        writeToastedIds(toasted)
      }
    }

    function apply(result: WishEvaluationResult): void {
      if (!active) {
        return
      }
      setWishes(result.wishes)
      showNewlyAchieved(result.newlyAchieved)
    }

    let dispose: (() => void) | undefined
    if (window.planner?.wishes) {
      dispose = window.planner.wishes.onChanged(apply)
      void window.planner.wishes
        .evaluate()
        .then((result) => {
          if (result.ok) {
            apply(result.data)
          }
        })
        .catch(() => undefined)
    }

    return () => {
      active = false
      dispose?.()
    }
  }, [message])

  const achieved = wishes.filter((wish) => wish.achieved)
  if (!isPlanPage(location.pathname) || achieved.length === 0) {
    return null
  }

  return (
    <section className="wish-reminder-banner" data-testid="wish-reminder-banner" aria-label="已达成心愿">
      <div className="wish-reminder-heading">
        <span className="wish-reminder-title">心愿花开</span>
        <span className="wish-reminder-subtitle">这些愿望已经达成</span>
      </div>
      <ul className="wish-reminder-list">
        {achieved.map((wish) => (
          <li key={wish.id} data-testid={`wish-reminder-${wish.id}`}>
            <span className="wish-reminder-flower" aria-hidden="true">
              ✿
            </span>
            <span>{wish.content}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
