import { describe, expect, it } from 'vitest'
import {
  MATRIX_DONE_SYMBOL,
  MATRIX_MISSED_SYMBOL,
  isMatrixCellDone
} from '../../src/shared/matrix'

describe('UT-MATRIX-01 monthly matrix cell rule', () => {
  it('UT-MATRIX-01 marks a completed habit as done', () => {
    expect(isMatrixCellDone(true, false)).toBe(true)
  })

  it('UT-MATRIX-01 marks a rest day as done', () => {
    expect(isMatrixCellDone(false, true)).toBe(true)
  })

  it('UT-MATRIX-01 misses when there is no completion or rest record', () => {
    expect(isMatrixCellDone(false, false)).toBe(false)
  })

  it('UT-MATRIX-01 tolerates corrupt rows with both flags set', () => {
    expect(isMatrixCellDone(true, true)).toBe(true)
  })

  it('UT-MATRIX-01 exposes the agreed table symbols', () => {
    expect(MATRIX_DONE_SYMBOL).toBe('✔')
    expect(MATRIX_MISSED_SYMBOL).toBe('×')
  })
})
