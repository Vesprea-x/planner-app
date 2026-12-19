export interface MatrixHabit {
  id: number
  name: string
}

export interface MatrixCell {
  habitId: number
  done: boolean
}

export interface MatrixRow {
  date: string
  cells: MatrixCell[]
}

export interface MatrixPageData {
  month: string
  totalDays: number
  days: MatrixRow[]
  habits: MatrixHabit[]
}

export const MATRIX_DONE_SYMBOL = '✔'
export const MATRIX_MISSED_SYMBOL = '×'

/**
 * A matrix cell is complete when the daily plan marked the habit as completed
 * or explicitly rested. Missing log rows always fall through to missed.
 */
export function isMatrixCellDone(completed: boolean, isRestDay: boolean): boolean {
  return completed || isRestDay
}
