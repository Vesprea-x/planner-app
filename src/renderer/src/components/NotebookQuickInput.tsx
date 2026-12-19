import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export interface NotebookQuickInputProps {
  /** Stable test hook for the quick-entry area (kept on the empty-state container). */
  testId: string
  /** Stable test hook for the editable ruled line. */
  inputTestId: string
  ariaLabel: string
  placeholder: string
  hint?: string
  maxLength?: number
  inputMode?: 'text' | 'decimal' | 'numeric'
  children?: ReactNode
  /** Must reject with an Error message when persistence fails. */
  onSubmit: (value: string) => Promise<void>
}

function toErrorText(error: unknown): string {
  return error instanceof Error ? error.message : '保存失败，请稍后再试'
}

/**
 * D13: blank lists are a ruled notebook. The ruled area itself is the input:
 * click to type, Enter or click elsewhere saves, Esc cancels.
 */
export function NotebookQuickInput({
  testId,
  inputTestId,
  ariaLabel,
  placeholder,
  hint,
  maxLength,
  inputMode = 'text',
  children,
  onSubmit
}: NotebookQuickInputProps) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const skipBlurRef = useRef(false)

  async function commit(): Promise<void> {
    const text = value.trim()
    if (saving || text.length === 0) {
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSubmit(text)
      setValue('')
      setError(null)
    } catch (caught) {
      setError(toErrorText(caught))
    } finally {
      setSaving(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing) {
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      void commit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      skipBlurRef.current = true
      setValue('')
      setError(null)
      inputRef.current?.blur()
    }
  }

  function handleBlur(): void {
    if (skipBlurRef.current) {
      skipBlurRef.current = false
      return
    }
    void commit()
  }

  return (
    <div className="notebook-quick-input" data-testid={testId} aria-busy={saving}>
      {children}
      <div
        className="notebook-quick-lines"
        onClick={() => inputRef.current?.focus()}
      >
        <input
          ref={inputRef}
          className="notebook-quick-line-input"
          data-testid={inputTestId}
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={value}
          maxLength={maxLength}
          inputMode={inputMode}
          readOnly={saving}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
        />
      </div>
      <p className="notebook-quick-hint">{hint ?? '写完按回车或点别处保存，Esc 取消。'}</p>
      {error && (
        <p
          className="notebook-quick-error"
          data-testid={`${testId}-error`}
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  )
}
